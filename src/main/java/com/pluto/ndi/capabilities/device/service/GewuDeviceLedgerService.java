package com.pluto.ndi.capabilities.device.service;

import com.pluto.ndi.capabilities.device.domain.DeviceFields;
import com.pluto.ndi.capabilities.device.mapper.GewuDeviceMapper;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.capabilities.util.CapabilityHeaders;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.excel.TabularWorkbook;
import com.pluto.ndi.shared.filter.ListSorting;
import com.pluto.ndi.shared.imports.ValidationErrors;
import com.pluto.ndi.shared.web.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 设备独立台账与父项目共用真实设备记录，不复制项目及附件。 */
@Service
@Transactional
public class GewuDeviceLedgerService {
  public static final List<String> MATCH = List.of("所属省分", "所属地市", "客户名称", "项目名称");
  public static final List<String> FIELDS =
      java.util.stream.Stream.concat(
              java.util.stream.Stream.concat(java.util.stream.Stream.of("统计月份", "接口人"), java.util.stream.Stream.concat(MATCH.stream(), java.util.stream.Stream.of("所属行业"))),
              DeviceFields.FIELDS.stream())
          .toList();
  private final NamedParameterJdbcTemplate jdbc;
  private final IdentityDirectory identity;
  private final OrganizationDirectory organizations;
  private final GewuDeviceService devices;
  private final AuditWriter audit;
  private final com.fasterxml.jackson.databind.ObjectMapper json;
  private final ListSorting sorting;

  @Autowired
  public GewuDeviceLedgerService(
      NamedParameterJdbcTemplate jdbc,
      IdentityDirectory identity,
      OrganizationDirectory organizations,
      GewuDeviceService devices,
      AuditWriter audit,
      com.fasterxml.jackson.databind.ObjectMapper json,
      ListSorting sorting) {
    this.jdbc = jdbc;
    this.identity = identity;
    this.organizations = organizations;
    this.devices = devices;
    this.audit = audit;
    this.json = json;
    this.sorting = sorting;
  }

  public GewuDeviceLedgerService(
      NamedParameterJdbcTemplate jdbc,
      IdentityDirectory identity,
      OrganizationDirectory organizations,
      GewuDeviceService devices,
      AuditWriter audit,
      com.fasterxml.jackson.databind.ObjectMapper json) {
    this(jdbc, identity, organizations, devices, audit, json, null);
  }

  private static BusinessException invalid(String message) {
    return com.pluto.ndi.capabilities.util.CapabilityErrors.invalid(message);
  }

  public ProjectDataScope scope(UUID actor) {
    return scope(actor, "view");
  }

  private ProjectDataScope scope(UUID actor, String action) {
    return identity.findPermissionScope(actor, "capability.gewu_devices:" + action)
        .orElseThrow(RolePermissionService::forbidden);
  }

  private String restriction(UUID actor, MapSqlParameterSource args, String action) {
    var s = scope(actor, action);
    return switch (s.level()) {
      case NATIONAL -> "";
      case CITY -> {
        args.addValue("city", s.organizationId().toString());
        yield " AND p.city_id=UUID_TO_BIN(:city)";
      }
      case PROVINCE -> {
        args.addValue("provinces", s.provinceIds().stream().map(UUID::toString).toList());
        if (s.additionalCity() == null) yield " AND BIN_TO_UUID(p.province_id) IN (:provinces)";
        args.addValue("scopeCityProvince", s.additionalCityProvince().toString());
        args.addValue("scopeCity", s.additionalCity().toString());
        yield " AND (BIN_TO_UUID(p.province_id) IN (:provinces) OR"
            + " (p.province_id=UUID_TO_BIN(:scopeCityProvince) AND p.city_id=UUID_TO_BIN(:scopeCity)))";
      }
    };
  }

  public boolean writable(UUID actor) {
    return identity.findPermissionScope(actor, "capability.gewu_devices:import").isPresent();
  }

  public void authorizeImport(UUID actor) {
    scope(actor, "import");
  }

