package com.pluto.ndi.formal.mapper;

import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.FormalProjectSyncRow;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueSyncSourceRow;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.LinkedHashMap;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/** 正式项目计收同步数据访问层（纯参数化 SQL，仅依赖 dto 包）。 */
@Repository
public class FormalRevenueSyncMapper {

    static final String EFFECTIVE_REVENUE_SELECT = """
            SELECT BIN_TO_UUID(e.id) AS entry_id,
                   CASE WHEN e.fee_month_key REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])$'
                        THEN e.fee_month_key END AS fee_month,
                   CASE WHEN e.fee_month_key REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])$'
                        THEN CAST(LEFT(e.fee_month_key, 4) AS UNSIGNED) END AS revenue_year,
                   CASE WHEN JSON_TYPE(JSON_EXTRACT(e.source_fields, '$."三化分类"')) = 'NULL' THEN NULL
                        ELSE JSON_UNQUOTE(JSON_EXTRACT(e.source_fields, '$."三化分类"')) END AS category,
                   e.contract_no,
                   CASE WHEN JSON_TYPE(JSON_EXTRACT(e.source_fields, '$."业务号码/项目编号"')) = 'NULL' THEN NULL
                        ELSE JSON_UNQUOTE(JSON_EXTRACT(e.source_fields, '$."业务号码/项目编号"')) END AS biz_no,
                   e.sync_ref_type,
                   e.sync_ref_no,
                   CASE WHEN JSON_TYPE(JSON_EXTRACT(e.source_fields, '$."产品名称"')) = 'NULL' THEN NULL
                        ELSE JSON_UNQUOTE(JSON_EXTRACT(e.source_fields, '$."产品名称"')) END AS product_name,
                   COALESCE(
                     NULLIF(TRIM(COALESCE(
                       CASE WHEN JSON_TYPE(JSON_EXTRACT(e.recognition, '$.reportedProjectName')) = 'NULL' THEN ''
                            ELSE JSON_UNQUOTE(JSON_EXTRACT(e.recognition, '$.reportedProjectName')) END, '')), ''),
                     NULLIF(TRIM(COALESCE(
                       CASE WHEN JSON_TYPE(JSON_EXTRACT(e.source_fields, '$."项目名称"')) = 'NULL' THEN ''
                            ELSE JSON_UNQUOTE(JSON_EXTRACT(e.source_fields, '$."项目名称"')) END, '')), '')
                   ) AS project_name,
                   CASE WHEN JSON_TYPE(JSON_EXTRACT(e.source_fields, '$."省份名称"')) = 'NULL' THEN NULL
                        ELSE JSON_UNQUOTE(JSON_EXTRACT(e.source_fields, '$."省份名称"')) END AS source_province_field,
                   CASE WHEN JSON_TYPE(JSON_EXTRACT(e.source_fields, '$."地市/组织名称"')) = 'NULL' THEN NULL
                        ELSE JSON_UNQUOTE(JSON_EXTRACT(e.source_fields, '$."地市/组织名称"')) END AS source_org_field,
                   e.recognized_amount, e.recognized_at,
                   COALESCE(e.recognized_at, e.updated_at, e.created_at) AS effective_at,
                   BIN_TO_UUID(COALESCE(ip.id, sp.id)) AS attribution_province_id,
                   COALESCE(ip.province_name, sp.province_name) AS attribution_province_name
            FROM revenue_entry e
            LEFT JOIN revenue_organization_province rop
              ON e.specific_organization = TRUE AND rop.organization_key = e.source_organization_key
            LEFT JOIN organization_province ip
              ON BIN_TO_UUID(ip.id) = JSON_VALUE(e.recognition, '$.integratedProvinceId')
            LEFT JOIN organization_province sp
              ON sp.id = IF(e.specific_organization = TRUE, rop.province_id, e.province_id)
            WHERE e.active_key = 1
              AND e.recognition IS NOT NULL
              AND e.recognized_amount IS NOT NULL
              AND e.recognized_amount <> 0
            """;

    private final NamedParameterJdbcTemplate jdbc;

    private final com.fasterxml.jackson.databind.ObjectMapper json;

    public FormalRevenueSyncMapper(NamedParameterJdbcTemplate jdbc, com.fasterxml.jackson.databind.ObjectMapper json) {
        this.json = json;
        this.jdbc = jdbc;
    }

