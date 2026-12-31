package com.pluto.ndi.capabilities.review.controller;

import com.pluto.ndi.capabilities.review.domain.AgentReviewFields.*;
import com.pluto.ndi.capabilities.review.service.*;
import com.pluto.ndi.documents.service.UploadCommand;
import com.pluto.ndi.shared.imports.*;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/capability/agent-reviews")
public class AgentReviewController extends ImportControllerBase {
  private final AgentReviewService service;
  private final AgentReviewAccess access;
  private final AgentReviewImport applicant, administrator;
  private final ApiResponseFactory responses;

  public AgentReviewController(
      AgentReviewService service,
      AgentReviewAccess access,
      @Qualifier("agentReviewApplicantImport") AgentReviewImport applicant,
      @Qualifier("agentReviewAdminImport") AgentReviewImport administrator,
      ApiResponseFactory responses, com.pluto.ndi.shared.excel.FilteredCsvExport csv) {
    super(applicant, responses);
    this.service = service;
    this.access = access;
    this.applicant = applicant;
    this.administrator = administrator;
    this.responses = responses;
        this.csv = csv;
  }

  protected UUID actor(Authentication a) {
    return ((ActorPrincipal) a.getPrincipal()).userId();
  }

  protected TabularImportEngine<?> imports(UUID actor) {
    return access.role(actor, "SYSTEM_ADMIN") ? administrator : applicant;
  }

  private ImportTemplateProvider templates;

  @org.springframework.beans.factory.annotation.Autowired(required = false)
  void setTemplateProvider(ImportTemplateProvider templates) {
    this.templates = templates;
  }

  @SuppressWarnings("unchecked")
  protected byte[] templateBytes(UUID actor) throws java.io.IOException {
    access.importAccess(actor);
    var config = templates == null ? null : templates.activeTemplate(ImportTemplateKey.AGENT_REVIEWS);
    return com.pluto.ndi.capabilities.review.util.AgentReviewTemplate.build(
        access.role(actor, "SYSTEM_ADMIN"),
        ((List<com.pluto.ndi.organization.service.ProvinceOption>)
                service.reference(actor, "import").get("provinces"))
            .stream().map(p -> p.name()).toList(),
        config);
  }

  @GetMapping("/reference-data")
  public ApiResponse<?> reference(Authentication a,
      @RequestParam(required = false) @jakarta.validation.constraints.Pattern(regexp = "import") String purpose) {
    return responses.success("import".equals(purpose)
        ? service.reference(actor(a), "import")
        : service.reference(actor(a)));
  }

  @GetMapping
  public ApiResponse<?> list(
      Authentication a,
      @RequestParam(defaultValue = "REVIEWED") String view,
      @RequestParam(required = false) UUID provinceId,
      @RequestParam(defaultValue = "") String search,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size,
      @RequestParam(required = false) String sortField,
      @RequestParam(required = false) String sortDirection) {
    return responses.success(
        service.list(actor(a), view, provinceId, search, page, size, sortField, sortDirection));
  }

  @GetMapping("/{id}")
  public ApiResponse<?> detail(Authentication a, @PathVariable UUID id) {
    return responses.success(service.detail(actor(a), id));
  }

  @PostMapping
  public ApiResponse<?> create(Authentication a, @RequestBody Input input) {
    return responses.success(service.save(actor(a), null, null, input));
  }

  public record Update(long version, Input application) {}

  @PutMapping("/{id}")
  public ApiResponse<?> update(Authentication a, @PathVariable UUID id, @RequestBody Update input) {
    return responses.success(service.save(actor(a), id, input.version(), input.application()));
  }

  @DeleteMapping("/{id}")
  public ApiResponse<?> deleteDraft(
      Authentication a, @PathVariable UUID id, @RequestParam long version) {
    service.deleteDraft(actor(a), id, version);
    return responses.success(null);
  }

  public record Version(long version) {}

  @PostMapping("/{id}/submit")
  public ApiResponse<?> submit(
      Authentication a, @PathVariable UUID id, @RequestBody Version input) {
    return responses.success(service.submit(actor(a), id, input.version()));
  }

  public record Review(long version, Conclusion conclusion) {}

