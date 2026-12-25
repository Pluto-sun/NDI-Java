package com.pluto.ndi.capabilities;

import com.pluto.ndi.shared.filter.ListFilters;

import static com.pluto.ndi.capabilities.GewuDeploymentService.*;

import com.pluto.ndi.shared.reporting.DashboardSummary;
import com.pluto.ndi.organization.service.CityOption;
import com.pluto.ndi.capabilities.util.CapabilityHeaders;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.imports.ImportControllerBase;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/capability/gewu-deployments")
public class GewuDeploymentController extends ImportControllerBase {
    private final GewuDeploymentService deployments;
    private final ApiResponseFactory responses;
    private final com.pluto.ndi.capabilities.device.service.GewuDeviceService devices;

    public GewuDeploymentController(
            GewuDeploymentService deployments,
            GewuImportService imports,
            ApiResponseFactory responses, com.pluto.ndi.capabilities.device.service.GewuDeviceService devices, com.pluto.ndi.shared.excel.FilteredCsvExport csv) {
        super(imports, responses);
        this.deployments = deployments;
        this.devices = devices;
        this.responses = responses;
        this.csv = csv;
    }

    @GetMapping("/dashboard")
    public ApiResponse<DashboardSummary> dashboard(Authentication auth) {
        return responses.success(deployments.dashboard(actor(auth)));
    }

