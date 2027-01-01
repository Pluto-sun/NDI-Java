package com.pluto.ndi.revenue.service;

import com.pluto.ndi.formal.service.FormalRevenueSyncService;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.revenue.domain.RevenueError;
import com.pluto.ndi.revenue.dto.RevenueDeletion.*;
import com.pluto.ndi.revenue.mapper.RevenueMapper;
import com.pluto.ndi.revenue.mapper.RevenueMapper.Filter;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.MultiValueMap;

import java.io.IOException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.util.*;

@Service
public class RevenueDeletionService {
    private final RevenueAccessService access;
    private final RevenueMapper mapper;
    private final ObjectMapper json;
    private final AuditWriter audit;
    private final Clock clock;
    private final FormalRevenueSyncService sync;

    private record Ticket(UUID actor, Filter filter, Instant expires, byte[] digest) {}
    private final Map<String, Ticket> tickets = new LinkedHashMap<>();

    public RevenueDeletionService(RevenueAccessService access, RevenueMapper mapper,
            ObjectMapper json, AuditWriter audit, Clock clock, FormalRevenueSyncService sync) {
        this.sync = sync;
        this.access = access;
        this.mapper = mapper;
        this.json = json;
        this.audit = audit;
        this.clock = clock;
    }

    private RevenueAccessService.Access authorize(UUID actor) {
        if (!access.action(actor, "revenue:delete").administrator()) throw RevenueAccessService.forbidden();
        return access.require(actor);
    }

    private static List<String> values(MultiValueMap<String, String> query, String key) {
        var values = query.get(key);
        return values != null && values.size() == 1 ? Arrays.asList(values.getFirst().split(",")) : values;
    }

    static Filter filter(MultiValueMap<String, String> q) {
        var f = new Filter(values(q, "month"), values(q, "province"), Objects.toString(q.getFirst("search"), ""),
                values(q, "state"), 0, 1, Objects.toString(q.getFirst("organization"), ""),
                values(q, "category"), values(q, "feeMonth"));
        if (f.search().length() > 300 || f.organization().length() > 300
                || q.getOrDefault("search", List.of()).size() > 1 || q.getOrDefault("organization", List.of()).size() > 1)
            throw new BusinessException(RevenueError.invalid("查询条件无效"));
        if (f.months().isEmpty() && f.feeMonths().isEmpty() && f.provinces().isEmpty()
                && f.search().isBlank() && f.organization().isBlank()
                && (f.categories().isEmpty() || f.categories().size() == 3)
                && (f.states().isEmpty() || f.states().size() == 4))
            throw new BusinessException(RevenueError.invalid("请至少应用一个有效筛选条件"));
        return f;
    }

    @Transactional(readOnly = true)
    public Preview preview(UUID actor, MultiValueMap<String, String> query) {
        var rights = authorize(actor);
        var filter = filter(query);
        var rows = mapper.deletionMatches(rights, filter, false);
        var token = UUID.randomUUID().toString();
        var now = clock.instant();
        var ticket = new Ticket(actor, filter, now.plusSeconds(300), digest(rows));
        synchronized (tickets) {
            tickets.values().removeIf(t -> !t.expires().isAfter(now));
            if (tickets.size() >= 256) tickets.remove(tickets.keySet().iterator().next());
            tickets.put(token, ticket);
        }
        return new Preview(token, rows.size(), count(rows, "数字化"), count(rows, "智能化"), count(rows, "网络化"));
    }

    private static long count(List<Match> rows, String category) {
        return rows.stream().filter(row -> category.equals(row.category())).count();
    }

    private byte[] digest(List<Match> rows) {
        try {
            var digest = MessageDigest.getInstance("SHA-256");
            for (var row : rows) digest.update(json.writeValueAsBytes(row));
            return digest.digest();
        } catch (java.security.NoSuchAlgorithmException | IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static BusinessException stale() {
        return new BusinessException(new RevenueError(HttpStatus.CONFLICT, "REVENUE_PREVIEW_EXPIRED",
                "预检已失效或命中记录有变化，请重新预检"));
    }

    private String confirmation(byte[] body) {
        try {
            var input = body == null ? null : json.readTree(body);
            if (input != null && "确认删除".equals(input.path("confirmation").textValue())
                    && input.path("token").isTextual()) return input.path("token").textValue();
        } catch (IOException ignored) {
            // Malformed confirmations are rejected after the live authorization check.
        }
        throw new BusinessException(RevenueError.invalid("请预检并输入确认删除"));
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public Result delete(UUID actor, MultiValueMap<String, String> query, byte[] body) {
        var rights = authorize(actor);
        var filter = filter(query);
        var token = confirmation(body);
        Ticket ticket;
        synchronized (tickets) {
            ticket = tickets.get(token);
            if (ticket == null || !ticket.actor().equals(actor) || !ticket.filter().equals(filter)
                    || !ticket.expires().isAfter(clock.instant())) throw stale();
            tickets.remove(token);
        }
        return execute(actor, rights, filter, ticket);
    }

    private Result execute(UUID actor, RevenueAccessService.Access rights, Filter filter, Ticket ticket) {
        var initial = mapper.deletionMatches(rights, filter, false);
        if (!Arrays.equals(ticket.digest(),digest(initial))) throw stale();
        sync.lockReferences(initial.stream().map(Match::ref).distinct().map(RevenueService::syncKey).toList());
        var rows = mapper.deletionMatches(rights, filter, true);
        if (rows.isEmpty() || !Arrays.equals(ticket.digest(), digest(rows))) throw stale();
        var refs = rows.stream().map(Match::ref).distinct().map(RevenueService::syncKey).toList();
        int deleted = mapper.purgeMatches(rows);
        if (deleted != rows.size()) throw stale();
        var effects = AuditWriter.aggregate(() -> sync.syncByRefs(actor, refs));
        var batch = UUID.randomUUID();
        audit.record(actor, "REVENUE_ENTRY", batch, "REVENUE_FILTERED_DELETED",
                Map.of("filter", filter, "deleted", deleted, "batchId", batch, "effects", effects,
                        "records", rows.stream().limit(10).map(Match::id).toList()));
        return new Result(deleted);
    }
}
