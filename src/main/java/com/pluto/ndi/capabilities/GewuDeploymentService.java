package com.pluto.ndi.capabilities;

import com.pluto.ndi.shared.excel.ImportCellValues;
import com.pluto.ndi.shared.filter.ListFilters;

import com.pluto.ndi.shared.reporting.DashboardSummary;
import com.pluto.ndi.shared.reporting.DashboardSummary.Metric;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.ErrorCode;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Transactional
public class GewuDeploymentService {
    static final List<String> REQUIRED =
            List.of(
                    "接口人",
                    "省份",
                    "地市",
                    "客户名称",
                    "项目名称",
                    "制造类型",
                    "国民经济行业分类",
                    "所属行业",
                    "部署版本",
                    "上一周期是否已接设备");
    static final List<String> FIELDS =
            java.util.stream.Stream.concat(
                            REQUIRED.stream(),
                            List.of(
                                    "物模型总数",
                                    "接入设备总数量",
                                    "协议数量",
                                    "日均上报数据量",
                                    "设备接入日期",
                                    "是否最新工具包",
                                    "是否可升级工具包",
                                    "备注")
                                    .stream())
                    .toList();
    private static final Map<String, List<String>> OPTIONS =
            Map.of(
                    "上一周期是否已接设备", List.of("是", "否"),
                    "是否最新工具包", List.of("是", "否", "不涉及"),
                    "是否可升级工具包", List.of("是", "否", "不涉及"));
    private static final DateTimeFormatter DATE =
            DateTimeFormatter.ofPattern("uuuu-M-d").withResolverStyle(ResolverStyle.STRICT);
    private static final String SELECT =
            """
            SELECT BIN_TO_UUID(d.id) id, BIN_TO_UUID(d.province_id) province,
                BIN_TO_UUID(d.city_id) city, d.version_no, d.details,
                p.province_name, c.city_name, d.updated_at
            FROM capability_gewu_deployment d
            JOIN organization_province p ON p.id=d.province_id
            JOIN organization_city c ON c.id=d.city_id
            """;

    public record Input(UUID provinceId, UUID cityId, Map<String, String> fields) {}

    public record Deployment(
            UUID id, long version, UUID provinceId, UUID cityId, Map<String, String> fields) {}

    public record Reference(
            List<ProvinceOption> provinces, List<CityOption> cities, Map<String, List<String>> options) {}

    public record Listing(
            List<Deployment> items, long totalElements, int totalPages, int page, int size) {}

    private com.pluto.ndi.shared.filter.ListSorting sorting;

    private final IdentityDirectory identities;
    private final OrganizationDirectory organizations;
    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper json;
    private final AuditWriter audit;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public GewuDeploymentService(
            IdentityDirectory identities,
            OrganizationDirectory organizations,
            NamedParameterJdbcTemplate jdbc,
            ObjectMapper json,
            AuditWriter audit,
            Clock clock, com.pluto.ndi.shared.filter.ListSorting sorting) {
        this(identities, organizations, jdbc, json, audit, clock);
        this.sorting = sorting;
    }

    public GewuDeploymentService(
            IdentityDirectory identities,
            OrganizationDirectory organizations,
            NamedParameterJdbcTemplate jdbc,
            ObjectMapper json,
            AuditWriter audit,
            Clock clock) {
        this.identities = identities;
        this.organizations = organizations;
        this.jdbc = jdbc;
        this.json = json;
        this.audit = audit;
        this.clock = clock;
    }

    ProjectDataScope scope(UUID actor, String key) {
        return identities.findPermissionScope(actor, key)
                .orElseThrow(com.pluto.ndi.identity.service.RolePermissionService::forbidden);
    }

    @Transactional(readOnly = true)
    public Reference reference(UUID actor) {
        return reference(actor, "capability.gewu:view");
    }

