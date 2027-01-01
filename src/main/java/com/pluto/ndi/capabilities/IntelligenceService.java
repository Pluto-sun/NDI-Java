package com.pluto.ndi.capabilities;

import com.pluto.ndi.capabilities.cockpit.dto.AgentYear;
import com.pluto.ndi.capabilities.cockpit.mapper.AgentYearMapper;
import com.pluto.ndi.shared.filter.LiveAgentFields;
import com.pluto.ndi.shared.excel.ImportCellValues;
import com.pluto.ndi.shared.filter.ListFilters;

import static com.pluto.ndi.capabilities.GewuDeploymentService.*;

import com.pluto.ndi.shared.reporting.AnnualDashboard;
import com.pluto.ndi.shared.reporting.CockpitYear;
import com.pluto.ndi.identity.service.CockpitProvinces;
import com.pluto.ndi.shared.reporting.DashboardSummary;
import com.pluto.ndi.shared.reporting.DashboardSummary.Metric;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.documents.service.*;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.web.BusinessException;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.*;
import java.sql.Timestamp;
import java.time.*;
import java.time.format.*;
import java.util.*;

@Service
@Transactional
public class IntelligenceService {
    private static final String SCREENSHOT = "AGENT_TOKEN_SCREENSHOT";
    private com.pluto.ndi.shared.filter.ListSorting sorting;
    private CockpitProvinces cockpit;

    private final GewuDeploymentService permissions;
    private final OrganizationDirectory organizations;
    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper json;
    private final DocumentDirectory documents;
    private final Clock clock;
    private final com.pluto.ndi.shared.audit.AuditWriter audit;

    @org.springframework.beans.factory.annotation.Autowired
    public IntelligenceService(
            GewuDeploymentService permissions,
            OrganizationDirectory organizations,
            NamedParameterJdbcTemplate jdbc,
            ObjectMapper json,
            DocumentDirectory documents,
            Clock clock,
            com.pluto.ndi.shared.audit.AuditWriter audit, com.pluto.ndi.shared.filter.ListSorting sorting, CockpitProvinces cockpit) {
        this(permissions, organizations, jdbc, json, documents, clock, audit);
        this.sorting = sorting;
        this.cockpit = cockpit;
    }

    public IntelligenceService(
            GewuDeploymentService permissions,
            OrganizationDirectory organizations,
            NamedParameterJdbcTemplate jdbc,
            ObjectMapper json,
            DocumentDirectory documents,
            Clock clock,
            com.pluto.ndi.shared.audit.AuditWriter audit) {
        this.permissions = permissions;
        this.organizations = organizations;
        this.jdbc = jdbc;
        this.json = json;
        this.documents = documents;
        this.clock = clock;
        this.audit = audit;
    }

    public record Input(UUID provinceId, Map<String, String> fields) {}

    public record Entry(
            UUID id,
            UUID provinceId,
            UUID cityId,
            long version,
            Instant updatedAt,
            Map<String, String> fields, boolean promotionAllowed) {
        public Entry(UUID id, UUID provinceId, UUID cityId, long version, Instant updatedAt, Map<String, String> fields) {
            this(id, provinceId, cityId, version, updatedAt, fields, false);
        }
    }

    public record Listing(
            List<Entry> items, long totalElements, int totalPages, int page, int size) {}

    public record Token(UUID id, String month, String amount, UUID screenshotId) {}

    // 台账仅录入省分，地市账号新增时由服务端记录所属地市。
    ProjectDataScope scope(UUID actor, IntelligenceKind kind, String action) {
        return permissions.scope(actor, key(kind, action));
    }

    private String key(IntelligenceKind kind, String action) {
        return "capability." + kind.module() + ":" + action;
    }

    @Transactional(readOnly = true)
    public List<ProvinceOption> provinces(UUID actor, IntelligenceKind kind, String action) {
        return permissions.reference(actor, key(kind, action)).provinces();
    }

    // 无效省分由导入流程记录为行错误。
    @Transactional(readOnly = true, noRollbackFor = BusinessException.class)
    Input excel(Map<String, String> cells) {
        var province =
                organizations
                        .findEnabledProvinceByName(cells.getOrDefault("省分", ""))
                        .orElse(null);
        return new Input(province == null ? null : province.id(), cells);
    }

