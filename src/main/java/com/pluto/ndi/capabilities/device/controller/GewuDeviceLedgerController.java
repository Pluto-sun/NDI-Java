package com.pluto.ndi.capabilities.device.controller;

import com.pluto.ndi.capabilities.device.service.*;
import com.pluto.ndi.shared.imports.ImportControllerBase;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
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
      ApiResponseFactory responses, com.pluto.ndi.shared.excel.FilteredCsvExport csv) {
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

  @GetMapping("/export")
  public ResponseEntity<byte[]> export(
      Authentication a,
      @RequestParam(required = false) String from,
      @RequestParam(required = false) String to,
      @RequestParam(required = false) UUID provinceId,
      @RequestParam(defaultValue = "") String project,
      @RequestParam(defaultValue = "") String customer)
      throws java.io.IOException {
    return ResponseEntity.ok()
        .contentType(
            MediaType.parseMediaType(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=gewu-devices.xlsx")
        .body(
            ledger.export(
                actor(a),
                new GewuDeviceLedgerService.Filter(
                    from, to, provinceId, project, customer, 0, 100)));
  }
  private final com.pluto.ndi.shared.excel.FilteredCsvExport csv;

    public static final com.pluto.ndi.shared.excel.ExportColumnSelector.Spec EXPORT_SPEC = createExportSpec();
    private static final java.time.format.DateTimeFormatter SHANGHAI_TIME =
        java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(java.time.ZoneId.of("Asia/Shanghai"));

    private static com.pluto.ndi.shared.excel.ExportColumnSelector.Spec createExportSpec() {
      var fields = new ArrayList<>(GewuDeviceLedgerService.FIELDS);
      fields.add("更新时间");
      return com.pluto.ndi.shared.excel.ExportColumnSelector.Spec.builder(fields)
          .alias("updated-at", "更新时间")
          .build();
    }

    @GetMapping("/export.csv")
    public ResponseEntity<byte[]> exportCsv(Authentication auth,
        @RequestParam org.springframework.util.MultiValueMap<String,String> q) {
      return csv.download(actor(auth),"GEWU_DEVICE","GEWU_DEVICE",EXPORT_SPEC,q,page -> ledger.exportRows(actor(auth),new GewuDeviceLedgerService.Filter(q.getFirst("from"),q.getFirst("to"),q.getFirst("provinceId")==null||q.getFirst("provinceId").isBlank()?null:UUID.fromString(q.getFirst("provinceId")),q.getFirst("project"),q.getFirst("customer"),page,100)).items().stream().map(e -> {
        var row = new LinkedHashMap<>(e.fields());
        row.put("统计月份",e.month());row.put("接口人",e.reviewerName());row.put("所属省分",e.provinceName());row.put("所属地市",e.cityName());row.put("客户名称",e.customerName());row.put("项目名称",e.projectName());row.put("所属行业",e.industry());
        row.put("更新时间", e.updatedAt() == null ? "" : SHANGHAI_TIME.format(e.updatedAt()));
        return (Map<String,String>)row;
      }).toList());
    }

}