  public record Filter(
      String from,
      String to,
      UUID provinceId,
      String project,
      String customer,
      int page,
      int size,
      String sortField,
      String sortDirection) {
    public Filter(
        String from,
        String to,
        UUID provinceId,
        String project,
        String customer,
        int page,
        int size) {
      this(from, to, provinceId, project, customer, page, size, null, null);
    }
  }

  public record Row(
      UUID id,
      long version,
      UUID deploymentId,
      String month,
      String provinceName,
      String cityName,
      String customerName,
      String projectName,
      String reviewerName,
      String industry,
      Map<String, String> fields,
      java.time.Instant updatedAt) {
    public Row(
        UUID id,
        long version,
        UUID deploymentId,
        String month,
        String provinceName,
        String cityName,
        String customerName,
        String projectName,
        String reviewerName,
        String industry,
        Map<String, String> fields) {
      this(id, version, deploymentId, month, provinceName, cityName, customerName, projectName,
          reviewerName, industry, fields, null);
    }
  }

  public record Listing(
      List<Row> items,
      long totalElements,
      int totalPages,
      int page,
      int size,
      boolean canMaintain) {}

  private static final String FROM =
      " FROM capability_gewu_device d JOIN capability_gewu_deployment p ON p.id=d.deployment_id"
          + " JOIN organization_province v ON v.id=p.province_id JOIN organization_city c ON"
          + " c.id=p.city_id ";

