package com.pluto.ndi.capabilities;

import com.pluto.ndi.shared.filter.ListFilters;

import com.pluto.ndi.shared.reporting.DashboardSummary;
import com.pluto.ndi.documents.service.*;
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
    public ApiResponse<DashboardSummary> dashboard(Authentication auth) {
        return responses.success(service.dashboard(actor(auth), kind));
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
            @RequestParam(defaultValue = "20") int size) {
        return responses.success(
                service.list(actor(auth), kind, ListFilters.ids(provinceId), reviewer, place, progress, page, size, sortField, sortDirection));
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
                        IntelligenceKind.OPTIONS,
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

    protected byte[] templateBytes(UUID actor) throws IOException {
        var textFields = new HashSet<>(IntelligenceKind.MONTHS);
        textFields.add("开发进度");
        return ExcelWorkbook.template(kind.fields, textFields, dropdowns -> {
            dropdowns.list("省分", service.provinces(actor, kind, "import").stream().map(p -> p.name()).toList());
            for (var field : kind.fields) {
                var options = IntelligenceKind.OPTIONS.get(field);
                if (options != null) dropdowns.list(field, options);
            }
        });
    }
    private final com.pluto.ndi.shared.excel.FilteredCsvExport csv;

    @GetMapping("/export.csv")
    public org.springframework.http.ResponseEntity<byte[]> exportCsv(Authentication auth,
        @RequestParam org.springframework.util.MultiValueMap<String,String> q) {
      var fields = new ArrayList<>(kind.fields); fields.add("更新时间");
      return csv.download(actor(auth), kind.name(), fields, page -> service.exportRows(actor(auth), kind, ListFilters.ids(q.get("provinceId")), Objects.toString(q.getFirst("reviewer"), ""),
              Objects.toString(q.getFirst("place"), ""), q.get("progress"), page, 100, q.getFirst("sortField"), q.getFirst("sortDirection")).items().stream().map(e -> {
        var row = new LinkedHashMap<>(e.fields());
        row.put("更新时间", e.updatedAt().atZone(java.time.ZoneId.of("Asia/Shanghai")).format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")));
        return (Map<String,String>)row;
      }).toList());
    }

}