    Reference reference(UUID actor, String key) {
        var scope = scope(actor, key);
        if (key.endsWith(":import")) {
            var locations = ImportLocations.enabled(organizations, scope::contains);
            return new Reference(locations.provinces(), locations.cities(), OPTIONS);
        }
        var cities =
                organizations.findEnabledCities().stream()
                        .filter(city -> scope.contains(city.provinceId(), city.id()))
                        .toList();
        var provinces = cities.stream().map(CityOption::provinceId).collect(Collectors.toSet());
        return new Reference(
                organizations.findEnabledProvinces().stream()
                        .filter(province -> provinces.contains(province.id()))
                        .toList(),
                cities,
                OPTIONS);
    }

    private StringBuilder restriction(UUID actor, MapSqlParameterSource args, String key) {
        var scope = scope(actor, key);
        var where = new StringBuilder(" WHERE d.deleted_at IS NULL");
        switch (scope.level()) {
            case CITY -> {
                where.append(" AND d.city_id=UUID_TO_BIN(:scopeCity)");
                args.addValue("scopeCity", scope.organizationId().toString());
            }
            case PROVINCE -> {
                if (scope.additionalCity() == null) {
                    where.append(" AND BIN_TO_UUID(d.province_id) IN (:scopeProvinces)");
                } else {
                    where.append(" AND (BIN_TO_UUID(d.province_id) IN (:scopeProvinces) OR"
                            + " (d.province_id=UUID_TO_BIN(:scopeCityProvince) AND d.city_id=UUID_TO_BIN(:scopeCity)))");
                    args.addValue("scopeCityProvince", scope.additionalCityProvince().toString());
                    args.addValue("scopeCity", scope.additionalCity().toString());
                }
                args.addValue(
                        "scopeProvinces",
                        scope.provinceIds().stream().map(UUID::toString).toList());
            }
            case NATIONAL -> {}
        }
        return where;
    }

    @Transactional(readOnly = true)
    public DashboardSummary dashboard(UUID actor) {
        var args = new MapSqlParameterSource();
        return DashboardSummary.quantities(jdbc.query("""
                SELECT p.province_name, COUNT(*) AS records
                FROM capability_gewu_deployment d JOIN organization_province p ON p.id=d.province_id
                """ + restriction(actor, args, "cockpit.gewu:view") + " GROUP BY p.province_name ORDER BY records DESC, p.province_name",
                args, (rs, row) -> new Metric(rs.getString("province_name"), rs.getLong("records"), (String) null)));
    }

    @Transactional(readOnly = true)
    public Listing list(
            UUID actor,
            List<UUID> provinces,
            List<UUID> cities,
            String search,
            String version,
            List<String> connected,
            int page,
            int size) {
        return list(actor, provinces, cities, search, version, connected, page, size, null, null);
    }

    public Listing list(
            UUID actor,
            List<UUID> provinces,
            List<UUID> cities,
            String search,
            String version,
            List<String> connected,
            int page,
            int size, String sortField, String sortDirection) {
        return list(actor, provinces, cities, search, version, connected, page, size, sortField, sortDirection, "view");
    }

    @Transactional(readOnly = true)
    public Listing exportRows(UUID actor, List<UUID> provinces, List<UUID> cities, String search,
            String version, List<String> connected, int page, int size, String sortField, String sortDirection) {
        return list(actor, provinces, cities, search, version, connected, page, size, sortField, sortDirection, "export");
    }