    public Map<String, String> findEnabledDigitalMappings() {
        Map<String, String> mappings = new LinkedHashMap<>();
        jdbc.query("""
                SELECT product_name, target_platform
                FROM digital_product_mapping
                WHERE active_key = 1 AND enabled = TRUE
                ORDER BY product_name
                """, rs -> {
            mappings.put(rs.getString("product_name"), rs.getString("target_platform"));
        });
        return mappings;
    }

    public Optional<FormalProjectSyncRow> findFormalProjectForUpdate(String refType, String refNo) {
        return jdbc.query("""
                SELECT BIN_TO_UUID(id) AS id, ref_type, ref_no, version_no,
                       auto_created, manually_edited, name_locked,
                       unified_name, contract_name, opportunity_name, revenue_name,
                       BIN_TO_UUID(province_id) AS province_id, source_province, source_org,
                       contract_amount, net5g, gewu, big_data, wangwu,
                       revenue_total, revenue_net5g, revenue_gewu, revenue_big_data, revenue_wangwu,
                       revenue_status, revenue_years, attribution_conflict, revenue_entry_count
                FROM formal_project
                WHERE active_key = 1 AND ref_type = :refType AND ref_no = :refNo
                FOR UPDATE
                """, Map.of("refType", refType, "refNo", refNo), this::mapFormalProjectRow)
                .stream().findFirst();
    }

    public List<RevenueSyncSourceRow> findEffectiveRevenueByRef(String refType, String refNo) {
        return jdbc.query(
                EFFECTIVE_REVENUE_SELECT + """
                        AND e.sync_ref_type = :refType
                        AND e.sync_ref_no COLLATE utf8mb4_0900_ai_ci = :refNo
                        ORDER BY COALESCE(e.recognized_at, e.updated_at, e.created_at) ASC, e.id ASC
                        """,
                Map.of("refType", refType, "refNo", refNo),
                FormalRevenueSyncMapper::mapRevenueRow);
    }

    /** 反向收集全批有效别号树。按 EXISTS 匹配原始明细，避免同一 entry 重算。 */
    public List<RevenueSyncSourceRow> findMergeRevenue(UUID target, UUID source) {
        return findMergeRevenue(List.of(target,source));
    }

    public List<RevenueSyncSourceRow> findMergeRevenue(Collection<UUID> ids) {
        return jdbc.query("""
                WITH RECURSIVE refs (id, ref_type, ref_no) AS (
                    SELECT id, ref_type, ref_no FROM formal_project
                     WHERE id IN (:ids)
                       AND (active_key=1 OR merged_by_id IS NOT NULL)
                    UNION DISTINCT
                    SELECT m.source_id, 'CONTRACT', m.ref_no
                      FROM formal_ref_alias m JOIN refs r ON r.id=m.owner_id
                     WHERE m.active_key=1
                )
                """ + EFFECTIVE_REVENUE_SELECT + """
                AND EXISTS (SELECT 1 FROM refs r WHERE e.sync_ref_type=r.ref_type
                            AND e.sync_ref_no COLLATE utf8mb4_0900_ai_ci=r.ref_no)
                ORDER BY effective_at, e.id
                """, Map.of("ids",ids.stream().map(id -> java.nio.ByteBuffer.allocate(16)
                        .putLong(id.getMostSignificantBits()).putLong(id.getLeastSignificantBits()).array()).toList()),
                FormalRevenueSyncMapper::mapRevenueRow);
    }

    public void validateProjection() {
        jdbc.query("""
                SELECT BIN_TO_UUID(id),contract_no,
                    IF(JSON_TYPE(source_fields->'$."业务号码/项目编号"')='NULL',NULL,source_fields->>'$."业务号码/项目编号"'),
                    sync_candidate,sync_fallback FROM revenue_entry WHERE active_key=1
                """, rs -> {
            var expected=com.pluto.ndi.formal.dto.RevenueReference.of(rs.getString(2),rs.getString(3));
            if (!Objects.equals(expected.candidate(),rs.getString(4)) || expected.fallback()!=rs.getBoolean(5))
                throw new IllegalStateException("计收编号投影不一致 "+rs.getString(1));
        });
    }

    public List<RevenueSyncSourceRow> invalidEffectiveRevenue() {
        return jdbc.query(EFFECTIVE_REVENUE_SELECT + " AND e.sync_ref_no IS NULL ORDER BY e.id",
                FormalRevenueSyncMapper::mapRevenueRow);
    }

