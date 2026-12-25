package com.pluto.ndi.formal;

import static org.junit.jupiter.api.Assertions.*;
import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

class FormalMigrationIT extends SharedMySqlIT {
    @org.junit.jupiter.api.Nested
    class Unified {
        @Test void collisionStopsBeforeDdlThenCleanUpgradeMarksFallback() throws Exception {
            var db=isolatedDatabase("formal_unified");
            var config=Flyway.configure().dataSource(db.getJdbcUrl(),db.getUsername(),db.getPassword());
            config.target("96").load().migrate();
            var migration=config.target("97").load();
            try (var conn=java.sql.DriverManager.getConnection(db.getJdbcUrl(),db.getUsername(),db.getPassword());
                 var stmt=conn.createStatement()) {
                assertEquals(2,stmt.executeUpdate("""
                    INSERT INTO formal_project(id,ref_type,ref_no,source_org,source_province,province_id,
                        unified_name,auto_created,created_by,created_at,updated_by,updated_at)
                    SELECT UUID_TO_BIN(UUID()),t,n,'org','province',p.id,'name',1,p.id,NOW(),p.id,NOW()
                    FROM (SELECT id FROM organization_province LIMIT 1) p
                    CROSS JOIN (SELECT 'BIZ' t,'　abc' n UNION ALL SELECT 'CONTRACT','ABC') k
                    """));
                var blocked=assertThrows(org.flywaydb.core.api.FlywayException.class,migration::migrate);
                assertTrue(blocked.getMessage().contains("1242"),blocked.getMessage());
                try(var rs=stmt.executeQuery("SHOW COLUMNS FROM formal_project LIKE 'biz_no_fallback'")) {
                    assertFalse(rs.next());
                }
                stmt.executeUpdate("UPDATE formal_project SET ref_no='other' WHERE ref_type='CONTRACT'");
                stmt.executeUpdate("""
                        INSERT INTO revenue_entry(id,specific_organization,contract_no,clause_no,clause_amount,
                            source_amount,source_fields,created_by,created_at,updated_at,account_month)
                        SELECT UUID_TO_BIN(UUID()),1,c,k,1,1,JSON_OBJECT('三化分类','网络化','业务号码/项目编号',b),
                            UUID_TO_BIN(UUID()),UTC_TIMESTAMP(),UTC_TIMESTAMP(),'2026-12-01'
                        FROM (SELECT '　HT　' c,'A' k,NULL b UNION ALL SELECT '--','B','　YW　'
                              UNION ALL SELECT 'ok','C',REPEAT('字',101) UNION ALL SELECT '','D',NULL) x
                        """);
                migration.repair();
                migration.migrate();
                try(var rs=stmt.executeQuery("SELECT sync_ref_no,sync_fallback FROM revenue_entry ORDER BY clause_no")) {
                    for (String expected : new String[]{"HT","YW",null,null}) {
                        assertTrue(rs.next());
                        assertEquals(expected,rs.getString(1));
                        assertEquals("YW".equals(expected),rs.getBoolean(2));
                    }
                }
                try(var rs=stmt.executeQuery("SELECT ref_type,ref_no FROM formal_project WHERE biz_no_fallback")) {
                    assertTrue(rs.next());
                    assertEquals("CONTRACT",rs.getString(1));
                    assertEquals("abc",rs.getString(2));
                    assertFalse(rs.next());
                }
            }
        }
    }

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
