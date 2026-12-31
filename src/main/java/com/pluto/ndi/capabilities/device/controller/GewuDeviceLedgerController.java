package com.pluto.ndi.capabilities.device.controller;

import com.pluto.ndi.capabilities.device.service.*;
import com.pluto.ndi.shared.imports.ImportControllerBase;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import com.pluto.ndi.shared.excel.ExportColumnSelector;
import com.pluto.ndi.shared.excel.ExportFormat;
import com.pluto.ndi.shared.excel.FilteredCsvExport;
import org.springframework.util.MultiValueMap;
import java.util.*;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/capability/gewu-devices")
public class GewuDeviceLedgerController extends ImportControllerBase {
  private final GewuDeviceLedgerService ledger;
  private final ApiResponseFactory responses;

  public GewuDeviceLedgerController(
      GewuDeviceLedgerService ledger,
      GewuDeviceImportService imports,
      ApiResponseFactory responses, FilteredCsvExport csv) {
    super(imports, responses);
    this.ledger = ledger;
    this.responses = responses;
    this.csv = csv;
  }

  protected UUID actor(Authentication auth) {
    return ((ActorPrincipal) auth.getPrincipal()).userId();
  }

  protected byte[] templateBytes(UUID actor) throws java.io.IOException {
    return ledger.template(actor);
  }

  @GetMapping
  public ApiResponse<?> list(
      Authentication a,
      @RequestParam(required = false) String from,
      @RequestParam(required = false) String to,
      @RequestParam(required = false) UUID provinceId,
      @RequestParam(defaultValue = "") String project,
      @RequestParam(defaultValue = "") String customer,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size,
      @RequestParam(required = false) String sortField,
      @RequestParam(required = false) String sortDirection) {
    return responses.success(
        ledger.list(
            actor(a),
            new GewuDeviceLedgerService.Filter(
                from, to, provinceId, project, customer, page, size, sortField, sortDirection)));
  }

  @GetMapping("/reference-data")
  public ApiResponse<?> reference(Authentication a,
      @RequestParam(required = false) @jakarta.validation.constraints.Pattern(regexp = "import") String purpose) {
    return responses.success("import".equals(purpose)
        ? ledger.importReference(actor(a))
        : ledger.reference(actor(a)));
  }

  @GetMapping("/{id}")
  public ApiResponse<?> detail(Authentication a, @PathVariable UUID id) {
    return responses.success(ledger.view(actor(a), id));
  }

  private final FilteredCsvExport csv;
  public static final ExportColumnSelector.Spec EXPORT_SPEC = ExportColumnSelector.Spec
      .builder(GewuDeviceLedgerService.FIELDS).alias("updated-at", "更新时间").build();
  // 旧 CSV 默认还含更新时间，旧 Excel 默认仅含导入字段。
  private static final ExportColumnSelector.Spec CSV_SPEC = EXPORT_SPEC.withDefaults(
      java.util.stream.Stream.concat(GewuDeviceLedgerService.FIELDS.stream(), java.util.stream.Stream.of("更新时间")).toList());
  private static final java.time.format.DateTimeFormatter SHANGHAI_TIME =
      java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(java.time.ZoneId.of("Asia/Shanghai"));

  @GetMapping("/export")
  public ResponseEntity<byte[]> export(Authentication auth, @RequestParam MultiValueMap<String, String> query,
      @RequestParam(required = false) UUID provinceId) {
    return download(actor(auth), query, provinceId, ExportFormat.XLSX, "gewu-devices");
  }

  @GetMapping("/export.csv")
  public ResponseEntity<byte[]> exportCsv(Authentication auth, @RequestParam MultiValueMap<String, String> query,
      @RequestParam(required = false) UUID provinceId) {
    return download(actor(auth), query, provinceId, ExportFormat.CSV, "gewu_device");
  }

  private ResponseEntity<byte[]> download(UUID actor, MultiValueMap<String, String> q, UUID provinceId,
      ExportFormat fallback, String stem) {
    var spec = fallback == ExportFormat.CSV ? CSV_SPEC : EXPORT_SPEC;
    return csv.download(actor, "GEWU_DEVICE", "GEWU_DEVICE", spec, q,
        fallback, stem, page -> rows(actor, q, provinceId, page));
  }

  private List<Map<String, String>> rows(UUID actor, MultiValueMap<String, String> q, UUID provinceId, int page) {
    return ledger.exportRows(actor, new GewuDeviceLedgerService.Filter(q.getFirst("from"), q.getFirst("to"),
        provinceId, q.getFirst("project"), q.getFirst("customer"), page, 100,
        q.getFirst("sortField"), q.getFirst("sortDirection"))).items().stream().map(e -> {
        Map<String, String> row = new LinkedHashMap<>(e.fields());
        row.put("统计月份", e.month());
        row.put("接口人", e.reviewerName());
        row.put("所属省分", e.provinceName());
        row.put("所属地市", e.cityName());
        row.put("客户名称", e.customerName());
        row.put("项目名称", e.projectName());
        row.put("所属行业", e.industry());
        row.put("更新时间", e.updatedAt() == null ? "" : SHANGHAI_TIME.format(e.updatedAt()));
        return row;
      }).toList();
  }

}
