package com.pluto.ndi.formal.mapper;

import com.pluto.ndi.formal.dto.FormalRegion;
import java.nio.ByteBuffer;
import java.sql.Connection;
import java.sql.SQLException;
import org.springframework.jdbc.core.ConnectionCallback;
import java.util.*;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

public final class FormalRegionMapper {
    private FormalRegionMapper() {}

    public static UUID uuid(String value) {
        return value == null ? null : UUID.fromString(value);
    }

    public static byte[] binary(UUID value) {
        return value == null ? null : ByteBuffer.allocate(16).putLong(value.getMostSignificantBits())
                .putLong(value.getLeastSignificantBits()).array();
    }

    public static MapSqlParameterSource bind(MapSqlParameterSource params, FormalRegion region) {
        return params.addValue("sourceProvinceId",binary(region.province()))
                .addValue("sourceCityId",binary(region.city()));
    }

    // 同一批导入和计收事务只读取一次目录，事务结束即释放。
    private record Directory(FormalRegion.Catalog catalog) implements TransactionSynchronization {}

    public static FormalRegion.Catalog catalog(NamedParameterJdbcTemplate jdbc) {
        boolean active = TransactionSynchronizationManager.isSynchronizationActive();
        if (active) {
            for (var sync : TransactionSynchronizationManager.getSynchronizations())
                if (sync instanceof Directory directory) return directory.catalog();
        }
        var catalog = jdbc.getJdbcTemplate().execute((ConnectionCallback<FormalRegion.Catalog>) FormalRegionMapper::load);
        if (active) TransactionSynchronizationManager.registerSynchronization(new Directory(catalog));
        return catalog;
    }

    public static FormalRegion.Catalog load(Connection connection) throws SQLException {
        var entries = new ArrayList<FormalRegion.DirectoryEntry>();
        try (var query = connection.prepareStatement("""
                SELECT BIN_TO_UUID(p.id),p.province_name,BIN_TO_UUID(c.id),c.city_name
                FROM organization_province p LEFT JOIN organization_city c ON c.province_id=p.id AND c.enabled=1
                WHERE p.enabled=1
                """); var rows = query.executeQuery()) {
            while (rows.next()) entries.add(new FormalRegion.DirectoryEntry(uuid(rows.getString(1)),
                    rows.getString(2),uuid(rows.getString(3)),rows.getString(4)));
        }
        return FormalRegion.directory(entries);
    }
}
