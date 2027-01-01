package com.pluto.ndi.revenue.mapper;

import com.pluto.ndi.revenue.dto.RevenueSyncRef;

import com.pluto.ndi.shared.reporting.DashboardSummary;
import com.pluto.ndi.shared.reporting.SchedulingOverviewSource;
import com.pluto.ndi.shared.reporting.DashboardSummary.Metric;
import java.math.BigDecimal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.revenue.domain.Revenue;
import com.pluto.ndi.shared.filter.ListFilters;
import com.pluto.ndi.revenue.domain.Revenue.*;
import com.pluto.ndi.revenue.service.RevenueAccessService;
import com.pluto.ndi.revenue.service.RevenueAccessService.Access;
import com.pluto.ndi.revenue.util.RevenueFields;
import com.pluto.ndi.revenue.util.RevenueFields.Source;
import com.pluto.ndi.revenue.util.RevenueOrganizationNames;

import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;

import com.pluto.ndi.revenue.dto.RevenueDeletion.Match;
import java.sql.*;
import java.time.*;
import java.util.*;

/** 计收持久化边界，条目先加锁，审批及交接随后按同一顺序处理。 */
@Repository
public class RevenueMapper {
    private com.pluto.ndi.shared.filter.ListSorting sorting;

    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper json;

    @org.springframework.beans.factory.annotation.Autowired
    public RevenueMapper(NamedParameterJdbcTemplate jdbc, ObjectMapper json, com.pluto.ndi.shared.filter.ListSorting sorting) {
        this(jdbc, json);
        this.sorting = sorting;
    }

