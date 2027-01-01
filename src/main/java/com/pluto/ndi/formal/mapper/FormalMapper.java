package com.pluto.ndi.formal.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalData.*;

import com.pluto.ndi.shared.filter.ListSorting;
import java.math.*;
import java.sql.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;

@Repository
public class FormalMapper {
    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper json;
    private final ListSorting sorting;

    @Autowired
    public FormalMapper(NamedParameterJdbcTemplate jdbc, ObjectMapper json, ListSorting sorting) {
        this.jdbc = jdbc;
        this.json = json;
        this.sorting = sorting;
    }

    public FormalMapper(NamedParameterJdbcTemplate jdbc, ObjectMapper json) {
        this(jdbc, json, null);
    }

    public void assignBenchmark(UUID actor, UUID id, long version, boolean value) {
        int changed = jdbc.update("""
                UPDATE formal_project SET benchmark=:value, manual_revision=manual_revision+1, version_no=version_no+1,
                    updated_at=UTC_TIMESTAMP(6), updated_by=UUID_TO_BIN(:actor)
                WHERE id=UUID_TO_BIN(:id) AND active_key=1 AND version_no=:version
                """, Map.of("actor",str(actor),"id",str(id),"version",version,"value",value));
        if (changed != 1) throw FormalError.CONFLICT.error();
    }

    public FormalRegion.Catalog regions() {
        return FormalRegionMapper.catalog(jdbc);
    }

    public Map<String,String> industries() {
        Map<String,String> values = new LinkedHashMap<>();
        jdbc.query("SELECT industry_code,industry_name FROM project_industry_reference WHERE enabled ORDER BY industry_code",
                rs -> { values.put(rs.getString(1), rs.getString(2)); });
        return values;
    }

    private static String str(Object id) { return Objects.toString(id, null); }
    private static final String ROWS = """
        SELECT p.*, BIN_TO_UUID(p.id) pid, BIN_TO_UUID(p.province_id) provinceId,
               BIN_TO_UUID(p.source_province_id) sourceProvinceId, BIN_TO_UUID(p.source_city_id) sourceCityId,
               BIN_TO_UUID(p.city_id) cityId, BIN_TO_UUID(p.opportunity_id) opportunityId,
               v.province_name, c.city_name, i.industry_name,
               EXISTS(SELECT 1 FROM formal_approval_item a WHERE a.project_id=p.id AND a.pending_key=1) pending
        FROM formal_project p JOIN organization_province v ON v.id=p.province_id
        LEFT JOIN organization_city c ON c.id=p.city_id
        LEFT JOIN project_industry_reference i ON i.industry_code=p.industry_code
        WHERE p.active_key=1
        """;
    private static final String READ_SCOPE = """
        AND (:national OR p.province_id IN (:provinces) OR p.city_id=:city
             OR p.source_province_id IN (:provinces) OR p.source_city_id=:city)
        """;
    private static final String OWNER_SCOPE = """
        AND (:national OR p.province_id IN (:provinces) OR p.city_id=:city)
        """;
    private static final String CRITERIA = """
        AND (:province IS NULL OR p.province_id=UUID_TO_BIN(:province))
        AND (:industry IS NULL OR p.industry_code=:industry)
        AND (:benchmark IS NULL OR p.benchmark=:benchmark)
        AND (:conflict IS NULL OR p.attribution_conflict=:conflict)
        AND (:fallback IS NULL OR p.biz_no_fallback=:fallback)
        AND (:status IS NULL OR p.revenue_status=:status)
        AND (:signed IS NULL OR YEAR(p.sign_date)=:signed)
        AND (:year IS NULL OR JSON_CONTAINS(p.revenue_years, CAST(:year AS JSON)))
        AND (:keyword IS NULL OR LOCATE(:keyword,CONCAT_WS(' ',p.ref_no,p.unified_name,p.customer_name,p.source_org))>0)
        AND (NOT :hasProducts
             OR (:prodNet5g AND (COALESCE(p.net5g, 0) > 0 OR COALESCE(p.revenue_net5g, 0) > 0))
             OR (:prodGewu AND (COALESCE(p.gewu, 0) > 0 OR COALESCE(p.revenue_gewu, 0) > 0))
             OR (:prodBigData AND (COALESCE(p.big_data, 0) > 0 OR COALESCE(p.revenue_big_data, 0) > 0))
             OR (:prodWangwu AND (COALESCE(p.wangwu, 0) > 0 OR COALESCE(p.revenue_wangwu, 0) > 0)))
        """;