  private String where(UUID actor, Filter f, MapSqlParameterSource args, String action) {
    if (f.page() < 0
        || f.page() > 100000
        || f.size() < 1
        || f.size() > 100
        || Objects.toString(f.project(), "").length() > 300
        || Objects.toString(f.customer(), "").length() > 300) throw invalid("筛选参数无效");
    var sql = " WHERE p.deleted_at IS NULL AND d.deleted_at IS NULL" + restriction(actor, args, action);
    if (f.from() != null && !f.from().isBlank()) {
      args.addValue(
          "from", com.pluto.ndi.shared.filter.ListFilters.months(List.of(f.from())).getFirst());
      sql += " AND d.metric_month>=:from";
    }
    if (f.to() != null && !f.to().isBlank()) {
      args.addValue(
          "to", com.pluto.ndi.shared.filter.ListFilters.months(List.of(f.to())).getFirst());
      sql += " AND d.metric_month<=:to";
    }
    if (f.from() != null
        && f.to() != null
        && !f.from().isBlank()
        && !f.to().isBlank()
        && f.from().compareTo(f.to()) > 0) throw invalid("统计月份范围无效");
    if (f.provinceId() != null) {
      args.addValue("province", f.provinceId().toString());
      sql += " AND p.province_id=UUID_TO_BIN(:province)";
    }
    for (var field : List.of("项目名称", "客户名称")) {
      var value = field.equals("项目名称") ? f.project() : f.customer();
      var key = field.equals("项目名称") ? "project" : "customer";
      if (value != null && !value.isBlank()) {
        args.addValue(
            key,
            "%" + value.strip().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%");
        sql +=
            " AND JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.\""
                + field
                + "\"')) LIKE :"
                + key
                + " ESCAPE '!'";
      }
    }
    return sql;
  }

  public Listing list(UUID actor, Filter f) {
    return list(actor, f, "view");
  }

  public Listing exportRows(UUID actor, Filter f) {
    return list(actor, f, "export");
  }

  private Listing list(UUID actor, Filter f, String action) {
    var args = new MapSqlParameterSource();
    var where = where(actor, f, args, action);
    var total = jdbc.queryForObject("SELECT COUNT(*)" + FROM + where, args, Long.class);
    args.addValue("size", f.size()).addValue("offset", (long) f.page() * f.size());
    String order = sorting == null ? "d.metric_month DESC,d.id"
        : sorting.sql("GEWU_DEVICE", f.sortField(), f.sortDirection(), "d.metric_month DESC,d.id", "d.id");
    var items =
        jdbc.query(
            "SELECT BIN_TO_UUID(d.id) id,BIN_TO_UUID(p.id)"
                + " parent,d.version_no,d.metric_month,d.fields,d.updated_at,v.province_name,c.city_name,JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.\"客户名称\"'))"
                + " customer,JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.\"项目名称\"')) project,"
                + " JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.\"接口人\"')) reviewer,"
                + " JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.\"所属行业\"')) industry"
                + FROM
                + where
                + " ORDER BY " + order + " LIMIT :size OFFSET :offset",
            args,
            (rs, n) -> {
              try {
                var updatedAt = rs.getTimestamp("updated_at");
                return new Row(
                    UUID.fromString(rs.getString("id")),
                    rs.getLong("version_no"),
                    UUID.fromString(rs.getString("parent")),
                    rs.getString("metric_month"),
                    rs.getString("province_name"),
                    rs.getString("city_name"),
                    rs.getString("customer"),
                    rs.getString("project"),
                    rs.getString("reviewer"),
                    rs.getString("industry"),
                    json.readValue(
                        rs.getString("fields"),
                        new com.fasterxml.jackson.core.type.TypeReference<
                            Map<String, String>>() {}),
                    updatedAt == null ? null : updatedAt.toInstant());
              } catch (java.io.IOException failure) {
                throw new IllegalStateException(failure);
              }
            });
    return new Listing(
        items,
        total,
        (int) ((total + f.size() - 1) / f.size()),
        f.page(),
        f.size(),
        writable(actor));
  }

  public Map<String, Object> reference(UUID actor) {
    return reference(actor, "view");
  }

  public Map<String, Object> importReference(UUID actor) {
    var locations = ImportLocations.enabled(organizations, scope(actor, "import")::contains);
    return Map.of("provinces", locations.provinces(), "cities", locations.cities(),
        "canMaintain", true);
  }

  private Map<String, Object> reference(UUID actor, String action) {
    var s = scope(actor, action);
    var cities =
        organizations.findEnabledCities().stream()
            .filter(
                c ->
                    s.contains(c.provinceId(), c.id()))
            .toList();
    var ids =
        cities.stream().map(CityOption::provinceId).collect(java.util.stream.Collectors.toSet());
    return Map.of(
        "provinces",
        organizations.findEnabledProvinces().stream().filter(p -> ids.contains(p.id())).toList(),
        "cities",
        cities,
        "canMaintain",
        writable(actor));
  }

  public GewuDeviceMapper.Device detail(UUID actor, UUID id) {
    var args = new MapSqlParameterSource("id", id.toString());
    var ids =
        jdbc.query(
            "SELECT BIN_TO_UUID(p.id)"
                + FROM
                + " WHERE d.id=UUID_TO_BIN(:id) AND p.deleted_at IS NULL AND d.deleted_at IS NULL"
                + restriction(actor, args, "view"),
            args,
            (rs, n) -> UUID.fromString(rs.getString(1)));
    if (ids.isEmpty()) throw com.pluto.ndi.capabilities.util.CapabilityErrors.missing();
    return devices.detail(actor, ids.getFirst(), id);
  }

  public record Detail(
      GewuDeviceMapper.Device device, Map<String, String> parentFields, boolean canMaintain, boolean canDelete) {}

  public Detail view(UUID actor, UUID id) {
    var device = detail(actor, id);
    var fields =
        jdbc.queryForMap(
            "SELECT v.province_name province,c.city_name"
                + " city,JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.\"客户名称\"'))"
                + " customer,JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.\"项目名称\"')) project,"
                + " JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.\"接口人\"')) reviewer,"
                + " JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.\"所属行业\"')) industry FROM"
                + " capability_gewu_deployment p JOIN organization_province v ON v.id=p.province_id"
                + " JOIN organization_city c ON c.id=p.city_id WHERE p.id=UUID_TO_BIN(:id) AND"
                + " p.deleted_at IS NULL",
            Map.of("id", device.deploymentId().toString()));
    return new Detail(
        device,
        Map.of(
            "接口人", Objects.toString(fields.get("reviewer"), ""),
            "所属行业", Objects.toString(fields.get("industry"), ""),
            "所属省分",
            Objects.toString(fields.get("province"), ""),
            "所属地市",
            Objects.toString(fields.get("city"), ""),
            "客户名称",
            Objects.toString(fields.get("customer"), ""),
            "项目名称",
            Objects.toString(fields.get("project"), "")),
        devices.canMaintain(actor, device.deploymentId()), devices.canDelete(actor, device.deploymentId()));
  }

  private com.pluto.ndi.shared.imports.ImportTemplateProvider templates;

  @org.springframework.beans.factory.annotation.Autowired(required = false)
  void setTemplateProvider(com.pluto.ndi.shared.imports.ImportTemplateProvider templates) {
    this.templates = templates;
  }

  public byte[] template(UUID actor) throws java.io.IOException {
    authorizeImport(actor);
    var ref = importReference(actor);
    @SuppressWarnings("unchecked")
    var provinces = (List<ProvinceOption>) ref.get("provinces");
    @SuppressWarnings("unchecked")
    var cities = (List<CityOption>) ref.get("cities");
    var regions = new LinkedHashMap<String, List<String>>();
    provinces.forEach(
        p ->
            regions.put(
                p.name(),
                cities.stream()
                    .filter(c -> c.provinceId().equals(p.id()))
                    .map(CityOption::name)
                    .toList()));
    var names = List.copyOf(regions.keySet());
    var headers = CapabilityHeaders.titles(FIELDS,
        field -> field.equals("统计月份") || MATCH.contains(field) || DeviceFields.REQUIRED.contains(field),
        names, names.isEmpty() ? List.of() : regions.get(names.getFirst()));
    var headerByField = new LinkedHashMap<String, String>();
    for (int i = 0; i < FIELDS.size(); i++) headerByField.put(FIELDS.get(i), headers.get(i));
    var config = templates == null ? null : templates.activeTemplate(com.pluto.ndi.shared.imports.ImportTemplateKey.GEWU_DEVICES);
    var columns = com.pluto.ndi.shared.excel.ExcelTemplateStyles.resolveColumns(FIELDS, config, headerByField::get);
    return ExcelWorkbook.guidedTemplate(columns, Set.of(), List.of(
        "数据列为常规格式。统计月份填写年月，例如 2026-05。最多 2000 条数据行。",
        "先选所属省分再选所属地市，修改省分后请重新选择地市。设备是否可直接连网请从下拉列表选择。",
        "所属省分、所属地市、客户名称、项目名称须精确匹配已有部署项目。接口人和所属行业如填写须与项目一致。",
        "当月新增接入设备数量和日均数据采集量（条）须为 1–2147483647 的正整数。",
        "重复导入将新增明细，仅导入文字和设备数据，不包含附件。"), d -> {
          d.dependent("所属省分", "所属地市", regions);
          d.list("设备是否可直接连网", List.of("是", "否"));
        });
  }

  public java.util.function.Function<Map<String, String>, Command> batchValidator(UUID actor) {
    authorizeImport(actor);
    var cache = new HashMap<List<String>, Command>();
    return cells -> {
      var key = MATCH.stream().map(f -> Objects.toString(cells.get(f), "")).toList();
      var cached = cache.get(key);
      if (cached == null) {
        var command = validate(actor, cells);
        cache.put(key, command);
        return command;
      }
      var input =
          new DeviceFields.Input(
              cells.get("统计月份"),
              cells.entrySet().stream()
                  .filter(e -> DeviceFields.FIELDS.contains(e.getKey()))
                  .collect(
                      java.util.stream.Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue)));
      devices.validate(input);
      validateParentLabels(cells, cached.parent());
      return new Command(cached.parent(), input);
    };
  }

