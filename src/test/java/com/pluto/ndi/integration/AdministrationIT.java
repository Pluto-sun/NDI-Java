package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.pluto.ndi.NdiApplication;
import com.pluto.ndi.shared.audit.AuditWriter;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import com.pluto.ndi.testsupport.ApplicationMySqlIT;
import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.flywaydb.core.Flyway;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.NestedTestConfiguration;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Only the nested groups load Spring and reset application data, once per test.
 * Keep the session properties, reviewer clock and backup mock local to their groups. */
@NestedTestConfiguration(NestedTestConfiguration.EnclosingConfiguration.OVERRIDE)
class AdministrationIT extends SharedMySqlIT {

    @Nested
    @SpringBootTest(classes = NdiApplication.class)
    @Testcontainers(disabledWithoutDocker = true)
    class Application extends ApplicationMySqlIT {
        @Test void rolledBackCommandRetainsOnlyIndependentLoginFailure(
                @Autowired AuditWriter audit, @Autowired PlatformTransactionManager manager, @Autowired JdbcTemplate jdbc) {
            var id = UUID.randomUUID();
            new TransactionTemplate(manager).executeWithoutResult(status -> {
                audit.record(null, "PROJECT", id, "CREATE", Map.of());
                audit.loginFailed(id.toString(), AuditWriter.LoginFailure.ACCOUNT_DISABLED);
                status.setRollbackOnly();
            });
            assertThat(jdbc.queryForList("""
                    SELECT event_type FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?) OR target_label=?
                    """, String.class, id.toString(), id.toString())).containsExactly("IDENTITY_LOGIN_FAILED");
        }

        @Test
        void loadsApplicationContext() {
            assertThat(MYSQL.isRunning()).isTrue();
        }
    }

    @Nested
    class AuditMigration {
        @Test void oldRowsAndOldInsertsSurviveOutOfOrderUpgrade(
                @org.junit.jupiter.api.io.TempDir java.nio.file.Path later) throws Exception {
            var db = isolatedDatabase("audit_event_upgrade");
            var ds = new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
            Flyway.configure().outOfOrder(true).dataSource(ds).target("202701011020").load().migrate();
            var jdbc = new JdbcTemplate(ds);
            String legacy = """
                    INSERT INTO system_audit_event(id, resource_type, event_type, detail, occurred_at)
                    VALUES(UUID_TO_BIN(UUID()), 'PROJECT', 'BENCHMARK', JSON_OBJECT('after', 1), NOW())
                    """;
            jdbc.update(legacy);
            java.nio.file.Files.writeString(later.resolve("V209901010000__marker.sql"), "SELECT 1;");
            String location = "filesystem:" + later;
            Flyway.configure().outOfOrder(true).dataSource(ds).locations(location)
                    .ignoreMigrationPatterns("*:missing").load().migrate();
            var upgrade = Flyway.configure().outOfOrder(true).dataSource(ds)
                    .locations("classpath:db/migration", location).load();
            upgrade.migrate();
            upgrade.validate();
            jdbc.update(legacy);
            assertThat(jdbc.queryForObject("""
                    SELECT COUNT(*) FROM system_audit_event WHERE event_type='BENCHMARK' AND detail->>'$.after'='1'
                      AND module IS NULL AND action_type IS NULL AND result IS NULL AND summary IS NULL
                      AND target_label IS NULL AND client_ip IS NULL AND request_id IS NULL
                      AND actor_name_snapshot IS NULL AND actor_login_snapshot IS NULL AND actor_roles_snapshot IS NULL
                    """, Integer.class)).isEqualTo(2);
            assertThat(jdbc.queryForObject("""
                    SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics
                    WHERE table_schema=DATABASE() AND table_name='system_audit_event'
                      AND index_name IN ('ix_audit_module_time','ix_audit_action_time','ix_audit_result_time','ix_audit_actor_time')
                    """, Integer.class)).isEqualTo(4);
        }
    }

    @Nested
    class AccountsAndPermissions extends IdentityAdministrationScenarios {}

    @Nested
    class Sessions extends IdentitySessionScenarios {}

    @Nested
    class ReviewerScope extends ReviewerProvinceScopeScenarios {}

    @Nested
    class Backups extends BackupTaskScenarios {}
}