    public void restoreDormantRoot(String number,String incoming) {
        jdbc.update("""
                UPDATE formal_project p SET deleted_at=NULL,version_no=version_no+1,updated_at=UTC_TIMESTAMP(6)
                WHERE p.ref_no=:number AND p.deleted_at IS NOT NULL AND p.merged_by_id IS NULL
                  AND p.auto_created AND NOT p.manually_edited
                  AND EXISTS (SELECT 1 FROM formal_ref_alias a WHERE a.owner_id=p.id AND a.active_key=1)
                  AND EXISTS (SELECT 1 FROM revenue_entry e WHERE e.sync_ref_type='CONTRACT' AND e.sync_ref_no=:incoming
                        AND e.active_key=1 AND e.recognition IS NOT NULL AND e.recognized_amount<>0)
                """,Map.of("number",number,"incoming",incoming));
    }

    public void insertAutoCreatedProject(
            UUID id,
            UUID actorId,
            String refType,
            String refNo,
            boolean fallback,
            String sourceOrg,
            String sourceProvince,
            UUID provinceId,
            String unifiedName,
            String revenueName,
            BigDecimal revenueTotal,
            BigDecimal revenueNet5g,
            BigDecimal revenueGewu,
            BigDecimal revenueBigData,
            BigDecimal revenueWangwu,
            String revenueStatus,
            String revenueYearsJson,
            boolean attributionConflict,
            int revenueEntryCount) {
        jdbc.update("""
                INSERT INTO formal_project (
                    id, ref_type, ref_no, biz_no_fallback, source_org, source_province, province_id, city_id,
                    source_province_id, source_city_id,
                    unified_name, name_locked, revenue_name,
                    contract_amount, net5g, gewu, big_data, wangwu,
                    revenue_total, revenue_net5g, revenue_gewu, revenue_big_data, revenue_wangwu,
                    revenue_status, revenue_years,
                    benchmark, auto_created, manually_edited, attribution_conflict, revenue_entry_count,
                    version_no, created_by, created_at, updated_by, updated_at
                ) VALUES (
                    UUID_TO_BIN(:id), :refType, :refNo, :fallback, :sourceOrg, :sourceProvince, UUID_TO_BIN(:provinceId), NULL,
                    :sourceProvinceId, :sourceCityId,
                    :unifiedName, FALSE, :revenueName,
                    NULL, NULL, NULL, NULL, NULL,
                    :revenueTotal, :revenueNet5g, :revenueGewu, :revenueBigData, :revenueWangwu,
                    :revenueStatus, CAST(:revenueYears AS JSON),
                    FALSE, TRUE, FALSE, :attributionConflict, :revenueEntryCount,
                    0, UUID_TO_BIN(:actor), UTC_TIMESTAMP(6), UUID_TO_BIN(:actor), UTC_TIMESTAMP(6)
                )
                """, regionParams(id,sourceProvince,sourceOrg)
                .addValue("refType", refType)
                .addValue("refNo", refNo).addValue("fallback",fallback)
                .addValue("sourceOrg", sourceOrg)
                .addValue("sourceProvince", sourceProvince)
                .addValue("provinceId", provinceId.toString())
                .addValue("unifiedName", unifiedName)
                .addValue("revenueName", revenueName)
                .addValue("revenueTotal", revenueTotal)
                .addValue("revenueNet5g", revenueNet5g)
                .addValue("revenueGewu", revenueGewu)
                .addValue("revenueBigData", revenueBigData)
                .addValue("revenueWangwu", revenueWangwu)
                .addValue("revenueStatus", revenueStatus)
                .addValue("revenueYears", revenueYearsJson)
                .addValue("attributionConflict", attributionConflict)
                .addValue("revenueEntryCount", revenueEntryCount)
                .addValue("actor", actorId.toString()));
    }

    private MapSqlParameterSource regionParams(UUID id,String province,String org) {
        return FormalRegionMapper.bind(new MapSqlParameterSource("id",id.toString()),
                FormalRegionMapper.catalog(jdbc).resolve(province,org));
    }