    private Listing list(UUID actor, List<UUID> provinces, List<UUID> cities, String search,
            String version, List<String> connected, int page, int size, String sortField, String sortDirection, String action) {
        if (page < 0
                || page > 100000
                || size < 1
                || size > 100
                || search.length() > 300
                || version.length() > 100
               ) throw invalid("筛选或分页参数无效");
        var args = new MapSqlParameterSource();
        var where = restriction(actor, args, "capability.gewu:" + action);
        if (!cities.isEmpty()) {
            var locations = organizations.findEnabledCities().stream().collect(
                    java.util.stream.Collectors.toMap(CityOption::id, CityOption::provinceId));
            ListFilters.location(provinces, cities, locations::get);
        }
        if (!provinces.isEmpty()) {
            where.append(" AND BIN_TO_UUID(d.province_id) IN (:provinces)");
            args.addValue("provinces", provinces.stream().map(UUID::toString).toList());
        }
        if (!cities.isEmpty()) {
            where.append(" AND BIN_TO_UUID(d.city_id) IN (:cities)");
            args.addValue("cities", cities.stream().map(UUID::toString).toList());
        }
        if (!search.isBlank()) {
            where.append(
                    """
                     AND (JSON_UNQUOTE(JSON_EXTRACT(d.details,'$."项目名称"')) LIKE :search ESCAPE '!'
                        OR JSON_UNQUOTE(JSON_EXTRACT(d.details,'$."客户名称"')) LIKE :search ESCAPE '!'
                        OR JSON_UNQUOTE(JSON_EXTRACT(d.details,'$."接口人"')) LIKE :search ESCAPE '!')
                    """);
            args.addValue(
                    "search",
                    "%"
                            + search.strip()
                                    .replace("!", "!!")
                                    .replace("%", "!%")
                                    .replace("_", "!_")
                            + "%");
        }
        if (!version.isBlank()) {
            where.append(" AND JSON_UNQUOTE(JSON_EXTRACT(d.details,'$.\"部署版本\"'))=:version");
            args.addValue("version", version.strip());
        }
        var connectionStates = ListFilters.choices(connected, List.of("是", "否"));
        if (!connectionStates.isEmpty()) {
            where.append(
                    " AND JSON_UNQUOTE(JSON_EXTRACT(d.details,'$.\"上一周期是否已接设备\"')) IN (:connected)");
            args.addValue("connected", connectionStates);
        }
        long count =
                jdbc.queryForObject(
                        "SELECT COUNT(*) FROM capability_gewu_deployment d" + where,
                        args,
                        Long.class);
        args.addValue("size", size).addValue("offset", (long) page * size);
        var items =
                jdbc.query(
                        SELECT
                                + where
                                + " ORDER BY " + sorting.sql("GEWU", sortField, sortDirection, "d.updated_at DESC, d.id", "d.id") + " LIMIT :size OFFSET :offset",
                        args,
                        row());
        return new Listing(items, count, (int) ((count + size - 1) / size), page, size);
    }

    // 导出会记录审计，事务不能设为只读。
    @Transactional
    public byte[] export(UUID actor, List<UUID> provinces, List<UUID> cities, String search, String version, List<String> connected) throws java.io.IOException {
        var rows = new ArrayList<Map<String,String>>();
        for (int page=0;;page++) {
            var result = exportRows(actor, provinces, cities, search, version, connected, page, 100, null, null);
            result.items().forEach(item -> rows.add(item.fields()));
            if (page+1>=result.totalPages()) break;
        }
        var fields = new ArrayList<>(FIELDS); fields.add("更新时间");
        audit.record(actor,"GEWU_DEPLOYMENT",null,"EXPORTED",Map.of("count",rows.size()));
        return com.pluto.ndi.shared.excel.TabularWorkbook.write(fields,rows);
    }

    // 省市匹配失败由导入流程记录为行错误，预检事务仍须保存结果。
    @Transactional(readOnly = true, noRollbackFor = BusinessException.class)
    Input fromExcel(Map<String, String> fields) {
        var location =
                organizations
                        .findEnabledLocationByNames(fields.get("省份"), fields.get("地市"))
                        .orElse(null);
        return new Input(location == null ? null : location.provinceId(), location == null ? null : location.cityId(), fields);
    }

    @Transactional(readOnly = true, noRollbackFor = BusinessException.class)
    public Input validate(UUID actor, Input input) {
        return validate(actor, input, "import");
    }

