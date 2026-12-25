package com.pluto.ndi.formal.mapper;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.BackfillSkippedItem;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueBackfillReport;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/** 历史计收回填执行记录与清查清单数据访问层。 */
@Repository
public class FormalRevenueBackfillMapper {

    private static final TypeReference<List<BackfillSkippedItem>> SKIPPED_LIST_TYPE = new TypeReference<>() {};

    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper json;

    public FormalRevenueBackfillMapper(NamedParameterJdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public boolean hasSucceededRunKey(String runKey) {
        Integer count = jdbc.queryForObject("""
                SELECT COUNT(*) FROM formal_revenue_backfill_run
                WHERE run_key = :runKey AND status = 'SUCCEEDED'
                """, Map.of("runKey", runKey), Integer.class);
        return count != null && count > 0;
    }

    public void lockRun() {
        jdbc.queryForObject("SELECT id FROM formal_backfill_mutex WHERE id=1 FOR UPDATE NOWAIT", Map.of(),Integer.class);
    }

    public void recoverInterrupted(String key) {
        jdbc.update("""
                UPDATE formal_revenue_backfill_run
                SET status='FAILED',run_key=NULL,finished_at=UTC_TIMESTAMP(6),error_message='执行中断，已重新领取'
                WHERE run_key IN (:key,'ACTIVE_MANUAL_BACKFILL') AND status IN ('RUNNING','FAILED')
                """, Map.of("key",key));
    }

    public int effectiveCount() {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM revenue_entry
                WHERE active_key=1 AND recognition IS NOT NULL AND recognized_amount<>0
                """,Map.of(),Integer.class);
    }

    public List<String> numbersAfter(boolean sweep,String cursor) {
        return jdbc.queryForList(sweep ? """
                SELECT p.ref_no FROM formal_project p WHERE p.active_key=1 AND p.ref_no>:cursor
                  AND NOT EXISTS (SELECT 1 FROM revenue_entry e WHERE e.sync_ref_type='CONTRACT'
                    AND e.sync_ref_no=p.ref_no AND e.active_key=1 AND e.recognition IS NOT NULL AND e.recognized_amount<>0)
                ORDER BY p.ref_no LIMIT 250
                """ : """
                SELECT DISTINCT sync_ref_no FROM revenue_entry
                WHERE sync_ref_type='CONTRACT' AND sync_ref_no>:cursor AND active_key=1
                  AND recognition IS NOT NULL AND recognized_amount<>0
                ORDER BY sync_ref_no LIMIT 250
                """,Map.of("cursor",cursor),String.class);
    }

    public void insertRunning(UUID runId, String runKey, String triggerMode, UUID triggeredBy, Instant startedAt) {
        jdbc.update("""
                INSERT INTO formal_revenue_backfill_run (
                    id, run_key, trigger_mode, status, triggered_by, started_at,
                    scanned_count, synced_project_count, created_project_count, updated_project_count, skipped_count
                ) VALUES (
                    UUID_TO_BIN(:id), :runKey, :mode, 'RUNNING', UUID_TO_BIN(:triggeredBy), :startedAt,
                    0, 0, 0, 0, 0
                )
                """, new MapSqlParameterSource("id", runId.toString())
                .addValue("runKey", runKey)
                .addValue("mode", triggerMode)
                .addValue("triggeredBy", triggeredBy == null ? null : triggeredBy.toString())
                .addValue("startedAt", Timestamp.from(startedAt)));
    }

    public void markSucceeded(
            UUID runId,
            String finalRunKey,
            Instant finishedAt,
            int scannedCount,
            int syncedProjectCount,
            int createdProjectCount,
            int updatedProjectCount,
            int skippedCount,
            String skipReportJson) {
        jdbc.update("""
                UPDATE formal_revenue_backfill_run
                SET run_key = :finalRunKey,
                    status = 'SUCCEEDED',
                    finished_at = :finishedAt,
                    scanned_count = :scannedCount,
                    synced_project_count = :syncedProjectCount,
                    created_project_count = :createdProjectCount,
                    updated_project_count = :updatedProjectCount,
                    skipped_count = :skippedCount,
                    skip_report_json = CAST(:skipReportJson AS JSON),
                    error_message = NULL
                WHERE id = UUID_TO_BIN(:id)
                """, new MapSqlParameterSource("id", runId.toString())
                .addValue("finalRunKey", finalRunKey)
                .addValue("finishedAt", Timestamp.from(finishedAt))
                .addValue("scannedCount", scannedCount)
                .addValue("syncedProjectCount", syncedProjectCount)
                .addValue("createdProjectCount", createdProjectCount)
                .addValue("updatedProjectCount", updatedProjectCount)
                .addValue("skippedCount", skippedCount)
                .addValue("skipReportJson", skipReportJson));
    }

    public void markFailed(UUID runId, Instant finishedAt, String errorMessage) {
        String truncated = errorMessage == null ? null
                : errorMessage.length() <= 2000 ? errorMessage : errorMessage.substring(0, 2000);
        jdbc.update("""
                UPDATE formal_revenue_backfill_run
                SET run_key = NULL,
                    status = 'FAILED',
                    finished_at = :finishedAt,
                    error_message = :errorMessage
                WHERE id = UUID_TO_BIN(:id)
                """, new MapSqlParameterSource("id", runId.toString())
                .addValue("finishedAt", Timestamp.from(finishedAt))
                .addValue("errorMessage", truncated));
    }

    public Optional<RevenueBackfillReport> findLatest() {
        return jdbc.query("""
                SELECT BIN_TO_UUID(id) AS id, trigger_mode, status, started_at, finished_at,
                       scanned_count, synced_project_count, created_project_count,
                       updated_project_count, skipped_count, skip_report_json
                FROM formal_revenue_backfill_run
                ORDER BY started_at DESC, id DESC
                LIMIT 1
                """, Map.of(), this::mapReport).stream().findFirst();
    }

    public Optional<RevenueBackfillReport> findById(UUID runId) {
        return jdbc.query("""
                SELECT BIN_TO_UUID(id) AS id, trigger_mode, status, started_at, finished_at,
                       scanned_count, synced_project_count, created_project_count,
                       updated_project_count, skipped_count, skip_report_json
                FROM formal_revenue_backfill_run
                WHERE id = UUID_TO_BIN(:id)
                """, Map.of("id", runId.toString()), this::mapReport).stream().findFirst();
    }

    private RevenueBackfillReport mapReport(ResultSet rs, int index) throws SQLException {
        Timestamp startedTs = rs.getTimestamp("started_at");
        Timestamp finishedTs = rs.getTimestamp("finished_at");
        String skipJson = rs.getString("skip_report_json");
        List<BackfillSkippedItem> skippedItems = parseSkippedItems(skipJson);
        return new RevenueBackfillReport(
                UUID.fromString(rs.getString("id")),
                rs.getString("trigger_mode"),
                rs.getString("status"),
                startedTs == null ? null : startedTs.toInstant(),
                finishedTs == null ? null : finishedTs.toInstant(),
                rs.getInt("scanned_count"),
                rs.getInt("synced_project_count"),
                rs.getInt("created_project_count"),
                rs.getInt("updated_project_count"),
                rs.getInt("skipped_count"),
                skippedItems);
    }

    private List<BackfillSkippedItem> parseSkippedItems(String skipJson) {
        if (skipJson == null || skipJson.isBlank()) {
            return List.of();
        }
        try {
            List<BackfillSkippedItem> items = json.readValue(skipJson, SKIPPED_LIST_TYPE);
            return items == null ? List.of() : List.copyOf(items);
        } catch (Exception e) {
            throw new IllegalStateException("无法解析历史计收回填清查清单", e);
        }
    }
}