    public int updateSyncedFields(
            UUID id,
            UUID actorId,
            String unifiedName,
            String revenueName,
            UUID provinceId,
            String sourceProvince,
            String sourceOrg,
            BigDecimal revenueTotal,
            BigDecimal revenueNet5g,
            BigDecimal revenueGewu,
            BigDecimal revenueBigData,
            BigDecimal revenueWangwu,
            String revenueStatus,
            String revenueYearsJson,
            boolean attributionConflict,
            int revenueEntryCount) {
        return jdbc.update("""
                UPDATE formal_project
                SET unified_name = :unifiedName,
                    revenue_name = :revenueName,
                    province_id = UUID_TO_BIN(:provinceId),
                    source_province = :sourceProvince,
                    source_province_id = :sourceProvinceId, source_city_id = :sourceCityId,
                    revenue_total = :revenueTotal,
                    revenue_net5g = :revenueNet5g,
                    revenue_gewu = :revenueGewu,
                    revenue_big_data = :revenueBigData,
                    revenue_wangwu = :revenueWangwu,
                    revenue_status = :revenueStatus,
                    revenue_years = CAST(:revenueYears AS JSON),
                    attribution_conflict = :attributionConflict,
                    revenue_entry_count = :revenueEntryCount,
                    version_no = version_no + 1,
                    updated_by = UUID_TO_BIN(:actor),
                    updated_at = UTC_TIMESTAMP(6)
                WHERE id = UUID_TO_BIN(:id) AND active_key = 1
                """, regionParams(id,sourceProvince,sourceOrg)
                .addValue("actor", actorId.toString())
                .addValue("unifiedName", unifiedName)
                .addValue("revenueName", revenueName)
                .addValue("provinceId", provinceId.toString())
                .addValue("sourceProvince", sourceProvince)
                .addValue("revenueTotal", revenueTotal)
                .addValue("revenueNet5g", revenueNet5g)
                .addValue("revenueGewu", revenueGewu)
                .addValue("revenueBigData", revenueBigData)
                .addValue("revenueWangwu", revenueWangwu)
                .addValue("revenueStatus", revenueStatus)
                .addValue("revenueYears", revenueYearsJson)
                .addValue("attributionConflict", attributionConflict)
                .addValue("revenueEntryCount", revenueEntryCount));
    }

