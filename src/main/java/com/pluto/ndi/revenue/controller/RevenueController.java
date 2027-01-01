package com.pluto.ndi.revenue.controller;

import com.pluto.ndi.revenue.domain.*;
import com.pluto.ndi.revenue.domain.Revenue.*;
import com.pluto.ndi.revenue.mapper.RevenueMapper;
import com.pluto.ndi.revenue.service.RevenueService;
import com.pluto.ndi.revenue.service.RevenueAnnualOverviewService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/revenue/entries")
public class RevenueController {
    private final RevenueService service;
    private final ApiResponseFactory responses;

    private final RevenueAnnualOverviewService annual;

    public RevenueController(RevenueService service, ApiResponseFactory responses, RevenueAnnualOverviewService annual, com.pluto.ndi.shared.excel.FilteredCsvExport csv) {
        this.service = service;
        this.responses = responses;
        this.csv = csv;
        this.annual = annual;
    }

    @GetMapping("/annual-overview")
    public ApiResponse<RevenueAnnualOverview> annualOverview(Authentication auth,
            @RequestParam org.springframework.util.MultiValueMap<String, String> query) {
        return responses.success(annual.load(actor(auth), query.get("year")));
    }

    @GetMapping("/dashboard")
    public ApiResponse<?> dashboard(Authentication auth,
            @RequestParam org.springframework.util.MultiValueMap<String, String> query,
            @RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        if (from == null && to == null) return responses.success(annual.dashboard(actor(auth), query.get("year")));
        if (query.containsKey("year")) throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        return responses.success(service.dashboard(actor(auth), from, to));
    }

