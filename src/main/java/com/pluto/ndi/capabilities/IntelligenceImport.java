package com.pluto.ndi.capabilities;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.documents.service.ImportWorkbookDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.imports.*;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.web.BusinessException;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.function.Predicate;
import java.util.*;

@Transactional
public class IntelligenceImport extends TabularImportEngine<IntelligenceService.Input> {
    private final IntelligenceService service;
    private final IntelligenceKind kind;

    public IntelligenceImport(
            IntelligenceService service,
            IntelligenceKind kind,
            NamedParameterJdbcTemplate jdbc,
            ImportWorkbookDirectory files,
            ObjectMapper json,
            Clock clock,
            AuditWriter audit) {
        super(
                new ImportTaskStore(jdbc, json, kind.module()),
                files,
                json,
                clock,
                audit,
                kind.module());
        this.service = service;
        this.kind = kind;
    }

    protected void authorize(UUID actor) {
        service.scope(actor, kind, "import");
    }

    protected List<String> fields() {
        return kind.fields;
    }

    protected List<Rule> rules() {
        return fields().stream()
                .map(
                        field ->
                                new Rule(
                                        field,
                                        kind.required.contains(field) ? "REQUIRED" : "OPTIONAL",
                                        IntelligenceKind.MONTHS.contains(field)
                                                ? "填写完整年份和月份（YYYY-MM）"
                                                : ""))
                .toList();
    }

    protected List<String> missing(Map<String, String> mapping) {
        return ImportWorkflow.missing(mapping, kind.required.stream().toList());
    }

    protected IntelligenceService.Input validate(UUID actor, Map<String, String> cells) {
        return service.validate(actor, kind, service.excel(cells));
    }

    protected IntelligenceService.Input duplicateCandidate(UUID actor, Map<String,String> cells) {
        var input = service.excel(cells);
        return CapabilityBusinessKey.intelligence(kind, input) == null ? null : input;
    }

    protected Object duplicateKey(IntelligenceService.Input value) {
        return CapabilityBusinessKey.intelligence(kind, value);
    }

    protected Set<IntelligenceService.Input> existingDuplicates(List<IntelligenceService.Input> inputs) { return service.existingDuplicates(kind,inputs); }

    protected boolean duplicate(IntelligenceService.Input value) {
        return service.duplicate(kind, value, null);
    }

    protected UUID create(UUID actor, Map<String, String> cells) {
        return service.saveImported(actor, kind, service.excel(cells));
    }

    protected BusinessException invalid(String message) {
        return GewuDeploymentService.invalid(message);
    }

    protected BusinessException conflict() {
        return GewuDeploymentService.failure(HttpStatus.CONFLICT, "导入任务已变化");
    }

    @Override
    protected Predicate<String> sourceHeaders() {
        // 智能体主记录忽略横表里的 Token 列，截图同名列由月度导入按位置处理。
        return kind == IntelligenceKind.AGENTS_LIVE
                ? header -> !MonthlyTokenWorkbook.isMonthlyColumn(header)
                : super.sourceHeaders();
    }
}
