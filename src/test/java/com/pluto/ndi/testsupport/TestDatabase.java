package com.pluto.ndi.testsupport;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.testcontainers.containers.MySQLContainer;

/** Database handles share a single container, but never a schema unless explicitly requested. */
public final class TestDatabase {
    private static final Set<String> PERSISTENT_SCHEMAS = Set.of("application_it", "ndi");
    private static final Set<String> TRANSIENT_SCHEMAS = new LinkedHashSet<>();
    private static final MySQLContainer<?> SERVER = startServer();
    private final String schema;
    private List<TableData> baseline;

    private TestDatabase(String schema) { this.schema = schema; }

    private static MySQLContainer<?> startServer() {
        var server = new MySQLContainer<>("mysql:8.4").withDatabaseName("ndi")
                .withTmpFs(Map.of("/var/lib/mysql", "rw,size=512m"))
                .withCreateContainerCmdModifier(cmd -> cmd.getHostConfig().withAutoRemove(true))
                .withUsername("ndi").withPassword("ndi_test_password");
        server.start(); // Ryuk owns shutdown after all cached Spring contexts have closed.
        return server;
    }

    public static synchronized TestDatabase create(String schema) {
        if (!schema.matches("[a-z0-9_]+")) throw new IllegalArgumentException("Invalid test schema");
        try (var connection = DriverManager.getConnection(SERVER.getJdbcUrl(), "root", SERVER.getPassword());
                var statement = connection.createStatement()) {
            statement.execute("CREATE DATABASE IF NOT EXISTS `" + schema + "` CHARACTER SET utf8mb4");
            statement.execute("GRANT ALL ON `" + schema + "`.* TO 'ndi'@'%'");
            if (!PERSISTENT_SCHEMAS.contains(schema)) TRANSIENT_SCHEMAS.add(schema);
            var database = new TestDatabase(schema);
            TestDatabaseIsolation.ENDPOINTS.add(database.getJdbcUrl());
            return database;
        } catch (SQLException exception) { throw new IllegalStateException(exception); }
    }

    /** Reclaim tmpfs space after dedicated migration/restore test classes finish. */
    public static synchronized void dropTransientSchemas() {
        if (TRANSIENT_SCHEMAS.isEmpty()) return;
        try (var connection = DriverManager.getConnection(SERVER.getJdbcUrl(), "root", SERVER.getPassword());
                var statement = connection.createStatement()) {
            for (var schema : TRANSIENT_SCHEMAS) {
                statement.execute("DROP DATABASE IF EXISTS `" + schema + "`");
                TestDatabaseIsolation.ENDPOINTS.remove(new TestDatabase(schema).getJdbcUrl());
            }
            TRANSIENT_SCHEMAS.clear();
        } catch (SQLException exception) { throw new IllegalStateException(exception); }
    }

    /** Only fixture setup needs elevated privileges when MySQL binary logging is enabled. */
    public void createAuditFailureTrigger(String ddl) throws SQLException {
        try (var connection = DriverManager.getConnection(getJdbcUrl(), "root", SERVER.getPassword());
                var statement = connection.createStatement()) {
            statement.execute(ddl);
        }
    }

    public String getJdbcUrl() {
        String url = SERVER.getJdbcUrl();
        int path = url.indexOf('/', "jdbc:mysql://".length());
        int query = url.indexOf('?', path);
        return url.substring(0, path + 1) + schema + (query < 0 ? "" : url.substring(query));
    }
    public String getUsername() { return SERVER.getUsername(); }
    public String getPassword() { return SERVER.getPassword(); }
    public boolean isRunning() { return SERVER.isRunning(); }
    private Connection connect() throws SQLException {
        String url = getJdbcUrl();
        return DriverManager.getConnection(url + (url.contains("?") ? "&" : "?")
                + "rewriteBatchedStatements=true", getUsername(), getPassword());
    }

    /** Capture migrated reference data once, before application bootstrap or test writes. */
    public void captureBaseline() {
        try (var connection = connect()) {
            var tables = new ArrayList<TableData>();
            try (var query = connection.prepareStatement("SELECT TABLE_NAME, AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE' AND TABLE_NAME <> 'flyway_schema_history' ORDER BY TABLE_NAME")) {
                query.setString(1, schema);
                try (var result = query.executeQuery()) {
                    while (result.next()) {
                        String table = result.getString(1);
                        long sequence = result.getLong(2);
                        Long nextId = result.wasNull() ? null : sequence;
                        var columns = new ArrayList<String>();
                        try (var columnQuery = connection.prepareStatement("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=? AND GENERATION_EXPRESSION='' ORDER BY ORDINAL_POSITION")) {
                            columnQuery.setString(1, schema); columnQuery.setString(2, table);
                            try (var names = columnQuery.executeQuery()) { while (names.next()) columns.add(quote(names.getString(1))); }
                        }
                        var rows = new ArrayList<List<Object>>();
                        try (var statement = connection.createStatement(); var data = statement.executeQuery("SELECT " + String.join(",", columns) + " FROM " + quote(table))) {
                            while (data.next()) {
                                var row = new ArrayList<Object>();
                                for (int i = 1; i <= columns.size(); i++) row.add(data.getObject(i));
                                rows.add(row);
                            }
                        }
                        tables.add(new TableData(table, columns, rows, nextId));
                    }
                }
            }
            baseline = tables;
        } catch (SQLException exception) { throw new IllegalStateException(exception); }
    }

    /** Restore data without rerunning Flyway; do not roll back committed/concurrent test behavior. */
    public void restoreBaseline() {
        if (baseline == null) throw new IllegalStateException("Baseline not captured");
        try (var connection = connect(); var statement = connection.createStatement()) {
            statement.execute("SET FOREIGN_KEY_CHECKS=0");
            try {
                connection.setAutoCommit(false);
                for (var table : baseline) statement.addBatch("DELETE FROM " + quote(table.name()));
                statement.executeBatch();
                for (var table : baseline) {
                    if (table.rows().isEmpty()) continue;
                    String values = String.join(",", java.util.Collections.nCopies(table.columns().size(), "?"));
                    try (var insert = connection.prepareStatement("INSERT INTO " + quote(table.name()) + " (" + String.join(",", table.columns()) + ") VALUES (" + values + ")")) {
                        for (var row : table.rows()) {
                            for (int i = 0; i < row.size(); i++) insert.setObject(i + 1, row.get(i));
                            insert.addBatch();
                        }
                        insert.executeBatch();
                    }
                }
                connection.commit();
                for (var table : baseline) {
                    if (table.nextId() != null) statement.execute("ALTER TABLE " + quote(table.name()) + " AUTO_INCREMENT=" + table.nextId());
                }
            } finally { statement.execute("SET FOREIGN_KEY_CHECKS=1"); }
        } catch (SQLException exception) { throw new IllegalStateException(exception); }
    }

    // Identifiers come exclusively from validated schema names or MySQL metadata, never request input.
    private static String quote(String identifier) { return "`" + identifier.replace("`", "``") + "`"; }
    private record TableData(String name, List<String> columns, List<List<Object>> rows, Long nextId) { }
}