    private Input validate(UUID actor, Input input, String action) {
        var scope = scope(actor, "capability.gewu:" + action);
        if (input == null || input.fields() == null) throw invalid("请填写部署信息");
        var errors = new com.pluto.ndi.shared.imports.ValidationErrors();
        if (input.provinceId() == null || input.cityId() == null) errors.add("省份和地市", "须匹配启用的组织");
        else {
            if (!scope.contains(input.provinceId(), input.cityId()))
                throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
            if (organizations.findEnabledLocation(input.provinceId(), input.cityId()).isEmpty()) errors.add("省份和地市", "须匹配启用的组织");
        }
        var fields = new LinkedHashMap<String, String>();
        for (String field : FIELDS) {
            if (field.equals("省份") || field.equals("地市")) continue;
            String value = Objects.toString(input.fields().get(field), "").strip();
            if (REQUIRED.contains(field) && value.isEmpty()) errors.add(field, "不能为空");
            if (value.length() > (field.equals("备注") ? 2000 : 300)) errors.add(field, "超出字数限制");
            if (!value.isEmpty()) fields.put(field, value);
        }
        for (String field : List.of("物模型总数", "接入设备总数量", "协议数量", "日均上报数据量")) {
            String value = fields.get(field);
            if (value == null) continue;
            try {
                long number = Long.parseLong(value.replace(",", ""));
                if (number < 0) throw new NumberFormatException();
                fields.put(field, Long.toString(number));
            } catch (NumberFormatException failure) {
                errors.add(field, "须为非负整数");
            }
        }
        for (var option : OPTIONS.entrySet()) {
            String value = fields.get(option.getKey());
            if (value != null && !option.getValue().contains(value))
                errors.add(option.getKey(), "取值无效");
        }
        if (fields.containsKey("设备接入日期")) {
            try {
                var raw = fields.get("设备接入日期");
                var day = "import".equals(action) ? ImportCellValues.completeDay(raw)
                        : LocalDate.parse(raw.replace('/', '-'), DATE);
                fields.put("设备接入日期", day.toString());
            } catch (DateTimeException failure) {
                errors.add("设备接入日期", "须为有效日期");
            }
        }
        errors.throwIfAny(GewuDeploymentService::invalid);
        return new Input(input.provinceId(), input.cityId(), fields);
    }

    java.util.Set<Input> existingDuplicates(java.util.List<Input> inputs) { return CapabilityBusinessKey.existing(jdbc,null,inputs,CapabilityBusinessKey::gewu); }

    boolean duplicate(Input input, UUID exceptId) {
        return CapabilityBusinessKey.exists(jdbc, null, CapabilityBusinessKey.gewu(input), exceptId);
    }

    public Deployment create(UUID actor, Input input) {
        return create(actor, input, "create");
    }

    Deployment createImported(UUID actor, Input input) {
        return create(actor, input, "import");
    }

    private Deployment create(UUID actor, Input input, String action) {
        var value = validate(actor, input, action);
        var id = UUID.randomUUID();
        CapabilityBusinessKey.save(duplicate(value, null), () -> jdbc.update(
                """
INSERT INTO capability_gewu_deployment(id,province_id,city_id,details,updated_at)
VALUES(UUID_TO_BIN(:id),UUID_TO_BIN(:province),UUID_TO_BIN(:city),CAST(:fields AS JSON),:at)
""",
                parameters(id, value)));
        audit.record(actor, "GEWU_DEPLOYMENT", id, "GEWU_DEPLOYMENT_CREATED", Map.of());
        return get(id, false);
    }

    public Deployment update(UUID actor, UUID id, long version, Input input) {
        lock(actor, id, version, "edit");
        var value = validate(actor, input, "edit");
        CapabilityBusinessKey.save(duplicate(value, id), () -> jdbc.update(
                """
                UPDATE capability_gewu_deployment SET province_id=UUID_TO_BIN(:province),
                    city_id=UUID_TO_BIN(:city),details=CAST(:fields AS JSON),
                    version_no=version_no+1,updated_at=:at WHERE id=UUID_TO_BIN(:id)
                """,
                parameters(id, value)));
        audit.record(
                actor,
                "GEWU_DEPLOYMENT",
                id,
                "GEWU_DEPLOYMENT_UPDATED",
                Map.of("version", version));
        return get(id, false);
    }