    @Transactional(
            readOnly = true,
            noRollbackFor = BusinessException.class)
    public Input validate(UUID actor, IntelligenceKind kind, Input input) {
        return validate(actor, kind, input, "import");
    }

    private Input validate(UUID actor, IntelligenceKind kind, Input input, String action) {
        var allowed = provinces(actor, kind, action);
        if (input == null || input.fields() == null) throw invalid("请填写记录");
        var errors = new com.pluto.ndi.shared.imports.ValidationErrors();
        if (input.provinceId() == null) errors.add("省分", "未匹配启用的行政区划");
        else if (allowed.stream().noneMatch(p -> p.id().equals(input.provinceId())))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        var details = new LinkedHashMap<String, String>();
        for (String field : kind.fields) {
            if (field.equals("省分")) continue;
            try {
            var value = Objects.toString(input.fields().get(field), "").strip();
            if (value.isEmpty()) {
                if (kind.required.contains(field)) throw invalid(field + "不能为空");
                continue;
            }
            if (value.length() > 4000) throw invalid(field + "超过字数限制");
            if (field.equals("环节")) value = value.replaceFirst("^[1-4]-", "");
            if (IntelligenceKind.OPTIONS.containsKey(field)
                    && !IntelligenceKind.OPTIONS.get(field).contains(value))
                throw invalid(field + "选项无效");
            if (IntelligenceKind.MONTHS.contains(field)) value = month(value, field);
            if (field.equals("版本更新日期")) {
                try {
                    var day = "import".equals(action) ? ImportCellValues.completeDay(value)
                            : LocalDate.parse(value.replace('/', '-').replace('.', '-'),
                                    DateTimeFormatter.ofPattern("uuuu-M-d").withResolverStyle(ResolverStyle.STRICT));
                    value = day.toString();
                    if (!value.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}") || value.startsWith("0000"))
                        throw invalid(field + "无效");
                } catch (DateTimeException e) {
                    throw invalid(field + "须为有效日期");
                }
            }
            if (field.equals("开发进度")) {
                var number = decimal(value.replaceFirst("%$", "").strip(), field);
                if (number.compareTo(BigDecimal.valueOf(100)) > 0)
                    throw invalid("开发进度须在 0–100% 范围内");
                value = number.toPlainString();
            }
            details.put(field, value);
            } catch (BusinessException | IllegalArgumentException failure) { errors.add(field, failure.getMessage()); }
        }
        errors.throwIfAny(GewuDeploymentService::invalid);
        return new Input(input.provinceId(), details);
    }

    private static String month(String value, String field) {
        try {
            if (!value.matches("[0-9]{4}-[0-9]{2}") || value.startsWith("0000"))
                throw invalid(field + "须填写年份和月份（YYYY-MM）");
            return YearMonth.parse(value).toString();
        } catch (DateTimeException e) {
            throw invalid(field + "须为有效月份（YYYY-MM）");
        }
    }

    static BigDecimal decimal(String value, String field) {
        if (value == null || !value.matches("[0-9]{1,16}(\\.[0-9]{1,4})?"))
            throw invalid(field + "须为非负数，最多四位小数");
        return new BigDecimal(value).stripTrailingZeros();
    }

    private static final String SELECT =
            """
SELECT BIN_TO_UUID(e.id) id,BIN_TO_UUID(e.province_id) province,BIN_TO_UUID(e.city_id) city,
       e.version_no,e.updated_at,e.version_updated_date,e.details,p.province_name
  FROM intelligence_capability e JOIN organization_province p ON p.id=e.province_id
""";

