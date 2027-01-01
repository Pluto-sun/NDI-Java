package com.pluto.ndi.administration.service;

import com.pluto.ndi.administration.dto.OperationLogFilter;
import com.pluto.ndi.administration.dto.OperationLogRow;
import com.pluto.ndi.administration.mapper.OperationLogMapper;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.audit.AuditReader;
import com.pluto.ndi.shared.excel.FilteredCsvExport;
import com.pluto.ndi.shared.security.SecurityErrorCode;
import com.pluto.ndi.shared.security.SystemAdminAccess;
import com.pluto.ndi.shared.web.*;
import java.time.Clock;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class OperationLogService {
    private static final int LIMIT = 10_000;
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")
            .withZone(OperationLogFilter.BEIJING);
    private static final List<String> COLUMNS = List.of("操作时间", "操作人", "所属模块", "操作类型",
            "目标对象/业务编号", "操作结果", "操作摘要", "客户端 IP", "资源类型", "事件 ID", "业务记录 ID");
    private final SystemAdminAccess access;
    private final OperationLogMapper logs;
    private final AuditWriter audit;
    private final Clock clock;
    private final Map<String, AuditReader> readers;

    public OperationLogService(SystemAdminAccess access, OperationLogMapper logs, AuditWriter audit, Clock clock,
                               List<AuditReader> readers) {
        this.access = access;
        this.logs = logs;
        this.audit = audit;
        this.clock = clock;
        this.readers = readers.stream().collect(java.util.stream.Collectors.toUnmodifiableMap(
                AuditReader::resourceType, java.util.function.Function.identity()));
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

    // 每次业务读取走原服务自己的事务，单条拒绝不能将整批日志事务标为 rollback-only。
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public OperationLogRow.Detail detail(UUID actor, String value) {
        requireAdmin(actor);
        UUID id;
        try {
            id = UUID.fromString(value);
            if (!id.toString().equalsIgnoreCase(value)) throw OperationLogFilter.invalid();
        } catch (IllegalArgumentException e) {
            throw OperationLogFilter.invalid();
        }
        var log = logs.detail(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
        return new OperationLogLookup(actor, readers).resolve(log);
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
        var cells = new LinkedHashMap<String, String>();
        cells.put("操作时间", TIME.format(row.occurredAt()));
        cells.put("操作人", actor);
        cells.put("所属模块", row.module());
        cells.put("操作类型", row.actionType());
        cells.put("目标对象/业务编号", Objects.toString(row.targetLabel(), ""));
        cells.put("操作结果", row.result());
        cells.put("操作摘要", row.displaySummary());
        cells.put("客户端 IP", Objects.toString(row.clientIp(), ""));
        cells.put("资源类型", row.resourceLabel());
        cells.put("事件 ID", row.id().toString());
        cells.put("业务记录 ID", Objects.toString(row.resourceId(), ""));
        return cells;
    }

    private record ExportLimit() implements ErrorCode {
        public HttpStatus status() { return HttpStatus.BAD_REQUEST; }
        public String code() { return "OPERATION_LOG_EXPORT_LIMIT"; }
        public String title() { return "操作日志导出超限"; }
        public String message() { return "单次最多导出 10000 条操作日志，请缩小筛选范围"; }
    }
}
