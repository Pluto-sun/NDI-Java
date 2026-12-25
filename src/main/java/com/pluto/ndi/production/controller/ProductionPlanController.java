package com.pluto.ndi.production.controller;

import com.pluto.ndi.shared.filter.ListFilters;

import com.pluto.ndi.shared.reporting.DashboardSummary;
import com.pluto.ndi.production.domain.*;
import com.pluto.ndi.production.mapper.ProductionPlanMapper;
import com.pluto.ndi.production.service.*;
import com.pluto.ndi.production.util.ProductionExcel;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/production/plans")
public class ProductionPlanController extends com.pluto.ndi.shared.imports.ImportControllerBase {
    private final ProductionPlanService plans;
    private final ProductionImportService imports;
    private final ApiResponseFactory responses;

    public ProductionPlanController(
            ProductionPlanService plans,
            ProductionImportService imports,
            ApiResponseFactory responses, com.pluto.ndi.shared.excel.FilteredCsvExport csv) {
        super(imports, responses);
        this.plans = plans;
        this.imports = imports;
        this.responses = responses;
        this.csv = csv;
    }

    @GetMapping("/dashboard")
    public ApiResponse<DashboardSummary> dashboard(Authentication auth,
            @RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return responses.success(plans.dashboard(actor(auth), from, to));
    }

    @GetMapping
    public ApiResponse<ProductionPlanMapper.Result> list(
            Authentication auth,
            @RequestParam(required = false) String sortField,
            @RequestParam(required = false) String sortDirection,
            @RequestParam(required = false) java.util.List<String> month,
            @RequestParam(required = false) java.util.List<String> provinceId,
            @RequestParam(required = false) java.util.List<String> cityId,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(required = false) java.util.List<String> category,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return responses.success(
                plans.list(
                        actor(auth),
                        new ProductionPlanMapper.Filter(
                                search, page, size, month, ListFilters.ids(provinceId), ListFilters.ids(cityId), category, sortField, sortDirection)));
    }

    @GetMapping("/reference-data")
    public ApiResponse<ProductionPlanService.Reference> reference(Authentication auth,
            @RequestParam(required = false) @jakarta.validation.constraints.Pattern(regexp = "import") String purpose) {
        return responses.success("import".equals(purpose)
                ? plans.importReference(actor(auth))
                : plans.reference(actor(auth)));
    }

    @GetMapping("/{id}")
    public ApiResponse<ProductionPlan> detail(Authentication auth, @PathVariable UUID id) {
        return responses.success(plans.detail(actor(auth), id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ProductionPlan> create(
            Authentication auth, @RequestBody ProductionPlan.Command body) {
        return responses.success(plans.create(actor(auth), body));
    }

    public record Update(@Min(0) long version, @NotNull ProductionPlan.Command plan) {}

    @PutMapping("/{id}")
    public ApiResponse<ProductionPlan> update(
            Authentication auth, @PathVariable UUID id, @Valid @RequestBody Update body) {
        return responses.success(plans.update(actor(auth), id, body.version(), body.plan()));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(
            Authentication auth, @PathVariable UUID id, @RequestParam long version) {
        plans.delete(actor(auth), id, version);
        return responses.success(null);
    }

    private com.pluto.ndi.shared.imports.ImportTemplateProvider templates;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setTemplateProvider(com.pluto.ndi.shared.imports.ImportTemplateProvider templates) {
        this.templates = templates;
    }

    protected byte[] templateBytes(UUID actor) throws java.io.IOException {
        imports.requireImport(actor);
        var config = templates == null ? null : templates.activeTemplate(com.pluto.ndi.shared.imports.ImportTemplateKey.PRODUCTION);
        return ProductionExcel.template(plans.importReference(actor), config);
    }

    protected UUID actor(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof ActorPrincipal actor))
            throw new BusinessException(ProductionError.forbidden());
        return actor.userId();
    }
    private final com.pluto.ndi.shared.excel.FilteredCsvExport csv;

    public static final com.pluto.ndi.shared.excel.ExportColumnSelector.Spec EXPORT_SPEC = createExportSpec();
    private static final java.time.format.DateTimeFormatter SHANGHAI_TIME =
        java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(java.time.ZoneId.of("Asia/Shanghai"));

    private static com.pluto.ndi.shared.excel.ExportColumnSelector.Spec createExportSpec() {
      var fields = new ArrayList<>(ProductionImport.templateFields());
      fields.add("三化类别");
      return com.pluto.ndi.shared.excel.ExportColumnSelector.Spec.builder(fields)
          .allowExtra("更新时间")
          .alias("reviewer", "接口人")
          .alias("month", "排产月份")
          .alias("location", "省分", "地市")
          .alias("project", "项目名称")
          .alias("customer", "客户名称")
          .alias("category", "三化类别")
          .alias("NETWORK", ProductionImport.fieldLabel(ProductionImport.AMOUNTS.get(0)))
          .alias("GEWU", ProductionImport.fieldLabel(ProductionImport.AMOUNTS.get(1)),
              ProductionImport.fieldLabel(ProductionImport.AMOUNTS.get(2)))
          .alias("BIG_DATA", ProductionImport.fieldLabel(ProductionImport.AMOUNTS.get(3)),
              ProductionImport.fieldLabel(ProductionImport.AMOUNTS.get(4)))
          .alias("WANGWU", ProductionImport.fieldLabel(ProductionImport.AMOUNTS.get(5)),
              ProductionImport.fieldLabel(ProductionImport.AMOUNTS.get(6)))
          .alias("state", "项目状态")
          .alias("introduction", "产品简介")
          .alias("remark", "备注")
          .alias("updatedAt", "更新时间")
          .build();
    }

    @GetMapping("/export.csv")
    public ResponseEntity<byte[]> exportCsv(Authentication auth,
        @RequestParam org.springframework.util.MultiValueMap<String,String> q) {
      return csv.download(actor(auth), "PRODUCTION", "PRODUCTION", EXPORT_SPEC, q, page -> plans.exportRows(actor(auth), new ProductionPlanMapper.Filter(Objects.toString(q.getFirst("search"), ""),
              page, 100, q.get("month"), ListFilters.ids(q.get("provinceId")), ListFilters.ids(q.get("cityId")),
              q.get("category"), q.getFirst("sortField"), q.getFirst("sortDirection"))).items().stream().map(e -> {
        var row = new LinkedHashMap<String,String>();
        row.put("接口人",e.reviewerName()); row.put("排产月份",e.planMonth()); row.put("省分",e.provinceName()); row.put("地市",e.cityName()); row.put("项目名称",e.projectName()); row.put("客户名称",e.customerName()); row.put("项目状态",e.projectStatus()); row.put("产品简介",e.productIntroduction()); row.put("备注",e.remark()); row.put("三化类别",String.join("；",e.categories()));
        row.put("更新时间", e.updatedAt() == null ? "" : SHANGHAI_TIME.format(e.updatedAt()));
        var amounts = Arrays.asList(e.networkOrderAmount(),e.gewuOrderAmount(),e.gewuRevenueAmount(),e.bigDataOrderAmount(),e.bigDataRevenueAmount(),e.wangwuOrderAmount(),e.wangwuRevenueAmount());
        for(int i=0;i<amounts.size();i++) row.put(ProductionImport.fieldLabel(ProductionImport.AMOUNTS.get(i)),com.pluto.ndi.shared.excel.FilteredCsvExport.text(amounts.get(i)));
        return (Map<String,String>)row;
      }).toList());
    }

}
