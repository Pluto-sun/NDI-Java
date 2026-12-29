package db.migration;

import static com.pluto.ndi.formal.mapper.FormalRegionMapper.*;
import java.sql.Connection;
import java.sql.SQLException;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V7__formal_region_backfill extends BaseJavaMigration {
    @Override public void migrate(Context context) throws SQLException {
        backfill(context.getConnection());
    }

    // V6 的 DDL 隐式提交。升级期间须停旧写端和目录变更，失败后在同一结构上重入。
    public static int backfill(Connection connection) throws SQLException {
        var catalog = load(connection);
        byte[] cursor = null;
        int changed = 0;
        try (var select = connection.prepareStatement("""
                    SELECT id,source_province,source_org,BIN_TO_UUID(source_province_id),BIN_TO_UUID(source_city_id)
                    FROM formal_project WHERE ? IS NULL OR id>? ORDER BY id LIMIT 500 FOR UPDATE
                    """);
             var update = connection.prepareStatement("""
                    UPDATE formal_project SET source_province_id=?,source_city_id=?
                    WHERE id=? AND CAST(source_province AS BINARY)=CAST(? AS BINARY)
                        AND CAST(source_org AS BINARY)=CAST(? AS BINARY)
                        AND NOT (source_province_id <=> ? AND source_city_id <=> ?)
                    """)) {
            while (true) {
                select.setBytes(1,cursor);
                select.setBytes(2,cursor);
                int dirty = 0;
                try (var rows = select.executeQuery()) {
                    if (!rows.next()) return changed;
                    do {
                        cursor = rows.getBytes(1);
                        var province = rows.getString(2);
                        var org = rows.getString(3);
                        var region = catalog.resolve(province,org);
                        if (!region.differsFrom(uuid(rows.getString(4)),uuid(rows.getString(5)))) continue;
                        update.setBytes(1,binary(region.province()));
                        update.setBytes(2,binary(region.city()));
                        update.setBytes(3,cursor);
                        update.setString(4,province);
                        update.setString(5,org);
                        update.setBytes(6,binary(region.province()));
                        update.setBytes(7,binary(region.city()));
                        update.addBatch();
                        dirty++;
                    } while (rows.next());
                }
                if (dirty==0) continue;
                for (int count : update.executeBatch()) {
                    if (count==0) throw new SQLException("正式项目来源发生并发变更，请停写后重新核验回填");
                }
                changed += dirty;
            }
        }
    }
}