    @GetMapping
    public ApiResponse<RevenueMapper.Listing> list(
            Authentication auth,
            @RequestParam(required = false) String sortField,
            @RequestParam(required = false) String sortDirection,
            @RequestParam(required = false) List<String> month,
            @RequestParam(required = false) List<String> feeMonth,
            @RequestParam(required = false) List<String> province,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "") String organization,
            @RequestParam(required = false) List<String> state,
            @RequestParam(required = false) List<String> category,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return responses.success(
                service.list(
                        actor(auth),
                        new RevenueMapper.Filter(month, province, search, state, page, size, organization, category, feeMonth, sortField, sortDirection)));
    }

    @GetMapping("/reference-data")
    public ApiResponse<RevenueService.Reference> reference(Authentication auth,
            @RequestParam(required = false) @jakarta.validation.constraints.Pattern(regexp = "import") String purpose) {
        return responses.success("import".equals(purpose)
                ? service.importReference(actor(auth))
                : service.reference(actor(auth)));
    }

    public record Create(@NotNull Map<String, String> source, Recognition recognition, UUID approverId) {}

    @GetMapping("/creation-approvers")
    public ApiResponse<?> creationApprovers(Authentication auth) {
        return responses.success(service.creationApprovers(actor(auth)));
    }

    @PostMapping
    public ApiResponse<Entry> create(Authentication auth, @Valid @RequestBody Create body) {
        return responses.success(service.create(actor(auth), body.source(), body.recognition(), body.approverId()));
    }

    @GetMapping("/{id}")
    public ApiResponse<Entry> detail(Authentication auth, @PathVariable UUID id) {
        return responses.success(service.detail(actor(auth), id));
    }

    public record Recognize(@Min(0) long version, @NotNull Recognition recognition, @NotNull UUID approverId) {}

    @GetMapping("/{id}/recognition-approvers")
    public ApiResponse<List<RevenueService.Approver>> approvers(Authentication auth, @PathVariable UUID id,
            @RequestParam(required = false) Long version) {
        return responses.success(service.approvers(actor(auth), id, version));
    }

    @PostMapping("/{id}/recognition")
    public ApiResponse<Entry> recognize(
            Authentication auth, @PathVariable UUID id, @Valid @RequestBody Recognize body) {
        return responses.success(
                service.recognize(actor(auth), id, body.version(), body.recognition(), body.approverId()));
    }

    public record Decide(
            @Min(0) long entryVersion,
            @Min(0) long requestVersion,
            @NotBlank String decision,
            String opinion) {}

    @PostMapping("/requests/{id}/decision")
    public ApiResponse<Entry> decide(
            Authentication auth, @PathVariable UUID id, @Valid @RequestBody Decide body) {
        return responses.success(
                service.decide(
                        actor(auth),
                        id,
                        body.entryVersion(),
                        body.requestVersion(),
                        body.decision(),
                        body.opinion()));
    }

    @GetMapping("/{id}/requests")
    public ApiResponse<List<Request>> requests(Authentication auth, @PathVariable UUID id) {
        return responses.success(service.requests(actor(auth), id));
    }

    @GetMapping("/{id}/history")
    public ApiResponse<List<History>> history(Authentication auth, @PathVariable UUID id) {
        return responses.success(service.history(actor(auth), id));
    }

    @GetMapping("/requests")
    public ApiResponse<Page<Request>> requestPage(
            Authentication auth,
            @RequestParam(defaultValue = "mine") String view,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return responses.success(service.requestPage(actor(auth), view, page, size));
    }

    @GetMapping("/pending")
    public ApiResponse<List<Request>> pending(Authentication auth) {
        return responses.success(service.pending(actor(auth)));
    }

    @GetMapping("/counts")
    public ApiResponse<RevenueMapper.Counts> counts(Authentication auth, jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return responses.success(service.counts(actor(auth)));
    }

    @GetMapping("/notices")
    public ApiResponse<List<Notice>> notices(Authentication auth) {
        return responses.success(service.notices(actor(auth)));
    }

    @PostMapping("/notices/{id}/read")
    public ApiResponse<Void> read(Authentication auth, @PathVariable UUID id) {
        service.read(actor(auth), id);
        return responses.success(null);
    }

    private UUID actor(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof ActorPrincipal p))
            throw new BusinessException(RevenueError.forbidden());
        return p.userId();
    }
    private final com.pluto.ndi.shared.excel.FilteredCsvExport csv;

    public static final com.pluto.ndi.shared.excel.ExportColumnSelector.Spec EXPORT_SPEC = createExportSpec();

    private static com.pluto.ndi.shared.excel.ExportColumnSelector.Spec createExportSpec() {
      var fields = new ArrayList<>(com.pluto.ndi.revenue.util.RevenueFields.FIELDS);
      fields.addAll(List.of("办理状态", "生效认定金额（元）", "通报项目名称", "项目状态", "对应省分（集成）"));
      return com.pluto.ndi.shared.excel.ExportColumnSelector.Spec.builder(fields)
          .alias("fee-month", "费用账期")
          .alias("month", "月账期")
          .alias("province", "省份名称")
          .alias("city", "地市/组织名称")
          .alias("system-category", "系统分类")
          .alias("business-no", "业务号码/项目编号")
          .alias("source-project", "项目名称")
          .alias("product-line", "产品线")
          .alias("product-line-name", "产品线名称")
          .alias("manager-id", "项目经理ID")
          .alias("manager-name", "项目经理")
          .alias("category", "三化分类")
          .alias("customer", "客户名称")
          .alias("natural-customer-id", "自然客户id")
          .alias("natural-customer-name", "自然客户名称")
          .alias("product-code", "产品编码")
          .alias("product-name", "产品名称")
          .alias("contract", "合同编号")
          .alias("clause", "条款编号")
          .alias("contract-name", "合同名称")
          .alias("signature-date", "审签日期")
          .alias("clause-amount", "条款金额")
          .alias("source-amount", com.pluto.ndi.revenue.util.RevenueFields.SOURCE_AMOUNT)
          .alias("industry-l1-code", "一级行业编码")
          .alias("industry-l1-name", "一级行业名称")
          .alias("industry-l2-code", "二级行业编码")
          .alias("industry-l2-name", "二级行业名称")
          .alias("industry-l3-code", "三级行业编码")
          .alias("industry-l3-name", "三级行业名称")
          .alias("industry-l4-code", "四级行业编码")
          .alias("industry-l4-name", "四级行业名称")
          .alias("is-industrial", "是否工业")
          .alias("tax-rate", "税率")
          .alias("recognized-amount", "生效认定金额（元）")
          .alias("reported-project", "通报项目名称")
          .alias("recognized-project-status", "项目状态")
          .alias("integrated-province", "对应省分（集成）")
          .alias("state", "办理状态")
          .build();
    }

    @GetMapping("/export.csv")
    public org.springframework.http.ResponseEntity<byte[]> exportCsv(Authentication auth,
        @RequestParam org.springframework.util.MultiValueMap<String,String> q) {
      var names = service.exportProvinces(actor(auth)).stream().collect(java.util.stream.Collectors.toMap(p -> p.id(), p -> p.name()));
      return csv.download(actor(auth), "REVENUE", "REVENUE", EXPORT_SPEC, q, page -> service.exportRows(actor(auth), new RevenueMapper.Filter(q.get("month"), q.get("province"),
          Objects.toString(q.getFirst("search"), ""), q.get("state"), page, 100,
          Objects.toString(q.getFirst("organization"), ""), q.get("category"), q.get("feeMonth"),
          q.getFirst("sortField"), q.getFirst("sortDirection"))).items().stream().map(e -> {
        var row = new LinkedHashMap<>(e.source());
        if (e.clauseAmount() != null) row.put("条款金额", com.pluto.ndi.revenue.util.RevenueAmountSerializer.plain(e.clauseAmount()));
        if (e.sourceAmount() != null) row.put(com.pluto.ndi.revenue.util.RevenueFields.SOURCE_AMOUNT,
                com.pluto.ndi.revenue.util.RevenueAmountSerializer.plain(e.sourceAmount()));
        row.put("办理状态", switch(e.state()) { case "RECOGNIZED" -> "已认定"; case "PENDING" -> "待审核"; case "CHANGE_PENDING" -> "修改待审"; default -> "未认定"; });
        if(e.recognition()!=null) {
          row.put("生效认定金额（元）", com.pluto.ndi.revenue.util.RevenueAmountSerializer.plain(e.recognition().amount()));
          row.put("通报项目名称",e.recognition().reportedProjectName());
          row.put("项目状态",e.recognition().projectStatus());
          row.put("对应省分（集成）", e.recognition().integratedProvinceId()==null?e.recognition().integratedOrganization():names.get(e.recognition().integratedProvinceId()));
        }
        return (Map<String,String>)row;
      }).toList());
    }

}
