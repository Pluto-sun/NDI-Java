package com.pluto.ndi.projects.mapper;

import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.projects.domain.ProjectDashboardFilter;
import com.pluto.ndi.projects.service.ProjectDashboard.ProductStage;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.YearMonth;
import java.util.*;

/** 文件补录的有效月份指针与分组指标；旧版本不参与统计。 */
@Repository
public class ProjectTrendImportMapper {
    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;

    public ProjectTrendImportMapper(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
        this.named = new NamedParameterJdbcTemplate(jdbc);
    }

    public static UUID datasetId(UUID batch, YearMonth month) {
        return UUID.nameUUIDFromBytes((batch + "/" + month).getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    public void begin(UUID batch, YearMonth month, UUID actor, Instant now) {
        var revisions = jdbc.query("SELECT revision_no FROM project_trend_import_dataset WHERE month_start=? ORDER BY revision_no DESC LIMIT 1 FOR UPDATE",
                (row, index) -> row.getInt(1), Date.valueOf(month.atDay(1)));
        int revision = revisions.isEmpty() ? 1 : revisions.getFirst() + 1;
        jdbc.update("""
                INSERT INTO project_trend_import_dataset
                (id,month_start,revision_no,source_batch_id,imported_by,imported_at)
                VALUES(UUID_TO_BIN(?),?,?,UUID_TO_BIN(?),UUID_TO_BIN(?),?)
                """, datasetId(batch, month).toString(), Date.valueOf(month.atDay(1)), revision,
                batch.toString(), actor.toString(), Timestamp.from(now));
    }

    public void addRow(UUID batch, YearMonth month, UUID province, UUID city, String stage,
                       BigDecimal total, Map<String, BigDecimal> amounts) {
        String id = datasetId(batch, month).toString();
        jdbc.update("UPDATE project_trend_import_dataset SET row_count=row_count+1,total_amount=total_amount+? WHERE id=UUID_TO_BIN(?)", total, id);
        amounts.forEach((product, amount) -> {
            if (amount.signum() > 0) jdbc.update("""
                    INSERT INTO project_trend_import_metric
                    (dataset_id,province_id,city_id,stage_code,product_code,project_count,amount)
                    VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),UUID_TO_BIN(?),?,?,1,?)
                    ON DUPLICATE KEY UPDATE project_count=project_count+1,amount=amount+VALUES(amount)
                    """, id, province.toString(), city.toString(), stage, product, amount);
        });
    }

    public Map<String, Object> activate(UUID batch, YearMonth month) {
        var previous = jdbc.query("SELECT BIN_TO_UUID(dataset_id) FROM project_trend_import_month WHERE month_start=? FOR UPDATE",
                (row, index) -> row.getString(1), Date.valueOf(month.atDay(1)));
        String id = datasetId(batch, month).toString();
        jdbc.update("UPDATE project_trend_import_dataset SET complete=true WHERE id=UUID_TO_BIN(?)", id);
        jdbc.update("""
                INSERT INTO project_trend_import_month(month_start,dataset_id) VALUES(?,UUID_TO_BIN(?))
                ON DUPLICATE KEY UPDATE dataset_id=VALUES(dataset_id)
                """, Date.valueOf(month.atDay(1)), id);
        var summary = jdbc.queryForMap(
                "SELECT row_count, total_amount FROM project_trend_import_dataset WHERE id=UUID_TO_BIN(?)", id);
        var payload = new LinkedHashMap<String, Object>();
        payload.put("month", month.toString());
        payload.put("previousDataset", previous.isEmpty() ? "" : previous.getFirst());
        payload.put("dataset", id);
        payload.put("source", "IMPORTED_SUPPLEMENT");
        payload.put("afterRecordCount", ((Number) summary.get("row_count")).longValue());
        payload.put("afterTotalAmount", ((BigDecimal) summary.get("total_amount"))
                .setScale(2, java.math.RoundingMode.HALF_UP).toPlainString());
        return payload;
    }

    public boolean isComplete(YearMonth month) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM project_trend_import_month m
                JOIN project_trend_import_dataset d ON d.id=m.dataset_id
                WHERE m.month_start=? AND d.complete=true)
                """, Boolean.class, Date.valueOf(month.atDay(1))));
    }

    public List<ProductStage> productTrend(YearMonth month, ProjectDataScope scope, ProjectDashboardFilter filter) {
        var args = new MapSqlParameterSource("month", Date.valueOf(month.atDay(1)))
                .addValue("product", filter.product().isEmpty() ? "GEWU" : filter.product());
        String restriction = ProjectScopeSql.named(scope, "metric.province_id", "metric.city_id", args);
        if (filter.stage() != null) {
            restriction += " AND metric.stage_code=:stage";
            args.addValue("stage", filter.stage().name());
        }
        if (!filter.includeTerminated()) restriction += " AND metric.stage_code<>'TERMINATED'";
        return named.query("""
                SELECT metric.stage_code,SUM(metric.project_count),SUM(metric.amount)
                FROM project_trend_import_month m
                JOIN project_trend_import_dataset d ON d.id=m.dataset_id AND d.complete=true
                JOIN project_trend_import_metric metric ON metric.dataset_id=d.id
                WHERE m.month_start=:month AND metric.product_code=:product
                """ + restriction + " GROUP BY metric.stage_code", args,
                (row, index) -> new ProductStage(row.getString(1), row.getLong(2), row.getBigDecimal(3)));
    }

    public List<Map<String, Object>> months() {
        return jdbc.queryForList("""
                SELECT DATE_FORMAT(d.month_start,'%Y-%m') month, d.revision_no revision,
                       d.row_count rowCount,d.total_amount totalAmount,d.imported_at importedAt,
                       d.source_kind source
                FROM project_trend_import_month m JOIN project_trend_import_dataset d ON d.id=m.dataset_id
                WHERE d.complete=true ORDER BY d.month_start DESC
                """);
    }
}
