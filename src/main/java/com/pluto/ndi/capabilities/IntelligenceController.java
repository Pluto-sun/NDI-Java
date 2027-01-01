package com.pluto.ndi.capabilities;

import com.pluto.ndi.shared.filter.LiveAgentFields;
import com.pluto.ndi.shared.filter.ListFilters;

import com.pluto.ndi.documents.service.*;
import com.pluto.ndi.capabilities.util.CapabilityHeaders;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.imports.ImportControllerBase;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.io.*;
import java.util.*;

public abstract class IntelligenceController extends ImportControllerBase {
    protected final IntelligenceService service;
    protected final ApiResponseFactory responses;
    private final IntelligenceKind kind;

    protected IntelligenceController(
            IntelligenceService service,
            IntelligenceImport imports,
            ApiResponseFactory responses,
            IntelligenceKind kind, com.pluto.ndi.shared.excel.FilteredCsvExport csv) {
        super(imports, responses);
        this.service = service;
        this.responses = responses;
        this.csv = csv;
        this.kind = kind;
    }

    protected UUID actor(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof ActorPrincipal principal))
            throw GewuDeploymentService.failure(HttpStatus.FORBIDDEN, "无能力指标维护权限");
        return principal.userId();
    }

    @GetMapping("/dashboard")
    public ApiResponse<?> dashboard(Authentication auth,
            @RequestParam org.springframework.util.MultiValueMap<String, String> query) {
        return responses.success(service.dashboard(actor(auth), kind, query.get("year")));
    }

    @GetMapping
    public ApiResponse<IntelligenceService.Listing> list(
            Authentication auth,
            @RequestParam(required = false) String sortField,
            @RequestParam(required = false) String sortDirection,
            @RequestParam(required = false) List<String> provinceId,
            @RequestParam(defaultValue = "") String reviewer,
            @RequestParam(defaultValue = "") String place,
            @RequestParam(required = false) List<String> progress,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam org.springframework.util.MultiValueMap<String,String> q) {
        return responses.success(
                service.list(actor(auth), kind, ListFilters.ids(provinceId), reviewer, place, progress, page, size, sortField, sortDirection,
                        q.get("year"), q.get("yearBasis")));
    }

    @GetMapping("/reference-data")
    public ApiResponse<?> reference(Authentication auth,
            @RequestParam(required = false) @jakarta.validation.constraints.Pattern(regexp = "import") String purpose) {
        return responses.success(
                Map.of(
                        "provinces",
                        service.provinces(actor(auth), kind, "import".equals(purpose) ? "import" : "view"),
                        "fields",
                        kind.fields,
                        "required",
                        kind.required,
                        "options",
                        kind.options(),
                        "months",
                        IntelligenceKind.MONTHS));
    }

    @GetMapping("/{id}")
    public ApiResponse<?> detail(Authentication auth, @PathVariable UUID id) {
        return responses.success(service.detail(actor(auth), kind, id, false));
    }

    @PostMapping
    public ApiResponse<?> create(
            Authentication auth, @RequestBody IntelligenceService.Input input) {
        return responses.success(service.save(actor(auth), kind, null, null, input));
    }

    public record Update(long version, IntelligenceService.Input entry) {}

    @PutMapping("/{id}")
    public ApiResponse<?> update(
            Authentication auth, @PathVariable UUID id, @RequestBody Update input) {
        return responses.success(
                service.save(actor(auth), kind, id, input.version(), input.entry()));
    }

    private com.pluto.ndi.shared.imports.ImportTemplateProvider templates;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setTemplateProvider(com.pluto.ndi.shared.imports.ImportTemplateProvider templates) {
        this.templates = templates;
    }

    protected byte[] templateBytes(UUID actor) throws IOException {
        var provinces = service.provinces(actor, kind, "import").stream().map(p -> p.name()).toList();
        var headers = CapabilityHeaders.titles(kind.fields, kind.required::contains, provinces, List.of());
        var headerByField = new LinkedHashMap<String, String>();
        for (int i = 0; i < kind.fields.size(); i++) headerByField.put(kind.fields.get(i), headers.get(i));
        var templateKey = com.pluto.ndi.shared.imports.ImportTemplateKey.valueOf(kind.name());
        var config = templates == null ? null : templates.activeTemplate(templateKey);
        var columns = com.pluto.ndi.shared.excel.ExcelTemplateStyles.resolveColumns(kind.fields, config, headerByField::get);
        var notes = new ArrayList<String>();
        notes.add("数据列为常规格式。省分请从当前账号可导入的省分中选择。");
        switch (kind) {
            case WANGWU -> notes.add("部署进度请从下拉列表选择。版本更新日期须完整到日，例如 2026-05-15。");
            case AGENTS_LIVE -> {
                notes.add("环节、是否为三方生态迁移请从下拉列表选择。");
                notes.add("上线月份、计收月份填写年月，例如 2026-05。");
                notes.add("月度 Token 单独导入，首行填写系统ID或省分和智能体名称，以及用量列，例如 5月Token量（万）。");
                notes.add("每月用量只填一列，单位为万。公式请粘贴为值，Token量-截图列的图片不会导入。");
            }
            case AGENTS_DEVELOPMENT -> {
                notes.add("环节、状态、是否为三方生态迁移、是否计收请从下拉列表选择。");
                notes.add("开发进度范围为 0–100%，50% 与 50 表示相同进度。");
                notes.add("智能体开发开始时间、计收月份填写年月，例如 2026-05。");
            }
        }
        return ExcelWorkbook.guidedTemplate(columns, Set.of(), notes, dropdowns -> {
            dropdowns.list("省分", provinces);
            for (var field : kind.fields) {
                var options = IntelligenceKind.OPTIONS.get(field);
                if (options != null) dropdowns.list(field, options);
            }
        });
    }
    private final com.pluto.ndi.shared.excel.FilteredCsvExport csv;

    public static com.pluto.ndi.shared.excel.ExportColumnSelector.Spec exportSpec(IntelligenceKind kind) {
      var fields = new ArrayList<>(kind.fields);
      fields.add("更新时间");
      var builder = com.pluto.ndi.shared.excel.ExportColumnSelector.Spec.builder(fields)
          .alias("updated-at", "更新时间");
      if (kind == IntelligenceKind.AGENTS_LIVE) builder.ignoreRetired(LiveAgentFields.RETIRED);
      return builder.build();
    }

    @GetMapping("/export.csv")
    public org.springframework.http.ResponseEntity<byte[]> exportCsv(Authentication auth,
        @RequestParam org.springframework.util.MultiValueMap<String,String> q) {
      var spec = exportSpec(kind);
      return csv.download(actor(auth), kind.name(), kind.name(), spec, q, page -> service.exportRows(actor(auth), kind, ListFilters.ids(q.get("provinceId")), Objects.toString(q.getFirst("reviewer"), ""),
              Objects.toString(q.getFirst("place"), ""), q.get("progress"), page, 100, q.getFirst("sortField"), q.getFirst("sortDirection"),
              q.get("year"), q.get("yearBasis")).items().stream().map(e -> {
        var row = new LinkedHashMap<>(e.fields());
        row.put("更新时间", e.updatedAt() == null ? "" : e.updatedAt().atZone(java.time.ZoneId.of("Asia/Shanghai")).format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")));
        return (Map<String,String>)row;
      }).toList());
    }

}