    public RevenueMapper(NamedParameterJdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    private static final String SELECT =
            """
SELECT e.*, (%s) AS can_process, (%s) AS row_readable, BIN_TO_UUID(e.id) eid, BIN_TO_UUID(e.province_id) province,
 BIN_TO_UUID(e.city_id) city, BIN_TO_UUID(e.recognized_by) recognizer,
 (SELECT BIN_TO_UUID(r.id) FROM revenue_recognition_request r WHERE r.entry_id=e.id AND r.status='PENDING') pending
 FROM revenue_entry e
""";

    public record Filter(
            List<String> months, List<String> provinces, String search, List<String> states,
            int page, int size, String organization, List<String> categories, List<String> feeMonths, String sortField, String sortDirection) {
        public Filter(List<String> months, List<String> provinces, String search, List<String> states,
                int page, int size, String organization, List<String> categories, List<String> feeMonths) {
            this(months, provinces, search, states, page, size, organization, categories, feeMonths, null, null);
        }
        public Filter {
            months = ListFilters.months(months);
            feeMonths = ListFilters.months(feeMonths);
            provinces = ListFilters.values(provinces).stream().map(value ->
                    Set.of("UNASSIGNED", "ORGANIZATION", "DS_TECH").contains(value)
                            ? value : ListFilters.id(value).toString()).distinct().toList();
            states = ListFilters.choices(states, Set.of("UNRECOGNIZED", "PENDING", "RECOGNIZED", "CHANGE_PENDING"));
            categories = ListFilters.choices(categories, Revenue.CATEGORIES);
        }
        public Filter(String month, String province, String search, String state, int page, int size,
                String organization, String category, String feeMonth) {
            this(ListFilters.one(month), ListFilters.one(province), search, ListFilters.one(state),
                    page, size, organization, ListFilters.one(category), ListFilters.one(feeMonth));
        }
        public Filter(String month, String province, String search, String state, int page, int size,
                String organization, String category) {
            this(month, province, search, state, page, size, organization, category, null);
        }
        public Filter(String month, String province, String search, String state, int page, int size, String organization) {
            this(month, province, search, state, page, size, organization, null);
        }
        public Filter(String month, String province, String search, String state, int page, int size) {
            this(month, province, search, state, page, size, null);
        }
    }

    public record Summary(
            long total,
            long unrecognized,
            long recognized,
            long pending,
            @com.fasterxml.jackson.databind.annotation.JsonSerialize(
                            using = com.pluto.ndi.revenue.util.RevenueAmountSerializer.class)
                    java.math.BigDecimal recognizedAmount) {}

    public record Listing(
            List<Entry> items,
            long totalElements,
            int totalPages,
            int page,
            int size,
            Summary summary) {}

    private static final String VALID_FEE_MONTH =
            " AND e.fee_month_key REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])$'";

    private static final String DASHBOARD_PROVINCE =
            " AND (:selected IS NULL OR e.province_id=UUID_TO_BIN(:selected))";

    public List<Integer> dashboardYears(Access access, UUID selected) {
        var base = where(access, new Filter(null, null, null, null, 0, 1));
        return jdbc.queryForList("SELECT DISTINCT LEFT(e.fee_month_key,4) FROM revenue_entry e"
                + base.sql() + VALID_FEE_MONTH + " AND e.fee_month_key >= '1000-01'" + DASHBOARD_PROVINCE,
                base.args().addValue("selected", str(selected)), Integer.class);
    }

    public DashboardSummary dashboard(Access access, DashboardSummary.MonthRange months) {
        return dashboard(access, months, null);
    }

    public DashboardSummary dashboard(Access access, DashboardSummary.MonthRange months, UUID selected) {
        var base = where(access, new Filter(null, null, null, null, 0, 1));
        var sql = new StringBuilder(base.sql()).append(VALID_FEE_MONTH).append(DASHBOARD_PROVINCE);
        base.args().addValue("selected", str(selected));
        var args = base.args().addValue("digitalTech", com.pluto.ndi.revenue.util.RevenueSourceOptions.DIGITAL_TECH);
        if (months.from() != null) {
            sql.append(" AND e.fee_month_key>=:start");
            args.addValue("start", months.from().substring(0, 7));
        }
        if (months.to() != null) {
            sql.append(" AND e.fee_month_key<=:finish");
            args.addValue("finish", months.to().substring(0, 7));
        }
        var provinces = new HashMap<String, Metric>();
        var categories = new TreeMap<String, Metric>();
        jdbc.query("""
                SELECT CASE
                    WHEN e.specific_organization THEN
                        IF(JSON_UNQUOTE(JSON_EXTRACT(e.source_fields,'$."省份名称"'))=:digitalTech,
                           :digitalTech, '具体组织')
                    ELSE COALESCE(p.province_name,'未归属') END AS province_label,
                    COALESCE(NULLIF(NULLIF(NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(
                        e.source_fields,'$."三化分类"'))),''),'--'),'null'),'未分类') AS category_label,
                    COUNT(*) AS records,
                    COALESCE(SUM(CASE WHEN e.recognition IS NOT NULL THEN e.recognized_amount END),0) AS amount
                FROM revenue_entry e LEFT JOIN organization_province p ON p.id=e.province_id
                """ + sql + " GROUP BY province_label, category_label", args, rs -> {
                    long count = rs.getLong("records");
                    var amount = rs.getBigDecimal("amount");
                    for (var axis : List.of(Map.entry(provinces, "province_label"), Map.entry(categories, "category_label"))) {
                        String label = rs.getString(axis.getValue());
                        axis.getKey().merge(label, new Metric(label, count, amount),
                                (a,b) -> new Metric(label, a.count() + b.count(),
                                        new BigDecimal(a.amount()).add(new BigDecimal(b.amount()))));
                    }
                });
        return DashboardSummary.amounts(List.copyOf(categories.values()), List.copyOf(provinces.values()));
    }

    private static final String RECOGNIZED_FEE_RANGE = VALID_FEE_MONTH + " " + """
            AND e.recognition IS NOT NULL
            AND e.fee_month_key BETWEEN :start AND :finish
            """;

    public List<AnnualRecognition> annualRecognitions(Access access, int year) {
        return annualRecognitions(access, java.time.YearMonth.of(year, 12), null);
    }

    public List<Integer> recognitionYears(Access access, UUID selected) {
        var base = where(access, new Filter(null, null, null, null, 0, 1));
        return jdbc.queryForList("SELECT DISTINCT LEFT(e.fee_month_key,4) FROM revenue_entry e"
                + base.sql() + VALID_FEE_MONTH + """
                 AND e.recognition IS NOT NULL AND e.fee_month_key >= '1000-01'
                 AND (:selected IS NULL OR e.recognized_province_id=UUID_TO_BIN(:selected))
                """, base.args().addValue("selected", str(selected)), Integer.class);
    }

    public List<AnnualRecognition> annualRecognitions(Access access, java.time.YearMonth end, UUID selected) {
        var base = where(access, new Filter(null, null, null, null, 0, 1));
        var args = base.args().addValue("start", end.getYear() + "-01").addValue("finish", end.toString())
                .addValue("selected", str(selected));
        var restriction = " AND (:selected IS NULL OR e.recognized_province_id=UUID_TO_BIN(:selected))";
        return jdbc.query("""
                SELECT CAST(RIGHT(e.fee_month_key,2) AS UNSIGNED) AS fee_month,
                    JSON_VALUE(e.source_fields,'$."三化分类"') AS category,
                    CASE WHEN JSON_TYPE(JSON_EXTRACT(e.source_fields, '$."产品名称"')) = 'NULL' THEN NULL
                         ELSE JSON_UNQUOTE(JSON_EXTRACT(e.source_fields, '$."产品名称"')) END AS product_name,
                    e.contract_number_key, e.recognized_amount,
                    JSON_VALUE(e.recognition,'$.reportedProjectName') AS reported_name,
                    JSON_VALUE(e.recognition,'$.integratedOrganization') AS integrated_org,
                    BIN_TO_UUID(v.id) AS province_id, v.province_name
                FROM revenue_entry e
                LEFT JOIN organization_province v
                  ON v.id=e.recognized_province_id
                """ + base.sql() + RECOGNIZED_FEE_RANGE + restriction, args, (rs, index) -> new AnnualRecognition(rs.getInt("fee_month"),
                rs.getString("category"), rs.getString("contract_number_key"), rs.getString("reported_name"),
                rs.getString("integrated_org"), rs.getString("province_id"), rs.getString("province_name"),
                rs.getBigDecimal("recognized_amount"), rs.getString("product_name")));
    }

    public record AnnualRecognition(int month, String category, String contract, String reportedName,
            String organization, String provinceId, String provinceName, BigDecimal yuan, String productName) {
        public BigDecimal amount() { return yuan.movePointLeft(4); }
    }

    public SchedulingOverviewSource schedulingOverview(Access access, DashboardSummary.MonthRange months) {
        return schedulingOverview(access, months, null);
    }

    public SchedulingOverviewSource schedulingOverview(Access access, DashboardSummary.MonthRange months, UUID selected) {
        var base = where(access, new Filter(null, null, null, null, 0, 1));
        var condition = base.sql() + RECOGNIZED_FEE_RANGE;
        var args = base.args().addValue("start", months.from().substring(0, 7))
                .addValue("finish", months.to().substring(0, 7))
                .addValue("digitalTech", com.pluto.ndi.revenue.util.RevenueSourceOptions.DIGITAL_TECH);
        if (selected != null) {
            args.addValue("selected", selected.toString());
            condition += " AND IF(e.specific_organization,m.province_id,e.province_id)=UUID_TO_BIN(:selected)";
        }
        var groups = jdbc.query("""
                SELECT STR_TO_DATE(CONCAT(e.fee_month_key,'-01'),'%Y-%m-%d') AS month,
                    BIN_TO_UUID(v.id) AS bucket_id,
                    COALESCE(v.province_name, CASE WHEN e.specific_organization THEN
                        IF(JSON_UNQUOTE(JSON_EXTRACT(e.source_fields,'$."省份名称"'))=:digitalTech,
                           :digitalTech,'具体组织') ELSE '未归属' END) AS bucket_name,
                    COALESCE(NULLIF(NULLIF(NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(
                        e.source_fields,'$."三化分类"'))),''),'--'),'null'),'未分类') AS category_label,
                    COALESCE(SUM(e.recognized_amount),0) AS amount
                FROM revenue_entry e
                LEFT JOIN revenue_organization_province m
                    ON e.specific_organization AND m.organization_key=e.source_organization_key
                LEFT JOIN organization_province v
                    ON v.id=IF(e.specific_organization,m.province_id,e.province_id)
                """ + condition + " GROUP BY month,bucket_id,bucket_name,category_label", args, (rs, row) ->
                new SchedulingOverviewSource.Group(rs.getDate("month").toLocalDate(), rs.getString("bucket_id"),
                        rs.getString("bucket_name"), Map.of(rs.getString("category_label"),
                                rs.getBigDecimal("amount").movePointLeft(4))));
        long count = jdbc.queryForObject("""
                SELECT COUNT(DISTINCT CAST(NULLIF(NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(
                    e.recognition,'$.reportedProjectName'))),'null'),'') AS BINARY))
                FROM revenue_entry e
                LEFT JOIN revenue_organization_province m
                    ON e.specific_organization AND m.organization_key=e.source_organization_key
                """ + condition, args, Long.class);
        return new SchedulingOverviewSource(count, groups);
    }

    private static final String ASSIGNED_PROVINCE = """
            EXISTS(SELECT 1 FROM revenue_organization_province m
                   WHERE m.organization_key=e.source_organization_key AND m.province_id=UUID_TO_BIN(%s))
            """;

    private static String provinceReadScope(String parameter) {
        return "(e.specific_organization=FALSE AND e.province_id=UUID_TO_BIN(" + parameter + "))"
                + " OR " + ASSIGNED_PROVINCE.formatted(parameter)
                + " OR e.recognized_province_id=UUID_TO_BIN(" + parameter + ")";
    }

    // 办理范围只取接口人责任省份和来源归属，独立的全国读取角色不能扩大该范围。
    private static String reviewerScope(Access access, MapSqlParameterSource args) {
        return reviewerScope(access, args, "");
    }

    private static String reviewerScope(Access access, MapSqlParameterSource args, String prefix) {
        if (!access.reviewer()) return "FALSE";
        var provinces = access.user().reviewerProvinceIds();
        args.addValue(prefix + "reviewerDigitalTech", com.pluto.ndi.revenue.util.RevenueSourceOptions.DIGITAL_TECH);
        if (!provinces.isEmpty()) args.addValue(prefix + "reviewerProvinces", provinces.stream().map(UUID::toString).toList());
        String standard = provinces.isEmpty() ? "" : " OR BIN_TO_UUID(e.province_id) IN (:" + prefix + "reviewerProvinces)";
        String assigned = provinces.isEmpty() ? "" : " AND BIN_TO_UUID(m.province_id) NOT IN (:" + prefix + "reviewerProvinces)";
        return """
                ((e.specific_organization=FALSE AND (e.province_id IS NULL%s))
                 OR (e.specific_organization=TRUE AND
                     (JSON_VALUE(e.source_fields,'$."省份名称"')=:%sreviewerDigitalTech
                      OR NOT EXISTS (SELECT 1 FROM revenue_organization_province m
                          WHERE m.organization_key=e.source_organization_key%s))))
                """.formatted(standard, prefix, assigned);
    }

    public Set<UUID> readableIds(Access access, Set<UUID> ids) {
        if (ids.isEmpty()) return Set.of();
        var args = new MapSqlParameterSource("ids", ids.stream().map(UUID::toString).toList());
        return new HashSet<>(jdbc.query("""
                SELECT BIN_TO_UUID(e.id) FROM revenue_entry e
                WHERE e.active_key=1 AND BIN_TO_UUID(e.id) IN (:ids) AND (%s)
                """.formatted(readScope(access, args)), args, (rs, n) -> UUID.fromString(rs.getString(1))));
    }

    public static String readScope(Access access, MapSqlParameterSource args) {
        return readScope(access, args, "");
    }

    static String readScope(Access access, MapSqlParameterSource args, String prefix) {
        if (access.national()) return "TRUE";
        var clauses = new ArrayList<String>();
        if (access.reviewer()) {
            clauses.add(reviewerScope(access, args, prefix));
        }
        if (access.provinceScoped()) {
            String provinceParam = ":" + prefix + "scopeProvince";
            args.addValue(prefix + "scopeProvince", str(access.user().provinceId()));
            clauses.add("(" + provinceReadScope(provinceParam) + ")");
        } else if (access.cityScoped()) {
            String provinceParam = ":" + prefix + "scopeProvince";
            String cityParam = ":" + prefix + "scopeCity";
            args.addValue(prefix + "scopeProvince", str(access.user().provinceId()));
            args.addValue(prefix + "scopeCity", str(access.user().cityId()));
            clauses.add("(e.specific_organization=FALSE AND e.province_id=UUID_TO_BIN(" + provinceParam
                    + ") AND e.city_id=UUID_TO_BIN(" + cityParam + "))");
        }
        if (clauses.isEmpty()) return "FALSE";
        return clauses.size() == 1 ? clauses.getFirst() : "(" + String.join(" OR ", clauses) + ")";
    }

    private static String recognitionScope(Access rights, MapSqlParameterSource args) {
        if (rights == null) return "FALSE";
        return rights.national() ? "TRUE" : reviewerScope(rights, args, "recognition_");
    }

    private record Where(String sql, MapSqlParameterSource args) {}

    private Where where(Access a, Filter f) {
        var sql = new StringBuilder(" WHERE e.active_key=1");
        var args = new MapSqlParameterSource();
        sql.append(" AND ").append(readScope(a, args));
        if (!f.months().isEmpty()) {
            sql.append(" AND e.fee_month_key IN (:months)");
            args.addValue("months", f.months());
        }
        if (!f.feeMonths().isEmpty()) {
            sql.append(" AND e.fee_month_key IN (:feeMonths)");
            args.addValue("feeMonths", f.feeMonths());
        }
        if (!f.provinces().isEmpty()) {
            var alternatives = new ArrayList<String>();
            var geographic = f.provinces().stream().filter(value -> !Set.of("ORGANIZATION", "DS_TECH", "UNASSIGNED").contains(value)).toList();
            if (!geographic.isEmpty()) {
                alternatives.add("""
                        ((e.specific_organization=FALSE AND BIN_TO_UUID(e.province_id) IN (:provinces))
                            OR EXISTS (SELECT 1 FROM revenue_organization_province m
                                 WHERE m.organization_key=e.source_organization_key AND BIN_TO_UUID(m.province_id) IN (:provinces)))
                        """);
                args.addValue("provinces", geographic);
            }
            if (f.provinces().contains("UNASSIGNED")) alternatives.add("(e.province_id IS NULL AND e.specific_organization=FALSE)");
            String source = "COALESCE(JSON_VALUE(e.source_fields,'$.\"省份名称\"'),'')";
            if (f.provinces().contains("ORGANIZATION")) alternatives.add("(e.specific_organization=TRUE AND " + source + "<>:filterDigitalTech)");
            if (f.provinces().contains("DS_TECH")) alternatives.add("(e.specific_organization=TRUE AND " + source + "=:filterDigitalTech)");
            args.addValue("filterDigitalTech", com.pluto.ndi.revenue.util.RevenueSourceOptions.DIGITAL_TECH);
            sql.append(" AND (").append(String.join(" OR ", alternatives)).append(")");
        }
        if (f.search() != null && !f.search().isBlank()) {
            sql.append(
                    " AND (e.contract_no LIKE :q OR e.clause_no LIKE :q OR"
                        + " JSON_UNQUOTE(JSON_EXTRACT(e.source_fields,'$.\"项目名称\"')) LIKE :q OR"
                        + " JSON_UNQUOTE(JSON_EXTRACT(e.source_fields,'$.\"客户名称\"')) LIKE :q OR"
                        + " JSON_UNQUOTE(JSON_EXTRACT(e.source_fields,'$.\"自然客户名称\"')) LIKE :q OR"
                        + " JSON_UNQUOTE(JSON_EXTRACT(e.source_fields,'$.\"业务号码/项目编号\"')) LIKE"
                        + " :q)");
            args.addValue(
                    "q",
                    "%"
                            + f.search().replace("!", "!!").replace("%", "!%").replace("_", "!_")
                            + "%");
            // LIKE 的转义字符单独声明，避免用户输入成为通配符。
            var text = sql.toString().replace("LIKE :q", "LIKE :q ESCAPE '!'");
            sql = new StringBuilder(text);
        }
        if (f.organization() != null && !f.organization().isBlank()) {
            sql.append(" AND JSON_UNQUOTE(JSON_EXTRACT(e.source_fields,'$.\"地市/组织名称\"')) LIKE :organization ESCAPE '!'");
            args.addValue("organization", "%" + f.organization().strip().replace("!", "!!")
                    .replace("%", "!%").replace("_", "!_") + "%");
        }
        if (!f.categories().isEmpty()) {
            sql.append(" AND JSON_VALUE(e.source_fields,'$.\"三化分类\"') IN (:categories)");
            args.addValue("categories", f.categories());
        }
        if (!f.states().isEmpty()) {
            String pending = "EXISTS(SELECT 1 FROM revenue_recognition_request r WHERE r.entry_id=e.id AND r.status='PENDING')";
            sql.append(" AND (CASE WHEN e.recognition IS NULL THEN CASE WHEN ").append(pending)
                    .append(" THEN 'PENDING' ELSE 'UNRECOGNIZED' END WHEN ").append(pending)
                    .append(" THEN 'CHANGE_PENDING' ELSE 'RECOGNIZED' END) IN (:states)");
            args.addValue("states", f.states());
        }
        return new Where(sql.toString(), args);
    }

    // V97 projects the cleaned candidate into the indexed reference.
    public RevenueSyncRef syncRef(UUID id) {
        return jdbc.queryForObject("""
                SELECT sync_ref_type, sync_ref_no FROM revenue_entry WHERE id=UUID_TO_BIN(:id)
                """, Map.of("id", id.toString()), (rs, n) -> new RevenueSyncRef(rs.getString(1), rs.getString(2)));
    }

    public List<Match> deletionMatches(Access access, Filter filter, boolean lock) {
        var w = where(access, filter);
        return jdbc.query("""
                SELECT BIN_TO_UUID(e.id), e.version_no, JSON_VALUE(e.source_fields,'$."三化分类"'),
                    (SELECT BIN_TO_UUID(r.id) FROM revenue_recognition_request r
                     WHERE r.entry_id=e.id AND r.status='PENDING'), e.sync_ref_type, e.sync_ref_no
                FROM revenue_entry e
                """ + w.sql() + (lock ? " ORDER BY e.id FOR UPDATE" : " ORDER BY e.id"),
                w.args(), (rs, n) -> new Match(rs.getString(1), rs.getLong(2), rs.getString(3), rs.getString(4),
                        new RevenueSyncRef(rs.getString(5), rs.getString(6))));
    }

    // Only the locked primary keys are eligible. Never re-run a broad predicate during cleanup.
    public int purgeMatches(List<Match> matches) {
        int deleted = 0;
        for (int i = 0; i < matches.size(); i += 500) {
            var ids = matches.subList(i, Math.min(i + 500, matches.size())).stream()
                    .map(row -> HexFormat.of().parseHex(row.id().replace("-", ""))).toList();
            var args = new MapSqlParameterSource("ids", ids);
            jdbc.update("DELETE FROM revenue_notification WHERE entry_id IN (:ids)", args);
            jdbc.update("DELETE FROM revenue_recognition_history WHERE entry_id IN (:ids)", args);
            jdbc.update("DELETE FROM revenue_recognition_request WHERE entry_id IN (:ids)", args);
            deleted += jdbc.update("DELETE FROM revenue_entry WHERE active_key=1 AND id IN (:ids)", args);
        }
        return deleted;
    }

    public Listing list(Access a, Access recognition, Filter f) {
        var w = where(a, f);
        long total =
                jdbc.queryForObject(
                        "SELECT COUNT(*) FROM revenue_entry e" + w.sql(), w.args(), Long.class);
        var summary =
                jdbc.queryForObject(
                        """
SELECT COUNT(*) total, COALESCE(SUM(e.recognition IS NULL),0) unrecognized,
 COALESCE(SUM(e.recognition IS NOT NULL),0) recognized,
 COALESCE(SUM(EXISTS(SELECT 1 FROM revenue_recognition_request r WHERE r.entry_id=e.id AND r.status='PENDING')),0) pending,
 COALESCE(SUM(e.recognized_amount),0) amount FROM revenue_entry e
"""
                                + w.sql(),
                        w.args(),
                        (r, n) ->
                                new Summary(
                                        r.getLong("total"),
                                        r.getLong("unrecognized"),
                                        r.getLong("recognized"),
                                        r.getLong("pending"),
                                        r.getBigDecimal("amount")));
        w.args().addValue("limit", f.size()).addValue("offset", f.page() * f.size());
        var items =
                jdbc.query(
                        SELECT.formatted(recognitionScope(recognition, w.args()), "TRUE")
                                + w.sql()
                                + " ORDER BY " + sorting.sql("REVENUE", f.sortField(), f.sortDirection(), "e.fee_month_key DESC,e.created_at DESC,e.id", "e.id") + " LIMIT"
                                + " :limit OFFSET :offset",
                        w.args(),
                        (r, n) -> entry(r));
        return new Listing(
                items,
                total,
                (int) ((total + f.size() - 1) / f.size()),
                f.page(),
                f.size(),
                summary);
    }

    public Optional<Entry> find(UUID id, Access access, boolean lock) {
        return find(id, access, null, lock);
    }

    public Optional<Entry> find(UUID id, Access access, Access recognition, boolean lock) {
        var args = new MapSqlParameterSource("id", str(id));
        var sql = SELECT.formatted(recognitionScope(recognition, args), readScope(access, args));
        return jdbc.query(sql + " WHERE e.id=UUID_TO_BIN(:id) AND e.active_key=1" + (lock ? " FOR UPDATE" : ""),
                        args, (r, n) -> entry(r)).stream().findFirst();
    }

    public Optional<Entry> findUnscoped(UUID id, boolean lock) {
        var args = new MapSqlParameterSource("id", str(id));
        var sql = SELECT.formatted("FALSE", "TRUE");
        return jdbc.query(sql + " WHERE e.id=UUID_TO_BIN(:id) AND e.active_key=1" + (lock ? " FOR UPDATE" : ""),
                        args, (r, n) -> entry(r)).stream().findFirst();
    }

    private Entry entry(ResultSet r) throws SQLException {
        if (!r.getBoolean("row_readable")) throw RevenueAccessService.forbidden();
        var province = uuid(r.getString("province"));
        var city = uuid(r.getString("city"));
        boolean org = r.getBoolean("specific_organization");
        var value = decode(r.getString("recognition"), Recognition.class);
        var pending = uuid(r.getString("pending"));
        var state =
                pending == null
                        ? (value == null ? "UNRECOGNIZED" : "RECOGNIZED")
                        : (value == null ? "PENDING" : "CHANGE_PENDING");
        var source = decodeMap(r.getString("source_fields"));
        return new Entry(
                uuid(r.getString("eid")),
                r.getLong("version_no"),
                r.getDate("account_month") == null ? null : r.getDate("account_month").toLocalDate().toString().substring(0, 7),
                r.getString("fee_month_key"),
                province,
                city,
                org,
                r.getString("contract_no"),
                r.getString("clause_no"),
                r.getBigDecimal("clause_amount"),
                r.getBigDecimal("source_amount"),
                source,
                value,
                r.getTimestamp("created_at").toInstant(),
                instant(r, "recognized_at"),
                uuid(r.getString("recognizer")),
                state,
                pending,
                pending == null && r.getBoolean("can_process")
                        && Revenue.REVIEWED_CATEGORIES.contains(Objects.toString(source.get(Revenue.CATEGORY_FIELD), "")));
    }

    public Set<Source> existingDuplicates(List<Source> sources) {
        sources = sources.stream().filter(source -> !Revenue.NETWORK.equals(source.fields().get(Revenue.CATEGORY_FIELD))).toList();
        var duplicates = new HashSet<Source>();
        // 将判重参数按块发给 MySQL，限制 JSON_TABLE 单次读取的键数量。
        for (int offset = 0; offset < sources.size(); offset += 500) {
            var block = sources.subList(offset, Math.min(offset + 500, sources.size()));
            findExistingDuplicates(block, duplicates);
        }
        return duplicates;
    }

    private void findExistingDuplicates(List<Source> sources, Set<Source> duplicates) {
        var keys = sources.stream().map(Source::businessKey).toList();
        var matched = jdbc.queryForList("""
                SELECT k.row_no
                FROM JSON_TABLE(:keys, '$[*]' COLUMNS (
                    row_no FOR ORDINALITY,
                    fee_month VARCHAR(7) PATH '$[0]',
                    contract_no VARCHAR(200) PATH '$[1]',
                    clause_no VARCHAR(200) PATH '$[2]',
                    business_no VARCHAR(2000) PATH '$[3]',
                    customer_name VARCHAR(2000) PATH '$[4]',
                    product_code VARCHAR(2000) PATH '$[5]',
                    product_name VARCHAR(2000) PATH '$[6]'
                )) k
                JOIN revenue_entry e ON e.business_unique_active_key=1
                    AND e.contract_number_key=CONVERT(k.contract_no USING utf8mb4) COLLATE utf8mb4_bin
                    AND e.clause_number_key=CONVERT(k.clause_no USING utf8mb4) COLLATE utf8mb4_bin
                    AND e.business_number_hash=UNHEX(SHA2(CONVERT(k.business_no USING utf8mb4),256))
                    AND e.natural_customer_name_hash=UNHEX(SHA2(CONVERT(k.customer_name USING utf8mb4),256))
                    AND e.product_code_hash=UNHEX(SHA2(CONVERT(k.product_code USING utf8mb4),256))
                    AND e.product_name_hash=UNHEX(SHA2(CONVERT(k.product_name USING utf8mb4),256))
                    AND e.fee_month_key=CONVERT(k.fee_month USING utf8mb4) COLLATE utf8mb4_bin
                """, Map.of("keys", encode(keys)), Integer.class);
        matched.forEach(index -> duplicates.add(sources.get(index - 1)));
    }

    public boolean canCreateInScope(Access access, Source source) {
        if (!access.reviewer()) return false;
        if (!source.organization()) return source.provinceId() == null || access.user().reviewerProvinceIds().contains(source.provinceId());
        if (!"具体组织".equals(source.fields().get("省份名称"))) return true;
        var key = RevenueOrganizationNames.key(source.fields().get("地市/组织名称"));
        var mapped = jdbc.query("SELECT BIN_TO_UUID(province_id) FROM revenue_organization_province WHERE organization_key=:key AND province_id IS NOT NULL",
                new MapSqlParameterSource().addValue("key", key, Types.BINARY), (rs,n) -> UUID.fromString(rs.getString(1)));
        return mapped.isEmpty() || access.user().reviewerProvinceIds().contains(mapped.getFirst());
    }

    /** 地市角色新增/导入/编辑来源时，若目标来源为本省且未识别出其他地市，自动兜底绑定本市 city_id。 */
    public Source applyCityFallback(Access access, Source source) {
        if (access.national() || access.provinceScoped() || !access.cityScoped()) return source;
        if (source.organization() || source.cityId() != null) return source;
        if (!access.user().provinceId().equals(source.provinceId())) return source;
        if (access.reviewer() && canCreateInScope(access, source)) return source;
        return source.withCityId(access.user().cityId());
    }

    public boolean canWriteSource(Access access, Source source) {
        if (access.national() || canCreateInScope(access, source)) return true;
        if (access.provinceScoped()) {
            var province = access.user().provinceId();
            if (!source.organization()) {
                if (province.equals(source.provinceId())) return true;
            } else if ("具体组织".equals(source.fields().get("省份名称"))) {
                var key = RevenueOrganizationNames.key(source.fields().get("地市/组织名称"));
                if (Boolean.TRUE.equals(jdbc.queryForObject("""
                        SELECT EXISTS(SELECT 1 FROM revenue_organization_province
                        WHERE organization_key=:key AND province_id=UUID_TO_BIN(:province))
                        """, new MapSqlParameterSource().addValue("key", key, Types.BINARY)
                        .addValue("province", str(province)), Boolean.class))) {
                    return true;
                }
            }
        }
        if (access.cityScoped()) {
            var province = access.user().provinceId();
            var city = access.user().cityId();
            if (!source.organization()
                    && province.equals(source.provinceId())
                    && city.equals(source.cityId())) {
                return true;
            }
        }
        return false;
    }

    public boolean canProcess(Access access, UUID id) {
        var args = new MapSqlParameterSource("id", str(id));
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT (" + reviewerScope(access, args) + ") FROM revenue_entry e WHERE e.id=UUID_TO_BIN(:id) AND e.active_key=1", args, Boolean.class));
    }

    public void markImportedRequest(UUID id) {
        jdbc.update("UPDATE revenue_recognition_request SET imported_recognition=TRUE WHERE id=UUID_TO_BIN(:id)", Map.of("id", str(id)));
    }

    public boolean importedRequest(UUID id) {
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT imported_recognition FROM revenue_recognition_request WHERE id=UUID_TO_BIN(:id)", Map.of("id", str(id)), Boolean.class));
    }

    public void insert(UUID id, UUID actor, Source c, Instant at) {
        jdbc.update(
                """
INSERT INTO revenue_entry(sync_candidate,sync_fallback,id,account_month,province_id,city_id,specific_organization,contract_no,clause_no,clause_amount,source_amount,source_fields,source_organization_key,created_by,created_at,updated_at)
VALUES(:candidate,:fallback,UUID_TO_BIN(:id),:month,UUID_TO_BIN(:province),UUID_TO_BIN(:city),:org,:contract,:clause,:amount,:sourceAmount,CAST(:source AS JSON),:orgKey,UUID_TO_BIN(:actor),:at,:at)
""",
                new MapSqlParameterSource("id", str(id))
                        .addValue("month", c.month() == null ? null : c.month() + "-01")
                        .addValue("province", str(c.provinceId()))
                        .addValue("city", c.organization() || c.provinceId() == null ? null : str(c.cityId()))
                        .addValue("org", c.organization())
                        .addValue("contract", c.contractNo())
                        .addValue("candidate",c.reference().candidate()).addValue("fallback",c.reference().fallback())
                        .addValue("clause", c.clauseNo())
                        .addValue("amount", c.clauseAmount())
                        .addValue("sourceAmount", c.sourceAmount())
                        .addValue("source", encode(c.fields()))
                        .addValue("orgKey", c.organization() && "具体组织".equals(c.fields().get("省份名称"))
                                ? RevenueOrganizationNames.key(c.fields().get("地市/组织名称")) : null,
                                Types.BINARY)
                        .addValue("actor", str(actor))
                        .addValue("at", Timestamp.from(at)));
    }

    public boolean lockPendingRecognition(UUID id) {
        return !jdbc.query("""
                SELECT BIN_TO_UUID(id) FROM revenue_recognition_request
                WHERE entry_id=UUID_TO_BIN(:id) AND status='PENDING' FOR UPDATE
                """, Map.of("id", str(id)), (row, index) -> row.getString(1)).isEmpty();
    }

    public void delete(UUID id, Instant at) {
        jdbc.update(
                "UPDATE revenue_entry SET deleted_at=:at,updated_at=:at,version_no=version_no+1"
                        + " WHERE id=UUID_TO_BIN(:id)",
                Map.of("id", str(id), "at", Timestamp.from(at)));
    }

    public void bump(UUID id, Instant at) {
        jdbc.update(
                "UPDATE revenue_entry SET version_no=version_no+1,updated_at=:at WHERE"
                        + " id=UUID_TO_BIN(:id)",
                Map.of("id", str(id), "at", Timestamp.from(at)));
    }

    public void recognize(Entry e, Recognition value, UUID actor, UUID request, Instant at) {
        jdbc.update(
                """
UPDATE revenue_entry SET recognition=CAST(:value AS JSON),recognized_amount=:amount,recognized_by=UUID_TO_BIN(:actor),recognized_at=:at WHERE id=UUID_TO_BIN(:id)
""",
                new MapSqlParameterSource("id", str(e.id()))
                        .addValue("value", encode(value))
                        .addValue("amount", value.amount())
                        .addValue("actor", str(actor))
                        .addValue("at", Timestamp.from(at)));
        jdbc.update(
                """
INSERT INTO revenue_recognition_history(id,entry_id,actor_id,request_id,before_value,after_value,occurred_at)
VALUES(UUID_TO_BIN(:id),UUID_TO_BIN(:entry),UUID_TO_BIN(:actor),UUID_TO_BIN(:request),CAST(:before AS JSON),CAST(:after AS JSON),:at)
""",
                new MapSqlParameterSource("id", str(UUID.randomUUID()))
                        .addValue("entry", str(e.id()))
                        .addValue("actor", str(actor))
                        .addValue("request", str(request))
                        .addValue(
                                "before", e.recognition() == null ? null : encode(e.recognition()))
                        .addValue("after", encode(value))
                        .addValue("at", Timestamp.from(at)));
    }

    private static final String REQUEST_SELECT =
            """
SELECT r.*,BIN_TO_UUID(r.id) rid,BIN_TO_UUID(r.entry_id) entry,
 BIN_TO_UUID(r.initiator_id) initiator,BIN_TO_UUID(r.approver_id) approver,
 i.display_name initiator_name,a.display_name approver_name
 FROM revenue_recognition_request r JOIN identity_user_account i ON i.id=r.initiator_id
 JOIN identity_user_account a ON a.id=r.approver_id
""";

    public Request request(UUID id, boolean lock) {
        return jdbc
                .query(
                        REQUEST_SELECT
                                + " WHERE r.id=UUID_TO_BIN(:id)"
                                + (lock ? " FOR UPDATE" : ""),
                        Map.of("id", str(id)),
                        (r, n) -> request(r))
                .stream()
                .findFirst()
                .orElseThrow(() -> new NoSuchElementException("计收审批不存在"));
    }

    public String requestPolicyJson(UUID id) {
        var rows = jdbc.query(
                "SELECT approver_policy_json FROM revenue_recognition_request WHERE id=UUID_TO_BIN(:id)",
                Map.of("id", str(id)),
                (r, n) -> r.getString(1));
        return rows.isEmpty() ? null : rows.getFirst();
    }

    public record PendingRow(
            Request request,
            UUID entryProvinceId,
            boolean specificOrganization,
            UUID mappedProvinceId,
            String approverPolicyJson) {
        public UUID effectiveProvinceId() {
            return specificOrganization ? mappedProvinceId : entryProvinceId;
        }
    }

    public List<PendingRow> allPendingRequests() {
        return jdbc.query(
                """
SELECT r.*,BIN_TO_UUID(r.id) rid,BIN_TO_UUID(r.entry_id) entry,
 BIN_TO_UUID(r.initiator_id) initiator,BIN_TO_UUID(r.approver_id) approver,
 i.display_name initiator_name,a.display_name approver_name,
 BIN_TO_UUID(e.province_id) entry_province,e.specific_organization,
 BIN_TO_UUID(m.province_id) mapped_province,r.approver_policy_json
 FROM revenue_recognition_request r
 JOIN revenue_entry e ON e.id=r.entry_id
 JOIN identity_user_account i ON i.id=r.initiator_id
 JOIN identity_user_account a ON a.id=r.approver_id
 LEFT JOIN revenue_organization_province m
   ON e.specific_organization AND m.organization_key=e.source_organization_key
 WHERE r.status='PENDING' AND e.active_key=1
 ORDER BY r.created_at,r.id
""",
                Map.of(),
                (r, n) -> new PendingRow(
                        request(r),
                        uuid(r.getString("entry_province")),
                        r.getBoolean("specific_organization"),
                        uuid(r.getString("mapped_province")),
                        r.getString("approver_policy_json")));
    }

    private Request request(ResultSet r) throws SQLException {
        return new Request(
                uuid(r.getString("rid")),
                uuid(r.getString("entry")),
                uuid(r.getString("initiator")),
                uuid(r.getString("approver")),
                r.getLong("base_version"),
                r.getLong("version_no"),
                r.getString("status"),
                decode(r.getString("proposed"), Recognition.class),
                r.getString("opinion"),
                r.getTimestamp("created_at").toInstant(),
                instant(r, "decided_at"),
                r.getString("initiator_name"),
                r.getString("approver_name"), r.getString("request_type"),
                r.getString("before_source")==null?Map.of():decodeMap(r.getString("before_source")),
                r.getString("proposed_source")==null?Map.of():decodeMap(r.getString("proposed_source")));
    }

    public List<Request> requests(UUID entry) {
        return jdbc.query(
                REQUEST_SELECT
                        + " WHERE r.entry_id=UUID_TO_BIN(:id) ORDER BY r.created_at DESC,r.id",
                Map.of("id", str(entry)),
                (r, n) -> request(r));
    }

    public Page<Request> requestPage(Access access, String view, int page, int size) {
        var args = new MapSqlParameterSource("actor", str(access.user().id()));
        String condition = " WHERE e.active_key=1 AND " + readScope(access, args);
        if (view.equals("mine")) condition += " AND r.initiator_id=UUID_TO_BIN(:actor)";
        else condition += " AND r.status<>'PENDING'";
        String join = " JOIN revenue_entry e ON e.id=r.entry_id";
        long total =
                jdbc.queryForObject(
                        "SELECT COUNT(*) FROM revenue_recognition_request r" + join + condition,
                        args,
                        Long.class);
        args.addValue("limit", size).addValue("offset", page * size);
        var values =
                jdbc.query(
                        REQUEST_SELECT
                                + join
                                + condition
                                + " ORDER BY r.created_at DESC,r.id LIMIT :limit OFFSET :offset",
                        args,
                        (r, n) -> request(r));
        return new Page<>(values, total, (int) ((total + size - 1) / size), page, size);
    }

    public List<Request> assigned(Access approval, Access inbox) {
        var args = new MapSqlParameterSource("actor", str(approval.user().id()));
        return jdbc.query(REQUEST_SELECT + pendingCondition(approval, inbox, args)
                + " ORDER BY r.created_at,r.id LIMIT 1000", args, (r, n) -> request(r));
    }

    private String pendingCondition(Access approval, Access inbox, MapSqlParameterSource args) {
        var approvalScope = readScope(approval, args);
        var inboxScope = readScope(inbox, args, "inbox_");
        return " JOIN revenue_entry e ON e.id=r.entry_id WHERE r.approver_id=UUID_TO_BIN(:actor)"
                + " AND r.status='PENDING' AND e.active_key=1"
                + " AND " + approvalScope + " AND " + inboxScope;
    }

    public void submit(UUID id, Entry e, UUID actor, UUID approver, Recognition value, Instant at) {
        submit(id, e, actor, approver, value, null, at);
    }

    public void submit(
            UUID id, Entry e, UUID actor, UUID approver, Recognition value, String approverPolicyJson, Instant at) {
        jdbc.update(
                """
INSERT INTO revenue_recognition_request(id,entry_id,initiator_id,approver_id,base_version,status,proposed,approver_policy_json,created_at)
VALUES(UUID_TO_BIN(:id),UUID_TO_BIN(:entry),UUID_TO_BIN(:actor),UUID_TO_BIN(:approver),:base,'PENDING',CAST(:value AS JSON),CAST(:policy AS JSON),:at)
""",
                new MapSqlParameterSource("id", str(id))
                        .addValue("entry", str(e.id()))
                        .addValue("actor", str(actor))
                        .addValue("approver", str(approver))
                        .addValue("base", e.version() + 1)
                        .addValue("value", encode(value))
                        .addValue("policy", approverPolicyJson)
                        .addValue("at", Timestamp.from(at)));
    }

    public void finish(UUID request, String state, String opinion, Instant at) {
        finish(request, state, null, opinion, at);
    }

    public void finish(UUID request, String state, UUID decider, String opinion, Instant at) {
        jdbc.update(
                "UPDATE revenue_recognition_request SET"
                    + " status=:state,opinion=:opinion,"
                    + " approver_id=COALESCE(UUID_TO_BIN(:decider),approver_id),"
                    + " version_no=version_no+1,decided_at=:at WHERE"
                    + " id=UUID_TO_BIN(:id)",
                new MapSqlParameterSource("id", str(request))
                        .addValue("state", state)
                        .addValue("decider", str(decider))
                        .addValue("opinion", opinion)
                        .addValue("at", Timestamp.from(at)));
    }

    public List<History> history(UUID entry) {
        return jdbc.query(
                """
SELECT h.*,BIN_TO_UUID(h.id) hid,BIN_TO_UUID(h.actor_id) actor,BIN_TO_UUID(h.request_id) request,a.display_name actor_name
FROM revenue_recognition_history h JOIN identity_user_account a ON a.id=h.actor_id WHERE h.entry_id=UUID_TO_BIN(:id) ORDER BY h.occurred_at DESC,h.id
""",
                Map.of("id", str(entry)),
                (r, n) ->
                        new History(
                                uuid(r.getString("hid")),
                                uuid(r.getString("actor")),
                                r.getString("actor_name"),
                                uuid(r.getString("request")),
                                decode(r.getString("before_value"), Recognition.class),
                                decode(r.getString("after_value"), Recognition.class),
                                r.getTimestamp("occurred_at").toInstant()));
    }

    public void notify(
            UUID recipient, UUID entry, UUID request, String kind, String text, Instant at) {
        jdbc.update(
                "INSERT INTO"
                    + " revenue_notification(id,entry_id,recipient_id,request_id,kind,message,created_at)"
                    + " VALUES(UUID_TO_BIN(:id),UUID_TO_BIN(:entry),UUID_TO_BIN(:recipient),UUID_TO_BIN(:request),:kind,:message,:at)",
                new MapSqlParameterSource("id", str(UUID.randomUUID()))
                        .addValue("entry", str(entry))
                        .addValue("recipient", str(recipient))
                        .addValue("request", str(request))
                        .addValue("kind", kind)
                        .addValue("message", text)
                        .addValue("at", Timestamp.from(at)));
    }

    public List<Notice> notices(Access access) {
        return notices(access, 500, null);
    }

    public List<Notice> notices(Access access, int limit, UUID notice) {
        var args = new MapSqlParameterSource("actor", str(access.user().id()));
        return jdbc.query("""
                SELECT n.*,BIN_TO_UUID(n.id) nid,BIN_TO_UUID(n.entry_id) entry,BIN_TO_UUID(n.request_id) request
                FROM revenue_notification n JOIN revenue_entry e ON e.id=n.entry_id
                WHERE n.recipient_id=UUID_TO_BIN(:actor) AND e.active_key=1
                    AND (:notice IS NULL OR n.id=UUID_TO_BIN(:notice)) AND
                """ + readScope(access, args) + " ORDER BY n.created_at DESC,n.id LIMIT :limit",
                args.addValue("notice", notice == null ? null : notice.toString()).addValue("limit", limit),
                (r, n) -> new Notice(uuid(r.getString("nid")), uuid(r.getString("entry")),
                        uuid(r.getString("request")), r.getString("kind"), r.getString("message"),
                        r.getTimestamp("created_at").toInstant(), instant(r, "read_at")));
    }

    public int read(Access access, UUID notice, Instant at) {
        var args = new MapSqlParameterSource("actor", str(access.user().id()))
                .addValue("id", str(notice)).addValue("at", Timestamp.from(at));
        return jdbc.update("""
                UPDATE revenue_notification n JOIN revenue_entry e ON e.id=n.entry_id
                SET n.read_at=:at
                WHERE n.read_at IS NULL AND n.id=UUID_TO_BIN(:id) AND n.recipient_id=UUID_TO_BIN(:actor)
                    AND e.active_key=1 AND
                """ + readScope(access, args), args);
    }

    public record Counts(long unread, long pending) {}

    public long unreadCount(Access access) {
        var parameters = new MapSqlParameterSource("actor", str(access.user().id()));
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM revenue_notification n JOIN revenue_entry e ON e.id=n.entry_id
                WHERE n.recipient_id=UUID_TO_BIN(:actor) AND n.read_at IS NULL AND e.active_key=1 AND
                """ + readScope(access, parameters), parameters, Long.class);
    }

    public long pendingCount(Access approval, Access inbox) {
        var args = new MapSqlParameterSource("actor", str(approval.user().id()));
        return jdbc.queryForObject("SELECT COUNT(*) FROM revenue_recognition_request r"
                + pendingCondition(approval, inbox, args), args, Long.class);
    }

    public String encode(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private <T> T decode(String value, Class<T> type) {
        if (value == null) return null;
        try {
            return json.readValue(value, type);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private Map<String, String> decodeMap(String value) {
        try {
            return json.readValue(
                    value,
                    json.getTypeFactory()
                            .constructMapType(LinkedHashMap.class, String.class, String.class));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static UUID uuid(String value) {
        return value == null ? null : UUID.fromString(value);
    }

    private static String str(UUID value) {
        return value == null ? null : value.toString();
    }

    private static Instant instant(ResultSet r, String column) throws SQLException {
        var value = r.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }
}
