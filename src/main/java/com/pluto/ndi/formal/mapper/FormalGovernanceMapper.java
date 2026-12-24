package com.pluto.ndi.formal.mapper;

import com.pluto.ndi.formal.dto.FormalError;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueSyncSourceRow;
import java.util.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import static com.pluto.ndi.formal.mapper.FormalRevenueSyncMapper.EFFECTIVE_REVENUE_SELECT;

@Repository
public class FormalGovernanceMapper {
    private final NamedParameterJdbcTemplate jdbc;

    public FormalGovernanceMapper(NamedParameterJdbcTemplate jdbc) {
        this.jdbc=jdbc;
    }

    /** 与自动建项一致，整组无归属且无在用项目或别号时才会因省分缺失而跳过。 */
    public List<RevenueSyncSourceRow> skipped() {
        return jdbc.query("WITH effective AS (" + EFFECTIVE_REVENUE_SELECT + """
                ), grouped AS (
                    SELECT sync_ref_type, sync_ref_no COLLATE utf8mb4_0900_ai_ci ref_no FROM effective
                    WHERE sync_ref_type IS NOT NULL AND CHAR_LENGTH(sync_ref_no) BETWEEN 1 AND 100
                    GROUP BY sync_ref_type, sync_ref_no COLLATE utf8mb4_0900_ai_ci
                    HAVING COUNT(attribution_province_id)=0
                )
                SELECT e.* FROM effective e
                LEFT JOIN grouped g ON g.sync_ref_type=e.sync_ref_type
                     AND g.ref_no=e.sync_ref_no COLLATE utf8mb4_0900_ai_ci
                WHERE (e.sync_ref_type='BIZ' AND (e.sync_ref_no IS NULL OR CHAR_LENGTH(e.sync_ref_no)>100))
                   OR (g.ref_no IS NOT NULL
                      AND NOT EXISTS (SELECT 1 FROM formal_project p WHERE p.active_key=1
                          AND p.ref_type=g.sync_ref_type AND p.ref_no=g.ref_no)
                      AND NOT EXISTS (SELECT 1 FROM formal_project_merge m WHERE m.active_key=1
                          AND m.ref_type=g.sync_ref_type AND m.ref_no=g.ref_no))
                ORDER BY e.effective_at DESC,e.entry_id
                """, FormalRevenueSyncMapper::mapRevenueRow);
    }

    public RevenueSyncSourceRow effective(UUID id) {
        return jdbc.query(EFFECTIVE_REVENUE_SELECT + " AND e.id=UUID_TO_BIN(:id)",
                Map.of("id",id.toString()),FormalRevenueSyncMapper::mapRevenueRow).stream().findFirst()
                .orElseThrow(FormalError.CONFLICT::error);
    }

    public Map<UUID,List<RevenueSyncSourceRow>> details(List<UUID> ids) {
        var result=new HashMap<UUID,List<RevenueSyncSourceRow>>();
        for (int i=0;i<ids.size();i+=1000) {
            var roots=ids.subList(i,Math.min(ids.size(),i+1000)).stream().map(UUID::toString).toList();
            jdbc.query("""
                    WITH RECURSIVE refs(root,id,ref_type,ref_no) AS (
                        SELECT id,id,ref_type,ref_no FROM formal_project WHERE active_key=1 AND BIN_TO_UUID(id) IN (:ids)
                        UNION DISTINCT
                        SELECT r.root,m.source_id,m.ref_type,m.ref_no
                        FROM formal_project_merge m JOIN refs r ON r.id=m.target_id WHERE m.active_key=1
                    ), effective AS (
                    """ + EFFECTIVE_REVENUE_SELECT + """
                    )
                    SELECT BIN_TO_UUID(r.root) project_id,e.* FROM refs r JOIN effective e
                      ON r.ref_type=e.sync_ref_type AND r.ref_no=e.sync_ref_no COLLATE utf8mb4_0900_ai_ci
                    ORDER BY e.effective_at,e.entry_id
                    """,Map.of("ids",roots),rs -> {
                var id=UUID.fromString(rs.getString("project_id"));
                result.computeIfAbsent(id,key -> new ArrayList<>()).add(FormalRevenueSyncMapper.mapRevenueRow(rs,0));
            });
        }
        return result;
    }
}
