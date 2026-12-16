package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers(disabledWithoutDocker = true)
class RolePermissionMigrationIT {
    @Container
    static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
            .withDatabaseName("ndi").withUsername("ndi").withPassword("ndi_test_password");

    @Test
    void upgradesExistingAccountsToTheVersionedBaseline() {
        var source = new DriverManagerDataSource(MYSQL.getJdbcUrl(), MYSQL.getUsername(), MYSQL.getPassword());
        var jdbc = new JdbcTemplate(source);
        Flyway.configure().dataSource(source).target("79").load().migrate();

        var user = UUID.randomUUID().toString();
        jdbc.update("""
                INSERT INTO identity_user_account (id, login_name, display_name, enabled)
                VALUES (UUID_TO_BIN(?), 'existing-delivery', '存量数科账号', TRUE)
                """, user);
        jdbc.update("INSERT INTO identity_user_role (user_id, role_code) VALUES (UUID_TO_BIN(?), 'DS_TECH')", user);

        assertThat(Flyway.configure().dataSource(source).target("80").load().migrate().migrationsExecuted)
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM identity_role_permission_config WHERE version = 1 AND updated_by IS NULL
                """, Integer.class)).isEqualTo(10);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM identity_role_permission_default", Integer.class))
                .isEqualTo(471);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM identity_role_permission_grant WHERE deleted_at IS NULL
                """, Integer.class)).isEqualTo(471);
        assertThat(jdbc.queryForList("""
                SELECT g.permission_key
                FROM identity_user_role r JOIN identity_role_permission_grant g ON g.role_code = r.role_code
                WHERE r.user_id = UUID_TO_BIN(?) AND g.permission_key LIKE 'capability.gewu_devices:%'
                """, String.class, user)).containsExactlyInAnyOrderElementsOf(
                        List.of("capability.gewu_devices:view", "capability.gewu_devices:export"));
        assertThat(jdbc.queryForList("""
                SELECT DISTINCT role_code FROM identity_role_permission_grant WHERE permission_key LIKE '%:delete'
                """, String.class)).containsExactly("SYSTEM_ADMIN");
    }
}
