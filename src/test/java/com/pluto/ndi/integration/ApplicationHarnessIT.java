package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;
import com.pluto.ndi.NdiApplication;
import com.pluto.ndi.testsupport.ApplicationMySqlIT;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

/** Proves committed writes are isolated without transactional tests or repeated migrations. */
@SpringBootTest(classes = NdiApplication.class)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ApplicationHarnessIT extends ApplicationMySqlIT {
    @Autowired JdbcTemplate jdbc;
    private static final String CODE = "harness-isolation-sentinel";
    @Test @Order(1) void commitsARecord() {
        jdbc.update("INSERT INTO organization_province VALUES(UUID_TO_BIN(UUID()),?,'隔离验证',TRUE)", CODE);
        assertThat(count()).isEqualTo(1);
    }
    @Test @Order(2) void nextTestStartsWithMigratedReferenceData(@Autowired org.springframework.core.env.Environment environment) {
        assertThat(environment.getProperty("spring.jpa.hibernate.ddl-auto")).isEqualTo("validate");
        assertThat(count()).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM project_monthly_snapshot_control", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT DATABASE()", String.class)).isEqualTo("application_it");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM organization_province", Integer.class)).isEqualTo(34);
        assertThat(jdbc.queryForList("""
                SELECT script FROM flyway_schema_history
                WHERE version IN ('1','2') AND type='SQL' AND success=TRUE ORDER BY installed_rank
                """, String.class)).containsExactly("V1__baseline.sql", "V2__revenue_product_name_business_key.sql");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=FALSE", Integer.class)).isZero();
    }

    @Test @Order(3) void baselineRequiresNoPrivilegedTriggerSupport() {
        assertThat(jdbc.queryForObject("SELECT VERSION()", String.class)).startsWith("8.4.");
        assertThat(jdbc.queryForObject("SELECT CURRENT_USER()", String.class)).isEqualTo("ndi@%");
        assertThat(jdbc.queryForObject("SELECT @@log_bin", Integer.class)).isOne();
        assertThat(jdbc.queryForObject("SELECT @@log_bin_trust_function_creators", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.USER_PRIVILEGES WHERE PRIVILEGE_TYPE='SUPER'
                """, Integer.class)).isZero();
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()
                """, Integer.class)).isZero();
        assertThat(jdbc.queryForList("""
                SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
                WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='formal_project' AND CONSTRAINT_TYPE='CHECK'
                """, String.class)).contains("ck_formal_contract_amounts").doesNotContain("formal_project_chk_2");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM formal_revenue_backfill_run", Integer.class)).isNotNull();
    }

    @Test @Order(4) void initialGrantsMatchEveryRoleDefault() {
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM identity_role_permission_config WHERE version=1 AND updated_by IS NULL
                """, Integer.class)).isEqualTo(10);
        var defaults = jdbc.queryForList("SELECT role_code, permission_key FROM identity_role_permission_default");
        assertThat(defaults).hasSize(488);
        assertThat(jdbc.queryForList("""
                SELECT role_code, permission_key FROM identity_role_permission_grant WHERE deleted_at IS NULL
                """)).containsExactlyInAnyOrderElementsOf(defaults);
    }

    private int count() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM organization_province WHERE province_code=?", Integer.class, CODE);
    }
}
