package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.*;

import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.*;

@Testcontainers(disabledWithoutDocker = true)
class RevenueFeeIdentityMigrationIT {
  @Container
  static final MySQLContainer<?> MYSQL =
      new MySQLContainer<>("mysql:8.4")
          .withDatabaseName("ndi")
          .withUsername("ndi")
          .withPassword("ndi_test_password");

  @Test
  void refusesHistoricalNewKeyConflictsWithoutChangingBusinessValues() {
    var source =
        new DriverManagerDataSource(MYSQL.getJdbcUrl(), MYSQL.getUsername(), MYSQL.getPassword());
    Flyway.configure().dataSource(source).cleanDisabled(false).load().clean();
    Flyway.configure().dataSource(source).target("74").load().migrate();
    var jdbc = new JdbcTemplate(source);
    var first = UUID.randomUUID().toString();
    var second = UUID.randomUUID().toString();
    var actor = UUID.randomUUID().toString();
    for (var id : new String[] {first, second})
      jdbc.update(
          """
INSERT INTO revenue_entry(id,account_month,province_id,specific_organization,contract_no,clause_no,clause_amount,source_amount,source_fields,created_by,created_at,updated_at)
SELECT UUID_TO_BIN(?),?,id,FALSE,'','',1,0,JSON_OBJECT('费用账期','2026-10','三化分类','数字化'),UUID_TO_BIN(?),NOW(),NOW() FROM organization_province LIMIT 1
""",
          id,
          id.equals(first) ? "2026-09-01" : "2026-10-01",
          actor);
    assertThatThrownBy(() -> Flyway.configure().dataSource(source).load().migrate())
        .hasStackTraceContaining("历史冲突")
        .hasStackTraceContaining(first)
        .hasStackTraceContaining(second);
    assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM revenue_entry", Integer.class))
        .isEqualTo(2);
    assertThat(
            jdbc.queryForObject(
                "SELECT CAST(account_month AS CHAR) FROM revenue_entry WHERE id=UUID_TO_BIN(?)",
                String.class,
                first))
        .isEqualTo("2026-09-01");
  }
  @Test
  void preservesHistoricalNetworkDuplicatesWhenUpgrading() {
    var source = new DriverManagerDataSource(MYSQL.getJdbcUrl(), MYSQL.getUsername(), MYSQL.getPassword());
    Flyway.configure().dataSource(source).cleanDisabled(false).load().clean();
    Flyway.configure().dataSource(source).target("74").load().migrate();
    var jdbc = new JdbcTemplate(source);
    for (int i = 0; i < 2; i++)
      jdbc.update("""
INSERT INTO revenue_entry(id,account_month,province_id,specific_organization,contract_no,clause_no,clause_amount,source_amount,source_fields,created_by,created_at,updated_at)
SELECT UUID_TO_BIN(?),'2026-10-01',id,FALSE,'','',1,0,JSON_OBJECT('费用账期','2026-10','三化分类','网络化'),UUID_TO_BIN(?),NOW(),NOW() FROM organization_province LIMIT 1
""", UUID.randomUUID().toString(), UUID.randomUUID().toString());
    Flyway.configure().dataSource(source).load().migrate();
    assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM revenue_entry", Integer.class)).isEqualTo(2);
    assertThat(jdbc.queryForList("SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='revenue_entry' AND INDEX_NAME='uk_revenue_business'", String.class))
        .contains("business_unique_active_key").doesNotContain("active_key", "account_month");
  }

}