    private static final String FILTER = READ_SCOPE + CRITERIA;

    private MapSqlParameterSource params(Filter f, Scope scope) {
        var selectedProducts = f.resolvedProducts();
        return scopeParams(scope)
                .addValue("province", str(f.provinceId())).addValue("industry", f.industryCode())
                .addValue("conflict", f.attributionConflict())
                .addValue("fallback", f.numberStatus()==null ? null : f.numberStatus()==NumberStatus.BIZ_FALLBACK)
                .addValue("benchmark", f.benchmark()).addValue("status", f.revenueStatus())
                .addValue("signed", f.signYear()).addValue("year", str(f.revenueYear())).addValue("keyword", f.keyword())
                .addValue("hasProducts", !selectedProducts.isEmpty())
                .addValue("prodNet5g", selectedProducts.contains(ProductFilter.NET5G))
                .addValue("prodGewu", selectedProducts.contains(ProductFilter.GEWU))
                .addValue("prodBigData", selectedProducts.contains(ProductFilter.BIG_DATA))
                .addValue("prodWangwu", selectedProducts.contains(ProductFilter.WANGWU));
    }

    public List<Integer> gewuYears(Scope scope, UUID selected) {
        return jdbc.queryForList("""
                SELECT DISTINCT YEAR(p.sign_date) FROM formal_project p
                WHERE p.active_key=1 AND p.gewu>0 AND YEAR(p.sign_date)>=1000
                  AND (:selected IS NULL OR p.province_id=UUID_TO_BIN(:selected))
                """ + READ_SCOPE, scopeParams(scope).addValue("selected", selected == null ? null : selected.toString()),
                Integer.class);
    }

    public List<FormalGewuRow> gewu(java.time.YearMonth end, Scope scope, UUID selected) {
        var start = java.time.LocalDate.of(end.getYear(), 1, 1);
        return jdbc.query("""
                SELECT DISTINCT BIN_TO_UUID(p.id) pid, p.ref_no, BIN_TO_UUID(p.province_id) province_id,
                       v.province_name, p.gewu, p.revenue_gewu, p.attribution_conflict,
                       CASE WHEN :selected IS NULL OR COALESCE(ip.id,sp.id)=UUID_TO_BIN(:selected)
                            THEN COALESCE(ip.province_name, sp.province_name) END conflict_province
                FROM formal_project p
                JOIN organization_province v ON v.id=p.province_id
                LEFT JOIN revenue_entry e ON p.attribution_conflict AND e.sync_ref_type=p.ref_type
                     AND e.sync_ref_no=p.ref_no AND e.active_key=1
                     AND e.recognition IS NOT NULL AND e.recognized_amount<>0
                LEFT JOIN revenue_organization_province rop ON e.specific_organization
                     AND rop.organization_key=e.source_organization_key
                LEFT JOIN organization_province ip ON BIN_TO_UUID(ip.id)=JSON_VALUE(e.recognition,'$.integratedProvinceId')
                LEFT JOIN organization_province sp ON sp.id=IF(e.specific_organization,rop.province_id,e.province_id)
                WHERE p.active_key=1 AND p.sign_date>=:start AND p.sign_date<=:end AND p.gewu>0
                  AND (:selected IS NULL OR p.province_id=UUID_TO_BIN(:selected))
                """ + READ_SCOPE, scopeParams(scope).addValue("selected", selected == null ? null : selected.toString()).addValue("start", start).addValue("end", end.atEndOfMonth()),
                (rs, index) -> new FormalGewuRow(rs.getString("pid"), rs.getString("ref_no"),
                        rs.getString("province_id"), rs.getString("province_name"), rs.getBigDecimal("gewu"),
                        rs.getBigDecimal("revenue_gewu"), rs.getBoolean("attribution_conflict"),
                        rs.getString("conflict_province")));
    }

    private MapSqlParameterSource scopeParams(Scope scope) {
        var provinces = new ArrayList<>(scope.provinceIds().stream().map(FormalRegionMapper::binary).toList());
        if (provinces.isEmpty()) provinces.add(null);
        var city = scope.city();
        return new MapSqlParameterSource("national", scope.national())
                .addValue("provinces", provinces).addValue("city", FormalRegionMapper.binary(city));
    }