  public record Command(UUID parent, DeviceFields.Input input) {}

  @Transactional(readOnly = true, noRollbackFor = BusinessException.class)
  public Command validate(UUID actor, Map<String, String> cells) {
    authorizeImport(actor);
    var errors = new ValidationErrors();
    for (var key : MATCH) if (Objects.toString(cells.get(key), "").isBlank()) errors.add(key, "必填");
    var input =
        new DeviceFields.Input(
            cells.get("统计月份"),
            cells.entrySet().stream()
                .filter(e -> DeviceFields.FIELDS.contains(e.getKey()))
                .collect(
                    java.util.stream.Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue)));
    errors.get("设备信息", () -> devices.validate(input));
    var location = organizations.findEnabledLocationByNames(cells.get("所属省分"), cells.get("所属地市"));
    UUID parent = null;
    if (location.isEmpty()) errors.add("所属省分/所属地市", "请核对有效省市及其对应关系");
    else {
      var args =
          new MapSqlParameterSource("province", location.get().provinceId().toString())
              .addValue("matchCity", location.get().cityId().toString())
              .addValue("project", cells.get("项目名称"))
              .addValue("customer", cells.get("客户名称"));
      var ids =
          jdbc.query(
              "SELECT BIN_TO_UUID(p.id) FROM capability_gewu_deployment p WHERE p.deleted_at IS"
                  + " NULL AND p.province_id=UUID_TO_BIN(:province) AND"
                  + " p.city_id=UUID_TO_BIN(:matchCity) AND"
                  + " CAST(JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.\"项目名称\"')) AS"
                  + " BINARY)=CAST(:project AS BINARY) AND"
                  + " CAST(JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.\"客户名称\"')) AS"
                  + " BINARY)=CAST(:customer AS BINARY)"
                  + restriction(actor, args, "import"),
              args,
              (rs, n) -> UUID.fromString(rs.getString(1)));
      if (ids.size() != 1) errors.add("所属部署项目", ids.isEmpty() ? "未找到有维护权限的匹配项目" : "匹配多个项目，请先核对主清单");
      else {
        parent = ids.getFirst();
      }
    }
    if (parent != null) {
      var matchedParent = parent;
      errors.get("主项信息", () -> { validateParentLabels(cells, matchedParent); return true; });
    }
    errors.throwIfAny(GewuDeviceLedgerService::invalid);
    return new Command(parent, input);
  }

  private void validateParentLabels(Map<String, String> cells, UUID parent) {
    var fields = jdbc.queryForObject("SELECT details FROM capability_gewu_deployment WHERE id=UUID_TO_BIN(:id)", Map.of("id", parent.toString()), String.class);
    try {
      var values = json.readTree(fields);
      var errors = new ValidationErrors();
      for (var field : List.of("接口人", "所属行业")) {
        var input = Objects.toString(cells.get(field), "").strip();
        if (!input.isBlank() && !input.equals(values.path(field).asText(""))) errors.add(field, "与所属部署项目不一致，请核对主清单");
      }
      errors.throwIfAny(GewuDeviceLedgerService::invalid);
    } catch (java.io.IOException failure) { throw new IllegalStateException(failure); }
  }

  public UUID create(UUID actor, Map<String, String> cells) {
    var c = validate(actor, cells);
    return devices.saveImported(actor, c.parent(), c.input());
  }

  public byte[] export(UUID actor, Filter f) throws java.io.IOException {
    var rows = new ArrayList<Map<String, String>>();
    for (int page = 0; ; page++) {
      var result =
          exportRows(actor,
              new Filter(f.from(), f.to(), f.provinceId(), f.project(), f.customer(), page, 100));
      for (var row : result.items()) {
        var values = new LinkedHashMap<>(row.fields());
        values.put("统计月份", row.month());
        values.put("所属省分", row.provinceName());
        values.put("所属地市", row.cityName());
        values.put("客户名称", row.customerName());
        values.put("项目名称", row.projectName());
        values.put("接口人", row.reviewerName());
        values.put("所属行业", row.industry());
        rows.add(values);
      }
      if (page + 1 >= result.totalPages()) break;
    }
    audit.record(actor, "GEWU_DEVICE", null, "EXPORTED", Map.of("count", rows.size()));
    return TabularWorkbook.write(FIELDS, rows);
  }
}