    @Transactional(readOnly = true)
    public Object dashboard(UUID actor, IntelligenceKind kind, List<String> years) {
        var window = CockpitYear.resolve(clock, years);
        var scope = cockpit.filter(permissions.scope(actor, "cockpit.wangwu:view"));
        var args = new MapSqlParameterSource();
        var where = restriction(scope, kind, args);
        if (scope.selectedProvince() != null) {
            where += " AND e.province_id=UUID_TO_BIN(:selected)";
            args.addValue("selected", scope.selectedProvince().toString());
        }
        var filter = switch (kind) {
            case WANGWU -> null;
            case AGENTS_LIVE -> new AgentYear(window, AgentYear.Basis.LIVE);
            case AGENTS_DEVELOPMENT -> new AgentYear(window, AgentYear.Basis.DEVELOPMENT);
        };
        var summary = DashboardSummary.quantities(jdbc.query("""
                SELECT p.province_name, COUNT(*) AS records
                FROM intelligence_capability e JOIN organization_province p ON p.id=e.province_id
                """ + where + AgentYearMapper.condition(filter, args) + " GROUP BY p.province_name ORDER BY records DESC, p.province_name",
                args, (rs, row) -> new Metric(rs.getString("province_name"), rs.getLong("records"), (String) null)));
        if (filter == null) return summary;
        args.addValue("datePath", kind == IntelligenceKind.AGENTS_LIVE ? "$.\"上线月份\"" : "$.\"智能体开发开始时间\"");
        var options = jdbc.queryForList("""
                SELECT DISTINCT LEFT(JSON_UNQUOTE(JSON_EXTRACT(e.details,:datePath)),4)
                FROM intelligence_capability e
                """ + where + " AND JSON_UNQUOTE(JSON_EXTRACT(e.details,:datePath)) REGEXP :monthPattern",
                args, Integer.class);
        return AnnualDashboard.of(summary, window, options);
    }

    private String restriction(ProjectDataScope scope, IntelligenceKind kind, MapSqlParameterSource args) {
        args.addValue("kind", kind.name());
        return " WHERE e.kind=:kind AND e.active_key=1"
                + switch (scope.level()) {
                    case NATIONAL -> "";
                    case CITY -> {
                        args.addValue("scopeCity", scope.organizationId().toString());
                        yield " AND e.city_id=UUID_TO_BIN(:scopeCity)";
                    }
                    case PROVINCE -> {
                        args.addValue(
                                "scopeProvinces",
                                scope.provinceIds().stream().map(UUID::toString).toList());
                        if (scope.additionalCity() == null) yield " AND BIN_TO_UUID(e.province_id) IN (:scopeProvinces)";
                        args.addValue("scopeCityProvince", scope.additionalCityProvince().toString());
                        args.addValue("scopeCity", scope.additionalCity().toString());
                        yield " AND (BIN_TO_UUID(e.province_id) IN (:scopeProvinces) OR"
                                + " (e.province_id=UUID_TO_BIN(:scopeCityProvince) AND e.city_id=UUID_TO_BIN(:scopeCity)))";
                    }
                };
    }

