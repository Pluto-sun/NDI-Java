package com.pluto.ndi.administration.service;

import com.pluto.ndi.administration.dto.OperationLogFilter;
import com.pluto.ndi.administration.dto.OperationLogRow;
import com.pluto.ndi.administration.mapper.OperationLogMapper;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.excel.FilteredCsvExport;
import com.pluto.ndi.shared.security.SecurityErrorCode;
import com.pluto.ndi.shared.security.SystemAdminAccess;
import com.pluto.ndi.shared.web.*;
import java.time.Clock;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class OperationLogService {
    private static final int LIMIT = 10_000;
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")
            .withZone(OperationLogFilter.BEIJING);
    private static final List<String> COLUMNS = List.of("操作时间", "操作人", "所属模块", "操作类型",
            "目标对象/业务编号", "操作结果", "操作摘要", "客户端 IP");
    private final SystemAdminAccess access;
    private final OperationLogMapper logs;
    private final AuditWriter audit;
    private final Clock clock;

    public OperationLogService(SystemAdminAccess access, OperationLogMapper logs, AuditWriter audit, Clock clock) {
        this.access = access;
        this.logs = logs;
        this.audit = audit;
        this.clock = clock;
    }

    private void requireAdmin(UUID actor) {
        if (actor == null || !access.isSystemAdministrator(actor)) throw new BusinessException(SecurityErrorCode.FORBIDDEN);
    }

    public PageResponse<OperationLogRow> list(UUID actor, Map<String, String> params) {
        requireAdmin(actor);
        var filter = OperationLogFilter.parse(params, clock);
        int page = OperationLogFilter.number(params.getOrDefault("page", "0"), 0, Integer.MAX_VALUE);
        int size = OperationLogFilter.number(params.getOrDefault("size", "20"), 1, 100);
        return logs.page(filter, page, size);
    }

    public OperationLogRow.Detail detail(UUID actor, String value) {
        requireAdmin(actor);
        UUID id;
        try {
            id = UUID.fromString(value);
            if (!id.toString().equalsIgnoreCase(value)) throw OperationLogFilter.invalid();
        } catch (IllegalArgumentException e) {
            throw OperationLogFilter.invalid();
        }
        return logs.detail(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    }

    @Transactional
    public byte[] export(UUID actor, Map<String, String> params) {
        requireAdmin(actor);
        var rows = logs.rows(OperationLogFilter.parse(params, clock), LIMIT + 1, 0);
        if (rows.size() > LIMIT) throw new BusinessException(new ExportLimit());
        byte[] file = FilteredCsvExport.write(COLUMNS, rows.stream().map(OperationLogService::cells).toList());
        audit.record(actor, "OPERATION_LOG", null, "CSV_EXPORTED",
                Map.of("count", rows.size(), "summary", "导出操作日志 " + rows.size() + " 条"));
        return file;
    }

    private static Map<String, String> cells(OperationLogRow row) {
        String actor = String.join(" ", Objects.toString(row.actorName(), ""), Objects.toString(row.actorLogin(), ""),
                Objects.toString(row.actorRoles(), "")).stripTrailing();
        return Map.of("操作时间", TIME.format(row.occurredAt()), "操作人", actor, "所属模块", row.module(),
                "操作类型", row.actionType(), "目标对象/业务编号", Objects.toString(row.targetLabel(), ""),
                "操作结果", row.result(), "操作摘要", row.summary(), "客户端 IP", Objects.toString(row.clientIp(), ""));
    }

    private record ExportLimit() implements ErrorCode {
        public HttpStatus status() { return HttpStatus.BAD_REQUEST; }
        public String code() { return "OPERATION_LOG_EXPORT_LIMIT"; }
        public String title() { return "操作日志导出超限"; }
        public String message() { return "单次最多导出 10000 条操作日志，请缩小筛选范围"; }
    }
}
