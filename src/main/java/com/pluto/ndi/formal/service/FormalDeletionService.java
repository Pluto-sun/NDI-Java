package com.pluto.ndi.formal.service;

import static com.pluto.ndi.formal.dto.FormalError.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.FormalData.Change;
import com.pluto.ndi.formal.dto.FormalData.Filter;
import com.pluto.ndi.formal.dto.FormalData.Scope;
import com.pluto.ndi.formal.dto.FormalDeletion.Match;
import com.pluto.ndi.formal.dto.FormalDeletion.Preview;
import com.pluto.ndi.formal.dto.FormalDeletion.Result;
import com.pluto.ndi.formal.dto.FormalMerge.Ref;
import com.pluto.ndi.formal.mapper.FormalMapper;
import com.pluto.ndi.formal.mapper.FormalReferenceMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.MultiValueMap;

@Service
public class FormalDeletionService {
    private final IdentityDirectory identity;
    private final FormalService formal;
    private final FormalMapper rows;
    private final FormalDeletionTickets tickets;
    private final FormalReferenceMapper refs;
    private final AuditWriter audit;
    private final ObjectMapper json;

    FormalDeletionService(IdentityDirectory identity, FormalService formal, FormalMapper rows,
                          FormalDeletionTickets tickets, FormalReferenceMapper refs,
                          AuditWriter audit, ObjectMapper json) {
        this.identity = identity;
        this.formal = formal;
        this.rows = rows;
        this.tickets = tickets;
        this.refs = refs;
        this.audit = audit;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public Preview preview(UUID actor, MultiValueMap<String, String> query) {
        var access = authorize(actor);
        var filter = FormalDeletionRules.filter(query);
        return tickets.preview(actor, filter, matches(access, filter));
    }

    private record Access(Scope view, ProjectDataScope delete) {}

    private Access authorize(UUID actor) {
        if (!identity.isSystemAdministrator(actor)) throw DENIED.error();
        return new Access(formal.sqlScope(formal.scope(actor, "projects:view")),
                formal.scope(actor, "projects:delete"));
    }

    private List<Match> matches(Access access, Filter filter) {
        var matches = rows.deletionMatches(filter, access.view());
        for (var row : matches) {
            if (!access.delete().contains(row.provinceId(), row.cityId())) throw DENIED.error();
        }
        return matches;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Result delete(UUID actor, MultiValueMap<String, String> query, byte[] body) {
        var access = authorize(actor);
        var filter = FormalDeletionRules.filter(query);
        var ticket = tickets.take(actor, filter, FormalDeletionRules.confirmation(json, body));
        var initial = matches(access, filter);
        tickets.verify(ticket, initial);

        var changes = lock(initial);
        // Lock waits can admit new matches outside the original IDs or change the actor's scope.
        tickets.verify(ticket, matches(authorize(actor), filter));
        var result = AuditWriter.aggregate(() -> formal.submitAll(actor, "DELETE", changes, 0));
        if (!"APPLIED".equals(result.status()) || result.affected() != initial.size()) {
            throw PREVIEW_EXPIRED.error();
        }
        var batch = UUID.randomUUID();
        audit.record(actor, "FORMAL_PROJECT", batch, "FORMAL_FILTERED_DELETED",
                Map.of("filter", filter, "deleted", result.affected(), "batchId", batch,
                        "records", initial.stream().limit(10).map(Match::id).toList()));
        return new Result(result.affected());
    }

    private List<Change> lock(List<Match> initial) {
        var changes = new ArrayList<Change>(initial.size());
        try {
            if (!refs.lockStable(initial.stream().map(row -> new Ref("CONTRACT", row.refNo())).toList())) {
                throw PREVIEW_EXPIRED.error();
            }
            for (var row : initial.stream().sorted(Comparator.comparing(Match::id)).toList()) {
                var old = rows.detail(row.id(), true);
                if (!row.refNo().equals(old.get("refNo")) || !Long.valueOf(row.version()).equals(old.get("version"))) {
                    throw PREVIEW_EXPIRED.error();
                }
                changes.add(new Change(row.id(), row.version(), formal.before(old), null));
            }
        } catch (EmptyResultDataAccessException ex) {
            throw PREVIEW_EXPIRED.error();
        } catch (BusinessException ex) {
            if (ex.errorCode() == MISSING) throw PREVIEW_EXPIRED.error();
            throw ex;
        }
        return changes;
    }
}
