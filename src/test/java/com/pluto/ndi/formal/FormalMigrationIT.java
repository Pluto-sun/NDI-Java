package com.pluto.ndi.formal;

import static org.junit.jupiter.api.Assertions.*;
import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

class FormalMigrationIT extends SharedMySqlIT {
    @Test void migratesFromPreSplitToSeparateLedgers() {
        var db = isolatedDatabase("formal_upgrade");
        // V85 belongs to main and is absent on the pre-integration feature branch.
        String base=getClass().getResource("/db/migration/V85__revenue_amount_precision.sql")==null?"84":"85";
        for (String target : new String[]{base,"86","87","88","92","93"}) {
            var flyway = Flyway.configure().dataSource(db.getJdbcUrl(),db.getUsername(),db.getPassword())
                    .target(target).load();
            var result = flyway.migrate();
            if (!base.equals(target)) {
                assertTrue(result.migrationsExecuted >= 1);
                assertEquals(target,flyway.info().current().getVersion().getVersion());
            }
        }
        try (var conn = java.sql.DriverManager.getConnection(db.getJdbcUrl(), db.getUsername(), db.getPassword());
             var stmt = conn.createStatement()) {
            try (var rs = stmt.executeQuery("""
                    SELECT VERSION(), CURRENT_USER(), @@log_bin, @@log_bin_trust_function_creators,
                           (SELECT COUNT(*) FROM information_schema.USER_PRIVILEGES WHERE PRIVILEGE_TYPE='SUPER'),
                           (SELECT COUNT(*) FROM information_schema.TRIGGERS
                            WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE='formal_merge_snapshot')
                    """)) {
                assertTrue(rs.next());
                assertTrue(rs.getString(1).startsWith("8.4."));
                assertEquals("ndi@%", rs.getString(2));
                assertEquals(1, rs.getInt(3));
                assertEquals(0, rs.getInt(4));
                assertEquals(0, rs.getInt(5));
                assertEquals(0, rs.getInt(6));
            }
            try (var rs = stmt.executeQuery("""
                    SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'formal_project'
                      AND CONSTRAINT_NAME = 'formal_project_chk_2'
                    """)) {
                assertTrue(rs.next());
                assertEquals(0, rs.getInt(1), "V92 must drop formal_project_chk_2");
            }
            try (var rs = stmt.executeQuery("""
                    SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'formal_project'
                      AND CONSTRAINT_NAME = 'ck_formal_contract_amounts'
                    """)) {
                assertTrue(rs.next());
                assertEquals(1, rs.getInt(1), "V92 must create ck_formal_contract_amounts");
            }
            try (var rs = stmt.executeQuery("""
                    SELECT COUNT(*) FROM information_schema.TABLES
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'formal_revenue_backfill_run'
                    """)) {
                assertTrue(rs.next());
                assertEquals(1, rs.getInt(1), "V92 must create formal_revenue_backfill_run");
            }
        } catch (Exception e) {
            fail("Failed to verify V92/V93 schema state", e);
        }
    }
}
