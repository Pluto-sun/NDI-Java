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
    @Test @Order(2) void nextTestStartsWithMigratedReferenceData() {
        assertThat(count()).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM project_monthly_snapshot_control", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT DATABASE()", String.class)).isEqualTo("application_it");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM organization_province", Integer.class)).isEqualTo(34);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=TRUE", Integer.class)).isEqualTo(84);
    }
    private int count() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM organization_province WHERE province_code=?", Integer.class, CODE);
    }
}