    private Entry row(java.sql.ResultSet rs, IntelligenceKind kind, Map<String, Object> preserved) throws java.sql.SQLException {
        try {
            Map<String, String> fields;
            if (kind == IntelligenceKind.AGENTS_LIVE) {
                // 先剔除停用键再转换，旧值即使不是字符串也不参与读取或校验。
                var details = json.readValue(rs.getString("details"), com.fasterxml.jackson.databind.node.ObjectNode.class);
                for (var key : LiveAgentFields.RETIRED) {
                    var historical = details.remove(key);
                    if (preserved != null && historical != null) preserved.put(key, historical);
                }
                fields = json.convertValue(details, new TypeReference<>() {});
            } else {
                fields = json.readValue(rs.getString("details"), new TypeReference<>() {});
            }
            fields.put("省分", rs.getString("province_name"));
            if (rs.getDate("version_updated_date") != null)
                fields.put("版本更新日期", rs.getDate("version_updated_date").toLocalDate().toString());
            var city = rs.getString("city");
            return new Entry(
                    UUID.fromString(rs.getString("id")),
                    UUID.fromString(rs.getString("province")),
                    city == null ? null : UUID.fromString(city),
                    rs.getLong("version_no"),
                    rs.getTimestamp("updated_at").toInstant(),
                    fields);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Both operations use their own live permission scope; deletion authority is not required. */
    public Entry promoteLive(UUID actor, UUID id, long version, Input input) {
        scope(actor, IntelligenceKind.AGENTS_LIVE, "create");
        var source = detail(actor, IntelligenceKind.AGENTS_DEVELOPMENT, id, true, "edit");
        if (source.version() != version) throw failure(HttpStatus.CONFLICT, "记录已变更，请刷新后重试");
        if (!"已完成".equals(source.fields().get("状态")))
            throw failure(HttpStatus.CONFLICT, "仅已完成状态的开发中智能体可转为已上线");
        if (version < 0 || input == null || input.fields() == null) throw invalid("请求格式无效");
        if (input.fields().keySet().stream().anyMatch(field -> field.equals("省分")
                || !LiveAgentFields.retired(field) && !IntelligenceKind.AGENTS_LIVE.fields.contains(field)))
            throw invalid("仅可提交已上线字段");
        // Reuse validation, create-scope city derivation and the database unique-key guard.
        var target = save(actor, IntelligenceKind.AGENTS_LIVE, null, null, input, "create");
        int changed = jdbc.update("""
                UPDATE intelligence_capability SET deleted_at=:at, updated_at=:at, version_no=version_no+1
                WHERE id=UUID_TO_BIN(:id) AND kind='AGENTS_DEVELOPMENT' AND active_key=1 AND version_no=:version
                """, new MapSqlParameterSource("id", id.toString()).addValue("version", version)
                        .addValue("at", Timestamp.from(clock.instant())));
        if (changed != 1) throw failure(HttpStatus.CONFLICT, "记录已变更，请刷新后重试");
        var snapshot = new LinkedHashMap<String, String>();
        for (var field : List.of("状态", "开发进度", "智能体开发开始时间")) snapshot.put(field, source.fields().get(field));
        audit.record(actor, "AGENTS_DEVELOPMENT", id, "INTELLIGENCE_CAPABILITY_PROMOTED_LIVE",
                Map.of("sourceId", id, "targetId", target.id(), "sourceFields", snapshot));
        return target;
    }

    private java.util.function.Predicate<Entry> promotionScope(UUID actor, IntelligenceKind kind) {
        if (kind != IntelligenceKind.AGENTS_DEVELOPMENT) return entry -> false;
        try {
            var sourceScope = scope(actor, kind, "edit");
            scope(actor, IntelligenceKind.AGENTS_LIVE, "create");
            return entry -> sourceScope.contains(entry.provinceId(), entry.cityId());
        } catch (BusinessException denied) {
            if (denied.errorCode().status() != HttpStatus.FORBIDDEN) throw denied;
            return entry -> false;
        }
    }

    private Entry promotionEntry(Entry entry, java.util.function.Predicate<Entry> allowed) {
        return new Entry(entry.id(), entry.provinceId(), entry.cityId(), entry.version(), entry.updatedAt(), entry.fields(), allowed.test(entry));
    }

    public void delete(UUID actor, IntelligenceKind kind, UUID id, long version) {
        var entry = detail(actor, kind, id, true, "delete");
        if (entry.version() != version) throw failure(HttpStatus.CONFLICT, "记录已变更，请刷新后重试");
        jdbc.update(
                "UPDATE intelligence_capability SET deleted_at=:at,updated_at=:at,version_no=version_no+1"
                        + " WHERE id=UUID_TO_BIN(:id)",
                Map.of("at", Timestamp.from(clock.instant()), "id", id.toString()));
        audit.record(actor, kind.name(), id, "INTELLIGENCE_CAPABILITY_DELETED", Map.of("version", version));
    }

    @Transactional(readOnly = true)
    public Listing list(
            UUID actor,
            IntelligenceKind kind,
            List<UUID> provinces,
            String reviewer,
            String place,
            List<String> progress,
            int page,
            int size) {
        return list(actor, kind, provinces, reviewer, place, progress, page, size, null, null);
    }

    public Listing list(
            UUID actor,
            IntelligenceKind kind,
            List<UUID> provinces,
            String reviewer,
            String place,
            List<String> progress,
            int page,
            int size, String sortField, String sortDirection) {
        return list(actor, kind, provinces, reviewer, place, progress, page, size, sortField, sortDirection, "view", null);
    }

    @Transactional(readOnly = true)
    public Listing list(UUID actor, IntelligenceKind kind, List<UUID> provinces, String reviewer,
            String place, List<String> progress, int page, int size, String sortField, String sortDirection,
            List<String> years, List<String> bases) {
        return list(actor, kind, provinces, reviewer, place, progress, page, size, sortField, sortDirection,
                "view", AgentYear.parse(clock, kind, years, bases));
    }

    @Transactional(readOnly = true)
    public Listing exportRows(UUID actor, IntelligenceKind kind, List<UUID> provinces, String reviewer,
            String place, List<String> progress, int page, int size, String sortField, String sortDirection,
            List<String> years, List<String> bases) {
        return list(actor, kind, provinces, reviewer, place, progress, page, size, sortField, sortDirection,
                "export", AgentYear.parse(clock, kind, years, bases));
    }

    private Listing list(UUID actor, IntelligenceKind kind, List<UUID> provinces, String reviewer,
            String place, List<String> progress, int page, int size, String sortField, String sortDirection,
            String action, AgentYear filter) {
        if (page < 0
                || page > 100000
                || size < 1
                || size > 100
                || reviewer.length() > 300
                || place.length() > 4000
               ) throw invalid("筛选或分页参数无效");
        var args = new MapSqlParameterSource();
        var where = restriction(scope(actor, kind, action), kind, args) + AgentYearMapper.condition(filter, args);
        if (!provinces.isEmpty()) {
            where += " AND BIN_TO_UUID(e.province_id) IN (:provinces)";
            args.addValue("provinces", provinces.stream().map(UUID::toString).toList());
        }
        if (!reviewer.isBlank()) {
            where +=
                    " AND JSON_UNQUOTE(JSON_EXTRACT(e.details,'$.\"接口人\"')) LIKE :reviewer ESCAPE"
                        + " '!'";
            args.addValue(
                    "reviewer",
                    "%"
                            + reviewer.strip()
                                    .replace("!", "!!")
                                    .replace("%", "!%")
                                    .replace("_", "!_")
                            + "%");
        }
        if (kind == IntelligenceKind.WANGWU && !place.isBlank()) {
            where += " AND JSON_UNQUOTE(JSON_EXTRACT(e.details,'$.\"部署地点\"'))=:place";
            args.addValue("place", place.strip());
        }
        var progressValues = ListFilters.choices(progress, kind == IntelligenceKind.WANGWU
                ? IntelligenceKind.OPTIONS.get("部署进度") : List.of());
        if (!progressValues.isEmpty()) {
            where += " AND JSON_UNQUOTE(JSON_EXTRACT(e.details,'$.\"部署进度\"')) IN (:progress)";
            args.addValue("progress", progressValues);
        }
        long count =
                jdbc.queryForObject(
                        "SELECT COUNT(*) FROM intelligence_capability e" + where, args, Long.class);
        var items =
                jdbc.query(
                        SELECT
                                + where
                                + " ORDER BY " + sorting.sql(switch (kind) { case WANGWU -> "WANGWU"; case AGENTS_LIVE -> "AGENTS_LIVE"; case AGENTS_DEVELOPMENT -> "AGENTS_DEVELOPMENT"; }, sortField, sortDirection, "e.updated_at DESC,e.id", "e.id") + " LIMIT :size OFFSET :offset",
                        args.addValue("size", size).addValue("offset", (long) page * size),
                        (rs, index) -> row(rs, kind, null));
        var promotion = promotionScope(actor, kind);
        items = items.stream().map(entry -> promotionEntry(entry, promotion)).toList();
        return new Listing(items, count, (int) ((count + size - 1) / size), page, size);
    }

    public Entry detail(UUID actor, IntelligenceKind kind, UUID id, boolean lock) {
        return detail(actor, kind, id, lock, "view");
    }

    private Entry detail(UUID actor, IntelligenceKind kind, UUID id, boolean lock, String action) {
        return detail(actor, kind, id, lock, action, null);
    }

    private Entry detail(UUID actor, IntelligenceKind kind, UUID id, boolean lock, String action,
            Map<String, Object> preserved) {
        var scope = scope(actor, kind, action);
        var args = new MapSqlParameterSource("id", id.toString());
        var entry = jdbc
                .query(
                        SELECT
                                + restriction(new ProjectDataScope(ProjectDataScope.Level.NATIONAL, null), kind, args)
                                + " AND e.id=UUID_TO_BIN(:id)"
                                + (lock ? " FOR UPDATE" : ""),
                        args,
                        (rs, index) -> row(rs, kind, preserved))
                .stream()
                .findFirst()
                .orElseThrow(() -> failure(HttpStatus.NOT_FOUND, "记录不存在或超出维护范围"));
        if (!scope.contains(entry.provinceId(), entry.cityId()))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        return promotionEntry(entry, promotionScope(actor, kind));
    }

    public Entry save(UUID actor, IntelligenceKind kind, UUID id, Long version, Input input) {
        var entry = save(actor, kind, id, version, input, id == null ? "create" : "edit");
        audit.record(actor, kind.name(), entry.id(), id == null ? "CREATED" : "UPDATED", Map.of("provinceId", entry.provinceId()));
        return entry;
    }

    UUID saveImported(UUID actor, IntelligenceKind kind, Input input) {
        return save(actor, kind, null, null, input, "import").id();
    }

    private Entry save(UUID actor, IntelligenceKind kind, UUID id, Long version, Input input, String action) {
        // 编辑只原样保留锁定记录中的停用值，客户端不能覆盖。
        var preserved = new LinkedHashMap<String, Object>();
        var old = id == null ? null : detail(actor, kind, id, true, action, preserved);
        if (old != null && !Objects.equals(old.version(), version))
            throw failure(HttpStatus.CONFLICT, "记录已更新，请重新加载");
        var value = validate(actor, kind, input, action);
        var scope = scope(actor, kind, action);
        UUID city =
                scope.level() == ProjectDataScope.Level.CITY
                        ? scope.organizationId()
                        : old != null && old.provinceId().equals(value.provinceId())
                                ? old.cityId()
                                : value.provinceId().equals(scope.additionalCityProvince()) ? scope.additionalCity() : null;
        if (!scope.contains(value.provinceId(), city))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        var key = id == null ? UUID.randomUUID() : id;
        var args =
                new MapSqlParameterSource("id", key.toString())
                        .addValue("kind", kind.name())
                        .addValue("province", value.provinceId().toString())
                        .addValue("city", city == null ? null : city.toString())
                        .addValue("at", Timestamp.from(clock.instant()));
        var details = new LinkedHashMap<>(value.fields());
        var date = details.remove("版本更新日期");
        args.addValue("date", date == null ? null : java.sql.Date.valueOf(date));
        try {
            preserved.putAll(details);
            args.addValue("details", json.writeValueAsString(preserved));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        CapabilityBusinessKey.save(duplicate(kind, value, id), () -> {
            if (old == null)
                jdbc.update(
                        """
INSERT INTO intelligence_capability(id,kind,province_id,city_id,version_updated_date,details,updated_at)
VALUES(UUID_TO_BIN(:id),:kind,UUID_TO_BIN(:province),UUID_TO_BIN(:city),:date,CAST(:details AS JSON),:at)
""",
                        args);
            else
                jdbc.update(
                        """
UPDATE intelligence_capability SET province_id=UUID_TO_BIN(:province),city_id=UUID_TO_BIN(:city),
version_updated_date=:date,details=CAST(:details AS JSON),updated_at=:at,version_no=version_no+1 WHERE id=UUID_TO_BIN(:id)
""",
                        args);
        });
        return detail(actor, kind, key, false, action);
    }

    java.util.Set<Input> existingDuplicates(IntelligenceKind kind,java.util.List<Input> inputs) { return CapabilityBusinessKey.existing(jdbc,kind,inputs,input -> CapabilityBusinessKey.intelligence(kind,input)); }

    boolean duplicate(IntelligenceKind kind, Input input, UUID exceptId) {
        return CapabilityBusinessKey.exists(jdbc, kind, CapabilityBusinessKey.intelligence(kind, input), exceptId);
    }

    public List<Token> tokens(UUID actor, UUID agent) {
        detail(actor, IntelligenceKind.AGENTS_LIVE, agent, false);
        return tokens(agent, false);
    }

    private List<Token> tokens(UUID agent, boolean lock) {
        return jdbc.query(
                """
SELECT BIN_TO_UUID(id),metric_month,amount,BIN_TO_UUID(screenshot_id)
FROM intelligence_token WHERE agent_id=UUID_TO_BIN(:agent) ORDER BY metric_month DESC
""" + (lock ? " FOR UPDATE" : ""),
                Map.of("agent", agent.toString()),
                (rs, i) ->
                        new Token(
                                UUID.fromString(rs.getString(1)),
                                rs.getString(2),
                                rs.getBigDecimal(3).stripTrailingZeros().toPlainString(),
                                rs.getString(4) == null ? null : UUID.fromString(rs.getString(4))));
    }

    @Transactional(readOnly = true)
    List<Token> importTokenHistory(UUID actor, UUID agent) {
        detail(actor, IntelligenceKind.AGENTS_LIVE, agent, false, "import");
        return tokens(agent, false);
    }

    public List<Entry> matchTokenAgents(UUID actor, String province, String name, String project, String systemId) {
        var args = new MapSqlParameterSource();
        var where = restriction(scope(actor, IntelligenceKind.AGENTS_LIVE, "import"), IntelligenceKind.AGENTS_LIVE, args);
        if (!systemId.isBlank()) {
            try {
                args.addValue("agent", UUID.fromString(systemId).toString());
            } catch (IllegalArgumentException e) {
                return List.of();
            }
            where += " AND e.id=UUID_TO_BIN(:agent)";
        } else {
            if (name.isBlank()) return List.of();
            var location = organizations.findEnabledProvinceByName(province);
            if (location.isEmpty()) return List.of();
            args.addValue("province", location.get().id().toString()).addValue("name", name);
            where += " AND e.province_id=UUID_TO_BIN(:province)"
                    + " AND CAST(JSON_UNQUOTE(JSON_EXTRACT(e.details,'$.\"智能体名称\"')) AS BINARY)=CAST(:name AS BINARY)";
            if (!project.isBlank()) {
                args.addValue("project", project);
                where += " AND CAST(JSON_UNQUOTE(JSON_EXTRACT(e.details,'$.\"应用项目名称\"')) AS BINARY)"
                        + " = CAST(:project AS BINARY)";
            }
        }
        return jdbc.query(SELECT + where + " LIMIT 2", args, (rs, index) -> row(rs, IntelligenceKind.AGENTS_LIVE, null));
    }

    record ImportedToken(String month, String amount, UUID expected, String imageType, byte[] image) {}

    void importTokens(UUID actor, UUID agent, List<ImportedToken> rows) {
        detail(actor, IntelligenceKind.AGENTS_LIVE, agent, true, "import");
        var history = new HashMap<String, Token>();
        tokens(agent, true).forEach(token -> history.put(token.month(), token));
        int increments = 0;
        for (var row : rows) {
            var old = history.get(row.month());
            var amount = decimal(row.amount(), "Token 量");
            if (old != null || row.expected() != null)
                throw failure(HttpStatus.CONFLICT, "月度记录已变化，请重新预检");

            var id = old == null ? UUID.randomUUID() : old.id();
            if (old == null) {
                try {
                    jdbc.update("""
                            INSERT INTO intelligence_token(id,agent_id,metric_month,amount)
                            VALUES(UUID_TO_BIN(:id),UUID_TO_BIN(:agent),:month,:amount)
                            """, Map.of("id", id.toString(), "agent", agent.toString(), "month", row.month(), "amount", amount));
                } catch (org.springframework.dao.DuplicateKeyException conflict) {
                    throw failure(HttpStatus.CONFLICT, "月度记录已变化，请重新预检");
                }
                increments++;
            }

        }
        touch(agent, increments);
    }

    public UUID saveToken(UUID actor, UUID agent, UUID id, String month, String amount) {
        detail(actor, IntelligenceKind.AGENTS_LIVE, agent, true, "edit");
        String normalized = month(Objects.toString(month, ""), "统计月份");
        var number = decimal(amount, "Token 量");
        var key = id == null ? UUID.randomUUID() : id;
        if (id != null) requireToken(actor, agent, id);
        if (tokens(actor, agent).stream()
                .anyMatch(t -> t.month().equals(normalized) && !t.id().equals(key)))
            throw failure(HttpStatus.CONFLICT, "该智能体已经登记此月份");
        var args =
                Map.of(
                        "id",
                        key.toString(),
                        "agent",
                        agent.toString(),
                        "month",
                        normalized,
                        "amount",
                        number);
        if (id == null)
            jdbc.update(
                    "INSERT INTO intelligence_token(id,agent_id,metric_month,amount)"
                        + " VALUES(UUID_TO_BIN(:id),UUID_TO_BIN(:agent),:month,:amount)",
                    args);
        else
            jdbc.update(
                    "UPDATE intelligence_token SET metric_month=:month,amount=:amount WHERE"
                        + " id=UUID_TO_BIN(:id)",
                    args);
        touch(agent);
        audit.record(actor, "MONTHLY_USAGE", key, id == null ? "CREATED" : "UPDATED", Map.of("agentId", agent, "month", normalized));
        return key;
    }

    private Token requireToken(UUID actor, UUID agent, UUID token) {
        return tokens(actor, agent).stream()
                .filter(t -> t.id().equals(token))
                .findFirst()
                .orElseThrow(() -> failure(HttpStatus.NOT_FOUND, "月度记录不存在"));
    }

    public UploadIntent upload(UUID actor, UUID agent, UUID token, UploadCommand input) {
        detail(actor, IntelligenceKind.AGENTS_LIVE, agent, true, "edit");
        requireToken(actor, agent, token);
        if (!Set.of("image/png", "image/jpeg").contains(Objects.toString(input.mediaType(), "")))
            throw invalid("请选择 PNG 或 JPEG 截图");
        var intent = documents.beginUpload(
                SCREENSHOT,
                token,
                actor,
                new UploadCommand(
                        SCREENSHOT,
                        input.originalName(),
                        input.mediaType(),
                        input.byteSize(),
                        input.sha256Hex()));
        audit.record(actor, "MONTHLY_USAGE", token, "SCREENSHOT_UPLOAD_STARTED", Map.of("documentId", intent.documentId()));
        return intent;
    }

    public void complete(UUID actor, UUID agent, UUID token, UUID document) {
        detail(actor, IntelligenceKind.AGENTS_LIVE, agent, true, "edit");
        detail(actor, IntelligenceKind.AGENTS_LIVE, agent, false);
        var old = lockedToken(agent, token);
        documents.completeUpload(SCREENSHOT, token, actor, document);
        if (document.equals(old.screenshotId())) return;
        jdbc.update(
                "UPDATE intelligence_token SET screenshot_id=UUID_TO_BIN(:document) WHERE"
                    + " id=UUID_TO_BIN(:token)",
                Map.of("document", document.toString(), "token", token.toString()));
        if (old.screenshotId() != null) releaseScreenshot(token, old.screenshotId());
        touch(agent);
        audit.record(actor, "MONTHLY_USAGE", token, "SCREENSHOT_UPLOADED", Map.of("documentId", document, "agentId", agent));
    }

    // 与替换共用当前读，避免等待父行锁后从旧快照取得已被替换的图片。
    private Token lockedToken(UUID agent, UUID token) {
        return tokens(agent, true).stream()
                .filter(row -> row.id().equals(token))
                .findFirst()
                .orElseThrow(() -> failure(HttpStatus.NOT_FOUND, "月度记录不存在"));
    }

    public void deleteScreenshot(UUID actor, UUID agent, UUID token, UUID document) {
        detail(actor, IntelligenceKind.AGENTS_LIVE, agent, true, "edit");
        var current = lockedToken(agent, token);
        if (!document.equals(current.screenshotId()) || !documents.isUsable(SCREENSHOT, token, document, SCREENSHOT))
            throw failure(HttpStatus.CONFLICT, "截图已变化，请刷新后重试");

        int updated = jdbc.update("""
                UPDATE intelligence_token SET screenshot_id=NULL
                 WHERE agent_id=UUID_TO_BIN(:agent) AND id=UUID_TO_BIN(:token)
                   AND screenshot_id=UUID_TO_BIN(:document)
                """, Map.of("agent", agent.toString(), "token", token.toString(), "document", document.toString()));
        if (updated != 1) throw failure(HttpStatus.CONFLICT, "截图已变化，请刷新后重试");
        releaseScreenshot(token, document);
        touch(agent);
        audit.record(actor, "MONTHLY_USAGE", token, "SCREENSHOT_DELETED",
                Map.of("agentId", agent, "documentId", document));
    }

    private void releaseScreenshot(UUID token, UUID document) {
        // 新绑定由文档 scopeId 限定在当前月度记录，历史共享引用保守保留。
        var references = jdbc.queryForObject(
                "SELECT COUNT(*) FROM intelligence_token WHERE screenshot_id=UUID_TO_BIN(:document)",
                Map.of("document", document.toString()), Long.class);
        if (Long.valueOf(0).equals(references)) documents.delete(SCREENSHOT, token, document);
    }

    public DownloadIntent download(UUID actor, UUID agent, UUID token) {
        var value = requireToken(actor, agent, token);
        if (value.screenshotId() == null) throw failure(HttpStatus.NOT_FOUND, "截图不存在");
        return documents.download(SCREENSHOT, token, value.screenshotId());
    }

    private void touch(UUID agent) {
        touch(agent, 1);
    }

    private void touch(UUID agent, int increments) {
        jdbc.update(
                "UPDATE intelligence_capability SET updated_at=:at,version_no=version_no+:increments WHERE"
                    + " id=UUID_TO_BIN(:id)",
                Map.of("at", Timestamp.from(clock.instant()), "id", agent.toString(), "increments", increments));
    }
}