  @PostMapping("/{id}/review")
  public ApiResponse<?> finish(Authentication a, @PathVariable UUID id, @RequestBody Review input) {
    return responses.success(service.finish(actor(a), id, input.version(), input.conclusion()));
  }

  public record Return(long version, String reason) {}

  @PostMapping("/{id}/return")
  public ApiResponse<?> returned(
      Authentication a, @PathVariable UUID id, @RequestBody Return input) {
    return responses.success(
        service.returnToApplicant(actor(a), id, input.version(), input.reason()));
  }

  @PostMapping("/{id}/materials")
  public ApiResponse<?> upload(
      Authentication a, @PathVariable UUID id, @RequestBody UploadCommand input) {
    return responses.success(service.upload(actor(a), id, input));
  }

  @PostMapping("/{id}/materials/{doc}")
  public ApiResponse<?> complete(Authentication a, @PathVariable UUID id, @PathVariable UUID doc) {
    return responses.success(service.complete(actor(a), id, doc));
  }

  @GetMapping("/{id}/materials/{doc}")
  public ApiResponse<?> download(Authentication a, @PathVariable UUID id, @PathVariable UUID doc) {
    return responses.success(service.download(actor(a), id, doc));
  }

  @DeleteMapping("/{id}/materials/{doc}")
  public ApiResponse<?> remove(Authentication a, @PathVariable UUID id, @PathVariable UUID doc) {
    service.remove(actor(a), id, doc);
    return responses.success(null);
  }

  @GetMapping("/counts")
  public ApiResponse<?> counts(Authentication a, jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
    return responses.success(service.counts(actor(a)));
  }

  @GetMapping("/notices")
  public ApiResponse<?> notices(Authentication a) {
    return responses.success(service.notices(actor(a)));
  }

  @PostMapping("/notices/{id}/read")
  public ApiResponse<?> read(Authentication a, @PathVariable UUID id) {
    service.readNotice(actor(a), id);
    return responses.success(null);
  }
  private final com.pluto.ndi.shared.excel.FilteredCsvExport csv;

    public static final com.pluto.ndi.shared.excel.ExportColumnSelector.Spec EXPORT_SPEC = createExportSpec();

    private static com.pluto.ndi.shared.excel.ExportColumnSelector.Spec createExportSpec() {
      var fields = new ArrayList<>(com.pluto.ndi.capabilities.review.domain.AgentReviewFields.ALL);
      fields.addAll(List.of("状态","更新时间"));
      return com.pluto.ndi.shared.excel.ExportColumnSelector.Spec.builder(fields)
          .allowExtra("评审材料是否提交")
          .build();
    }

    @GetMapping("/export.csv")
    public org.springframework.http.ResponseEntity<byte[]> exportCsv(Authentication auth,
        @RequestParam org.springframework.util.MultiValueMap<String,String> q,
        @RequestParam(required = false) UUID provinceId) {
      @SuppressWarnings("unchecked")
      var provinces = (List<com.pluto.ndi.organization.service.ProvinceOption>) service.reference(actor(auth), "export").get("provinces");
      return csv.download(actor(auth), "AGENT_REVIEW", "AGENT_REVIEWS", EXPORT_SPEC, q,
          page -> service.exportRows(actor(auth), Objects.toString(q.getFirst("view"), "REVIEWED"),
              provinceId, Objects.toString(q.getFirst("search"), ""), page, 100,
              q.getFirst("sortField"), q.getFirst("sortDirection")).items().stream().map(e -> {
        var row = new LinkedHashMap<>(e.fields());row.putAll(e.result());
        row.put("省分",provinces.stream().filter(p -> p.id().equals(e.provinceId())).map(p -> p.name()).findFirst().orElse(""));
        row.put("评审材料是否提交",e.materialSubmitted()?"是":"否");
        row.put("状态",switch(e.status()) { case "DRAFT" -> "草稿"; case "RETURNED" -> "退回修改"; case "PENDING_REVIEW" -> "待评审"; default -> "已评审"; });
        row.put("更新时间",e.updatedAt().atZone(java.time.ZoneId.of("Asia/Shanghai")).format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")));
        return (Map<String,String>)row;
      }).toList());
    }

}