    public void delete(UUID actor, UUID id, long version) {
        lock(actor, id, version, "delete");
        jdbc.update(
                "UPDATE capability_gewu_deployment SET deleted_at=:at WHERE id=UUID_TO_BIN(:id)",
                Map.of("at", Timestamp.from(Instant.now(clock)), "id", id.toString()));
        audit.record(
                actor,
                "GEWU_DEPLOYMENT",
                id,
                "GEWU_DEPLOYMENT_DELETED",
                Map.of("version", version));
    }

    @Transactional(readOnly = true)
    public Deployment detail(UUID actor, UUID id) {
        var deployment = get(id, false);
        requireScope(actor, deployment.provinceId(), deployment.cityId(), "view");
        return deployment;
    }

    /** Device operations validate their own grants against the parent location. */
    public Deployment deviceParent(UUID id, boolean lock) {
        return get(id, lock);
    }

    private Deployment get(UUID id, boolean lock) {
        return jdbc
                .query(
                        SELECT
                                + " WHERE d.id=UUID_TO_BIN(:id) AND d.deleted_at IS NULL"
                                + (lock ? " FOR UPDATE" : ""),
                        Map.of("id", id.toString()),
                        row())
                .stream()
                .findFirst()
                .orElseThrow(() -> failure(HttpStatus.NOT_FOUND, "部署记录不存在"));
    }

    private void lock(UUID actor, UUID id, long version, String action) {
        var item = get(id, true);
        requireScope(actor, item.provinceId(), item.cityId(), action);
        if (item.version() != version) throw failure(HttpStatus.CONFLICT, "记录已变更，请刷新后重试");
    }

    private void requireScope(UUID actor, UUID province, UUID city, String action) {
        if (!scope(actor, "capability.gewu:" + action).contains(province, city))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    }

    private MapSqlParameterSource parameters(UUID id, Input input) {
        return new MapSqlParameterSource("id", id.toString())
                .addValue("province", input.provinceId().toString())
                .addValue("city", input.cityId().toString())
                .addValue("fields", encode(input.fields()))
                .addValue("at", Timestamp.from(Instant.now(clock)));
    }

    private RowMapper<Deployment> row() {
        return (rs, index) -> {
            try {
                Map<String, String> fields =
                        json.readValue(rs.getString("details"), new TypeReference<>() {});
                fields.put("省份", rs.getString("province_name"));
                fields.put("地市", rs.getString("city_name"));
                fields.put("更新时间", java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneId.of("Asia/Shanghai")).format(rs.getTimestamp("updated_at").toInstant()));
                return new Deployment(
                        UUID.fromString(rs.getString("id")),
                        rs.getLong("version_no"),
                        UUID.fromString(rs.getString("province")),
                        UUID.fromString(rs.getString("city")),
                        fields);
            } catch (com.fasterxml.jackson.core.JsonProcessingException failure) {
                throw new IllegalStateException("格物部署记录无法读取", failure);
            }
        };
    }

    private String encode(Map<String, String> fields) {
        try {
            return json.writeValueAsString(fields);
        } catch (com.fasterxml.jackson.core.JsonProcessingException failure) {
            throw new IllegalStateException("格物部署记录无法保存", failure);
        }
    }

    static BusinessException invalid(String text) {
        return failure(HttpStatus.BAD_REQUEST, text);
    }

    static BusinessException failure(HttpStatus status, String text) {
        return new BusinessException(
                new ErrorCode() {
                    public HttpStatus status() {
                        return status;
                    }

                    public String code() {
                        return "GEWU_DEPLOYMENT_" + status.name();
                    }

                    public String title() {
                        return text;
                    }

                    public String message() {
                        return text;
                    }
                });
    }
}