    @GetMapping
    public ApiResponse<?> list(
            Authentication auth,
            @RequestParam(required = false) String sortField,
            @RequestParam(required = false) String sortDirection,
            @RequestParam(required = false) List<String> provinceId,
            @RequestParam(required = false) List<String> cityId,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "") String deploymentVersion,
            @RequestParam(required = false) List<String> connected,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        var listing = deployments.list(
                        actor(auth),
                        ListFilters.ids(provinceId),
                        ListFilters.ids(cityId),
                        search,
                        deploymentVersion,
                        connected,
                        page,
                        size, sortField, sortDirection);
        var permissions=devices.permissions(actor(auth),listing.items());
        return responses.success(new DeviceListing(listing.items().stream().map(d -> new DeviceDeployment(d.id(),d.version(),d.provinceId(),d.cityId(),d.fields(),permissions.get(d.id()))).toList(),listing.totalElements(),listing.totalPages(),listing.page(),listing.size()));
    }

    public record DeviceDeployment(UUID id,long version,UUID provinceId,UUID cityId,java.util.Map<String,String> fields,boolean canMaintainDevices){}
    public record DeviceListing(List<DeviceDeployment> items,long totalElements,int totalPages,int page,int size){}

    @GetMapping("/export")
    public org.springframework.http.ResponseEntity<byte[]> export(Authentication auth,
            @RequestParam(required=false) List<String> provinceId, @RequestParam(required=false) List<String> cityId,
            @RequestParam(defaultValue="") String search, @RequestParam(defaultValue="") String deploymentVersion,
            @RequestParam(required=false) List<String> connected) throws IOException {
        return org.springframework.http.ResponseEntity.ok().contentType(org.springframework.http.MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
            .header("Content-Disposition","attachment; filename=gewu-deployments.xlsx")
            .body(deployments.export(actor(auth),ListFilters.ids(provinceId),ListFilters.ids(cityId),search,deploymentVersion,connected));
    }

    @GetMapping("/reference-data")
    public ApiResponse<Reference> reference(Authentication auth,
            @RequestParam(required = false) @jakarta.validation.constraints.Pattern(regexp = "import") String purpose) {
        return responses.success("import".equals(purpose)
                ? deployments.reference(actor(auth), "capability.gewu:import")
                : deployments.reference(actor(auth)));
    }

    @GetMapping("/{id}")
    public ApiResponse<Deployment> detail(Authentication auth, @PathVariable UUID id) {
        return responses.success(deployments.detail(actor(auth), id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Deployment> create(Authentication auth, @RequestBody Input body) {
        return responses.success(deployments.create(actor(auth), body));
    }

    public record Update(long version, Input deployment) {}

    @PutMapping("/{id}")
    public ApiResponse<Deployment> update(
            Authentication auth, @PathVariable UUID id, @RequestBody Update body) {
        return responses.success(
                deployments.update(actor(auth), id, body.version(), body.deployment()));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(
            Authentication auth, @PathVariable UUID id, @RequestParam long version) {
        deployments.delete(actor(auth), id, version);
        return responses.success(null);
    }

    @Override
    protected UUID actor(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof ActorPrincipal principal))
            throw failure(HttpStatus.FORBIDDEN, "无格物部署维护权限");
        return principal.userId();
    }

    private com.pluto.ndi.shared.imports.ImportTemplateProvider templates;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setTemplateProvider(com.pluto.ndi.shared.imports.ImportTemplateProvider templates) {
        this.templates = templates;
    }

    @Override
    protected byte[] templateBytes(UUID actor) throws IOException {
        var reference = deployments.reference(actor, "capability.gewu:import");
        var citiesByProvince = reference.cities().stream()
                .collect(Collectors.groupingBy(CityOption::provinceId,
                        Collectors.mapping(CityOption::name, Collectors.toList())));
        var citiesByProvinceName = new LinkedHashMap<String, List<String>>();
        for (var province : reference.provinces()) {
            citiesByProvinceName.put(province.name(), citiesByProvince.getOrDefault(province.id(), List.of()));
        }
        var provinces = List.copyOf(citiesByProvinceName.keySet());
        var headers = CapabilityHeaders.titles(FIELDS, REQUIRED::contains, provinces,
                provinces.isEmpty() ? List.of() : citiesByProvinceName.get(provinces.getFirst()));
        var headerByField = new LinkedHashMap<String, String>();
        for (int i = 0; i < FIELDS.size(); i++) headerByField.put(FIELDS.get(i), headers.get(i));
        var config = templates == null ? null : templates.activeTemplate(com.pluto.ndi.shared.imports.ImportTemplateKey.GEWU_DEPLOYMENTS);
        var columns = com.pluto.ndi.shared.excel.ExcelTemplateStyles.resolveColumns(FIELDS, config, headerByField::get);
        return ExcelWorkbook.guidedTemplate(columns, java.util.Set.of(), List.of(
                "数据列为常规格式。先选省份再选地市，修改省份后请重新选择地市。",
                "上一周期是否已接设备、是否最新工具包、是否可升级工具包请从下拉列表选择。",
                "物模型总数、接入设备总数量、协议数量、日均上报数据量须为非负整数。",
                "设备接入日期须完整到日，例如 2026-05-15。"), dropdowns -> {
            dropdowns.dependent("省份", "地市", citiesByProvinceName);
            reference.options().forEach(dropdowns::list);
        });
    }
  private final com.pluto.ndi.shared.excel.FilteredCsvExport csv;

    public static final com.pluto.ndi.shared.excel.ExportColumnSelector.Spec EXPORT_SPEC = createExportSpec();

    private static com.pluto.ndi.shared.excel.ExportColumnSelector.Spec createExportSpec() {
      var fields = new java.util.ArrayList<>(FIELDS);
      fields.add("更新时间");
      return com.pluto.ndi.shared.excel.ExportColumnSelector.Spec.builder(fields)
          .alias("updated-at", "更新时间")
          .build();
    }

    @GetMapping("/export.csv")
    public org.springframework.http.ResponseEntity<byte[]> exportCsv(Authentication auth,
        @RequestParam org.springframework.util.MultiValueMap<String,String> q) {
      return csv.download(actor(auth),"GEWU_DEPLOYMENT","GEWU",EXPORT_SPEC,q,page -> deployments.exportRows(actor(auth),ListFilters.ids(q.get("provinceId")),ListFilters.ids(q.get("cityId")),java.util.Objects.toString(q.getFirst("search"),""),java.util.Objects.toString(q.getFirst("deploymentVersion"),""),q.get("connected"),page,100,q.getFirst("sortField"),q.getFirst("sortDirection")).items().stream().map(e -> e.fields()).toList());
    }

}