    public List<FormalDeletion.Match> deletionMatches(Filter filter, Scope scope) {
        return jdbc.query("""
                SELECT BIN_TO_UUID(p.id) pid, p.ref_no, BIN_TO_UUID(p.province_id) province,
                       BIN_TO_UUID(p.city_id) city, p.version_no, p.revenue_status,
                       EXISTS(SELECT 1 FROM formal_approval_item a WHERE a.project_id=p.id AND a.pending_key=1) pending,
                       EXISTS(SELECT 1 FROM formal_ref_alias r WHERE r.owner_id=p.id AND r.active_key=1) active_alias
                FROM formal_project p WHERE p.active_key=1
                """ + OWNER_SCOPE + CRITERIA, params(filter, scope), (rs, index) -> new FormalDeletion.Match(
                        UUID.fromString(rs.getString("pid")), rs.getString("ref_no"),
                        UUID.fromString(rs.getString("province")),
                        rs.getString("city") == null ? null : UUID.fromString(rs.getString("city")),
                        rs.getLong("version_no"), rs.getString("revenue_status"),
                        rs.getBoolean("pending"), rs.getBoolean("active_alias")));
    }

    public long count(Filter f, Scope scope) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM formal_project p WHERE p.active_key=1 " + FILTER,
                params(f, scope), Long.class);
    }

    public List<Map<String,Object>> list(Filter f, Scope scope, long offset, int size) {
        return list(f, scope, offset, size, null, null);
    }

    public List<Map<String,Object>> list(Filter f, Scope scope, long offset, int size,
            String sortField, String sortDirection) {
        String order = sorting == null ? "p.updated_at DESC,p.id"
                : sorting.sql("FORMAL_PROJECTS", sortField, sortDirection, "p.updated_at DESC,p.id", "p.id");
        return jdbc.query(ROWS + FILTER + " ORDER BY " + order + " LIMIT :size OFFSET :offset",
                params(f,scope).addValue("size",size).addValue("offset",offset), this::row);
    }

    public List<FormalMerge.ScopedOpportunity> mergeOpportunities(UUID source) {
        return mergeOpportunities(source,false);
    }

    public List<FormalMerge.ScopedOpportunity> mergeOpportunities(UUID source, boolean lock) {
        String sql = """
                SELECT BIN_TO_UUID(p.id), p.project_name, BIN_TO_UUID(p.province_id), BIN_TO_UUID(p.city_id)
                FROM project_project p
                JOIN (
                    SELECT opportunity_id FROM formal_project WHERE id=UUID_TO_BIN(:source) AND active_key=1
                    UNION
                    SELECT opportunity_id FROM formal_merge_opportunity WHERE project_id=UUID_TO_BIN(:source)
                ) links ON links.opportunity_id=p.id
                WHERE p.deleted_at IS NULL ORDER BY p.id
                """;
        return jdbc.query(lock ? sql + " FOR SHARE" : sql, Map.of("source", source.toString()),
                (rs, n) -> new FormalMerge.ScopedOpportunity(
                new FormalMerge.Opportunity(UUID.fromString(rs.getString(1)), rs.getString(2), source),
                UUID.fromString(rs.getString(3)), rs.getString(4) == null ? null : UUID.fromString(rs.getString(4))));
    }

    public Map<String,Object> detail(UUID id, boolean lock) {
        if (lock) jdbc.queryForList("SELECT id FROM formal_project WHERE id=UUID_TO_BIN(:id) FOR UPDATE",
                Map.of("id",id.toString()));
        return jdbc.query(ROWS + " AND p.id=UUID_TO_BIN(:id)", Map.of("id",id.toString()), this::row)
                .stream().findFirst().orElseThrow(FormalError.MISSING::error);
    }

    public List<Map<String,Object>> linked(UUID opportunity) {
        return jdbc.query(ROWS + """
                AND (p.opportunity_id=UUID_TO_BIN(:id) OR EXISTS (
                    SELECT 1 FROM formal_merge_opportunity l WHERE l.project_id=p.id AND l.opportunity_id=UUID_TO_BIN(:id)
                )) ORDER BY p.created_at,p.id
                """,
                Map.of("id", opportunity.toString()), this::row);
    }

    public void link(UUID id, Conversion.Source source) {
        if (jdbc.update("""
                UPDATE formal_project SET opportunity_id=UUID_TO_BIN(:source),opportunity_name=:name,
                    customer_need=:need,benchmark=:benchmark WHERE id=UUID_TO_BIN(:id) AND opportunity_id IS NULL
                """, new MapSqlParameterSource("source",str(source.id())).addValue("id",str(id))
                .addValue("name",source.name()).addValue("need",source.need()).addValue("benchmark",source.benchmark()))!=1)
            throw FormalError.CONFLICT.error();
    }

    public Optional<UUID> existing(String type, String number) {
        return jdbc.queryForList("""
                SELECT BIN_TO_UUID(id) FROM formal_project
                WHERE active_key=1 AND ref_type=:type AND ref_no=:number
                """, Map.of("type", "CONTRACT", "number", number.strip()), String.class)
                .stream().map(UUID::fromString).findFirst();
    }

    private Map<String,Object> row(ResultSet r, int index) throws SQLException {
        var out = new FormalRegion.Row(new FormalRegion(
                FormalRegionMapper.uuid(r.getString("sourceProvinceId")),
                FormalRegionMapper.uuid(r.getString("sourceCityId"))));
        out.put("id",UUID.fromString(r.getString("pid")));
        out.put("version",r.getLong("version_no"));
        out.put("provinceId",UUID.fromString(r.getString("provinceId")));
        out.put("cityId",r.getString("cityId")==null ? null : UUID.fromString(r.getString("cityId")));
        out.put("province",r.getString("province_name"));
        out.put("city",r.getString("city_name"));
        out.put("industry",r.getString("industry_name"));
        out.put("owner",r.getString("owner_name"));
        out.put("opportunityId",r.getString("opportunityId"));
        for (String name : List.of("ref_type","ref_no","source_org","source_province","unified_name",
                "contract_name","report_name","revenue_name","opportunity_name","customer_name","customer_need",
                "industry_code","scenario","sign_entity","revenue_status")) {
            int pos = name.indexOf('_');
            String key = pos < 0 ? name : name.substring(0,pos) + Character.toUpperCase(name.charAt(pos+1)) + name.substring(pos+2);
            out.put(key,r.getString(name));
        }
        out.put("contractNo",r.getString("ref_no"));
        out.put("bizNoFallback",r.getBoolean("biz_no_fallback"));
        out.put("signDate",r.getDate("sign_date")==null ? null : r.getDate("sign_date").toLocalDate());
        out.put("contractAmount",r.getBigDecimal("contract_amount"));
        var signed = products(r,"");
        var total = signed.total();
        var revenue = r.getBigDecimal("revenue_total");
        out.put("products", total == null ? null : signed);
        out.put("pendingRevenue", total == null ? null : total.subtract(revenue));
        try {
            String years = r.getString("revenue_years");
            out.put("revenueYears", years == null ? List.of() : List.of(json.readValue(years, Integer[].class)));
        } catch (JsonProcessingException ex) {
            throw new SQLException("Invalid formal project revenue years", ex);
        }
        out.put("revenueProducts",products(r,"revenue_"));
        out.put("revenueTotal",revenue);
        out.put("completionRate",r.getBigDecimal("completion_rate"));
        out.put("benchmark",r.getBoolean("benchmark"));
        out.put("autoCreated",r.getBoolean("auto_created"));
        out.put("manuallyEdited",r.getBoolean("manually_edited"));
        out.put("attributionConflict",r.getBoolean("attribution_conflict"));
        out.put("revenueEntryCount",r.getInt("revenue_entry_count"));
        out.put("pendingApproval",r.getBoolean("pending"));
        out.put("nameLocked",r.getBoolean("name_locked"));
        var updatedAt = r.getTimestamp("updated_at");
        out.put("updatedAt", updatedAt == null ? null : updatedAt.toInstant());
        return out;
    }

    private Products products(ResultSet r, String prefix) throws SQLException {
        return new Products(r.getBigDecimal(prefix+"net5g"),r.getBigDecimal(prefix+"gewu"),
                r.getBigDecimal(prefix+"big_data"),r.getBigDecimal(prefix+"wangwu"));
    }

    public Kpi kpi(int year) {
        return jdbc.queryForObject("""
            SELECT COUNT(*) n, COALESCE(SUM(contract_amount),0) amount, COALESCE(SUM(net5g),0) net5g,
                COALESCE(SUM(gewu),0) gewu,
                COALESCE(SUM(big_data),0) big_data,
                COALESCE(SUM(wangwu),0) wangwu,COALESCE(SUM(revenue_total),0) revenue
            FROM formal_project WHERE active_key=1 AND contract_amount IS NOT NULL AND YEAR(sign_date)=:year
            """,Map.of("year",year),(r,i)->{
                var products = products(r,"");
                var revenue = r.getBigDecimal("revenue");
                var sum = products.total();
                return new Kpi(year,r.getLong("n"),r.getBigDecimal("amount"),sum,products,revenue,
                        sum.signum()==0 ? null : revenue.divide(sum,8,RoundingMode.HALF_UP));
            });
    }

    public UUID apply(UUID actor, Change change) {
        if (change.after()==null) {
            if (jdbc.update("""
                UPDATE formal_project SET manual_revision=manual_revision+1,deleted_at=UTC_TIMESTAMP(6),updated_at=UTC_TIMESTAMP(6),
                    updated_by=UUID_TO_BIN(:actor),version_no=version_no+1
                WHERE id=UUID_TO_BIN(:id) AND active_key=1 AND version_no=:version
                  AND NOT EXISTS (SELECT 1 FROM formal_ref_alias WHERE owner_id=UUID_TO_BIN(:id) AND active_key=1)
                  AND revenue_status<>'计收完成'
                """,Map.of("actor",str(actor),"id",str(change.projectId()),"version",change.baseVersion()))!=1)
                throw FormalError.CONFLICT.error();
            return change.projectId();
        }
        var d = change.after().data();
        var p = d.products()==null ? new Products(null,null,null,null) : d.products();
        var id = change.projectId()==null ? UUID.randomUUID() : change.projectId();
        var args = new MapSqlParameterSource("id",str(id)).addValue("actor",str(actor))
                .addValue("base",change.baseVersion()).addValue("type","CONTRACT").addValue("fallback",Boolean.TRUE.equals(d.bizNoFallback())).addValue("number",d.refNo())
                .addValue("org",d.sourceOrg()).addValue("source",d.sourceProvince())
                .addValue("province",str(d.provinceId())).addValue("city",str(d.cityId()))
                .addValue("name",d.unifiedName()).addValue("locked",d.confirmName()).addValue("contract",d.contractName())
                .addValue("customer",d.customerName()).addValue("owner",d.owner()).addValue("industry",d.industryCode())
                .addValue("scenario",d.scenario()).addValue("entity",d.signEntity()).addValue("date",d.signDate())
                .addValue("amount",d.contractAmount()).addValue("net",p.net5g()).addValue("gewu",p.gewu())
                .addValue("big",p.bigData()).addValue("wangwu",p.wangwu());
        FormalRegionMapper.bind(args,regions().resolve(d.sourceProvince(),d.sourceOrg()));
        int changed = jdbc.update(change.projectId()==null ? """
            INSERT INTO formal_project SET id=UUID_TO_BIN(:id),created_by=UUID_TO_BIN(:actor),created_at=UTC_TIMESTAMP(6),
            """ + FIELDS : "UPDATE formal_project SET " + FIELDS + """
            ,manual_revision=manual_revision+1,manually_edited=TRUE,version_no=version_no+1 WHERE id=UUID_TO_BIN(:id) AND version_no=:base AND active_key=1
            """,args);
        if (changed!=1) throw FormalError.CONFLICT.error();
        return id;
    }

    private static final String FIELDS = """
            biz_no_fallback=:fallback,ref_type=:type,ref_no=:number,source_org=:org,source_province=:source,
            source_province_id=:sourceProvinceId,source_city_id=:sourceCityId,
            province_id=UUID_TO_BIN(:province),city_id=UUID_TO_BIN(:city),unified_name=:name,name_locked=:locked,
            contract_name=:contract,customer_name=:customer,owner_name=:owner,industry_code=:industry,
            scenario=:scenario,sign_entity=:entity,sign_date=:date,contract_amount=:amount,
            net5g=:net,gewu=:gewu,big_data=:big,wangwu=:wangwu,updated_by=UUID_TO_BIN(:actor),updated_at=UTC_TIMESTAMP(6)
            """;

    public List<Map<String,Object>> anomalies(Filter filter, Scope scope) {
        return jdbc.query(ROWS + FILTER + """
                AND (p.attribution_conflict OR p.revenue_total<0) ORDER BY p.updated_at DESC,p.id
                """,params(filter,scope),this::row);
    }
}