    public boolean pendingMerge(UUID projectId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM formal_approval_item i JOIN formal_approval a ON a.id=i.approval_id
                    WHERE i.project_id=UUID_TO_BIN(:id) AND i.pending_key=1 AND a.kind='MERGE')
                """,Map.of("id",projectId.toString()),Boolean.class));
    }

    public int autoSoftDelete(UUID id, UUID actorId) {
        return jdbc.update("""
                UPDATE formal_project
                SET revenue_total = 0,
                    revenue_net5g = 0,
                    revenue_gewu = 0,
                    revenue_big_data = 0,
                    revenue_wangwu = 0,
                    revenue_status = '未计收',
                    revenue_years = CAST('[]' AS JSON),
                    attribution_conflict = FALSE,
                    revenue_entry_count = 0,
                    deleted_at = UTC_TIMESTAMP(6),
                    updated_at = UTC_TIMESTAMP(6),
                    updated_by = UUID_TO_BIN(:actor),
                    version_no = version_no + 1
                WHERE id = UUID_TO_BIN(:id)
                  AND active_key = 1
                  AND auto_created = TRUE
                  AND manually_edited = FALSE
                """, Map.of("id", id.toString(), "actor", actorId.toString()));
    }

    private FormalProjectSyncRow mapFormalProjectRow(ResultSet rs, int index) throws SQLException {
        return new FormalProjectSyncRow(
                UUID.fromString(rs.getString("id")),
                rs.getString("ref_type"),
                rs.getString("ref_no"),
                rs.getLong("version_no"),
                rs.getBoolean("auto_created"),
                rs.getBoolean("manually_edited"),
                rs.getBoolean("name_locked"),
                rs.getString("unified_name"),
                rs.getString("contract_name"),
                rs.getString("opportunity_name"),
                rs.getString("revenue_name"),
                UUID.fromString(rs.getString("province_id")),
                rs.getString("source_province"),
                rs.getString("source_org"),
                rs.getBigDecimal("contract_amount"),
                rs.getBigDecimal("net5g"),
                rs.getBigDecimal("gewu"),
                rs.getBigDecimal("big_data"),
                rs.getBigDecimal("wangwu"),
                rs.getBigDecimal("revenue_total"),
                rs.getBigDecimal("revenue_net5g"),
                rs.getBigDecimal("revenue_gewu"),
                rs.getBigDecimal("revenue_big_data"),
                rs.getBigDecimal("revenue_wangwu"),
                rs.getString("revenue_status"),
                rs.getString("revenue_years"),
                rs.getBoolean("attribution_conflict"),
                rs.getInt("revenue_entry_count"));
    }

    static RevenueSyncSourceRow mapRevenueRow(ResultSet rs, int index) throws SQLException {
        String provinceIdStr = rs.getString("attribution_province_id");
        Timestamp recognizedTs = rs.getTimestamp("recognized_at");
        Timestamp effectiveTs = rs.getTimestamp("effective_at");
        return new RevenueSyncSourceRow(
                UUID.fromString(rs.getString("entry_id")),
                rs.getString("fee_month"),
                rs.getObject("revenue_year", Integer.class),
                rs.getString("category"),
                rs.getString("contract_no"),
                rs.getString("biz_no"),
                rs.getString("sync_ref_type"),
                rs.getString("sync_ref_no"),
                rs.getString("product_name"),
                rs.getString("project_name"),
                rs.getString("source_province_field"),
                rs.getString("source_org_field"),
                rs.getBigDecimal("recognized_amount"),
                recognizedTs == null ? null : recognizedTs.toInstant(),
                effectiveTs == null ? null : effectiveTs.toInstant(),
                provinceIdStr == null ? null : UUID.fromString(provinceIdStr),
                rs.getString("attribution_province_name"));
    }

    public static String nullable(Object value) {
        return Objects.toString(value, null);
    }
    /** 别号归入主项目后，仍须剔除源项目已移出的确认对，供逆撤时使用。 */
    public Map<UUID,Map<UUID,UUID>> confirmations(UUID root, boolean descendants) {
        var result = new LinkedHashMap<UUID,Map<UUID,UUID>>();
        jdbc.query("""
                WITH RECURSIVE tree(id) AS (
                    SELECT id FROM formal_project WHERE id=UUID_TO_BIN(:root)
                    UNION DISTINCT
                    SELECT m.source_id FROM formal_ref_alias m JOIN tree t ON m.owner_id=t.id
                    WHERE :descendants AND m.active_key=1
                )
                SELECT BIN_TO_UUID(p.id),p.confirmed_attribution FROM formal_project p JOIN tree ON tree.id=p.id
                WHERE p.confirmed_attribution IS NOT NULL
                """, Map.of("root",root.toString(),"descendants",descendants), rs -> {
            try {
                result.put(UUID.fromString(rs.getString(1)),json.readValue(rs.getString(2),
                        new com.fasterxml.jackson.core.type.TypeReference<Map<UUID,UUID>>() {}));
            } catch (java.io.IOException ex) {
                throw new IllegalStateException(ex);
            }
        });
        return result;
    }

    public void retain(UUID id, Map<UUID,UUID> pairs) {
        jdbc.update("UPDATE formal_project SET confirmed_attribution=CAST(:pairs AS JSON) WHERE id=UUID_TO_BIN(:id)",
                Map.of("id",id.toString(),"pairs",encode(pairs)));
    }

    private String encode(Map<UUID,UUID> pairs) {
        try { return json.writeValueAsString(pairs); }
        catch (java.io.IOException ex) { throw new IllegalStateException(ex); }
    }

    public void confirm(UUID id, UUID actor, UUID province, Map<UUID,UUID> pairs) {
        if (jdbc.update("""
                UPDATE formal_project SET city_id=IF(province_id=UUID_TO_BIN(:province),city_id,NULL),
                    province_id=UUID_TO_BIN(:province),confirmed_attribution=CAST(:pairs AS JSON),
                    manually_edited=TRUE,manual_revision=manual_revision+1,version_no=version_no+1,
                    attribution_conflict=FALSE,updated_at=UTC_TIMESTAMP(6),updated_by=UUID_TO_BIN(:actor)
                WHERE id=UUID_TO_BIN(:id) AND active_key=1 AND attribution_conflict
                """, Map.of("id",id.toString(),"province",province.toString(),"actor",actor.toString(),
                        "pairs",encode(pairs)))!=1) throw com.pluto.ndi.formal.dto.FormalError.CONFLICT.error();
    }
}
