package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.SharedMySqlIT;
import java.math.BigDecimal;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;

@Testcontainers(disabledWithoutDocker = true)
class RevenueAmountMigrationIT extends SharedMySqlIT {
    @Test
    void preservesOffsetAndOptionalAmountsWhenUpgradingFromV84() {
        var db = isolatedDatabase("revenue_precision_v85");
        var dataSource = new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
        Flyway.configure().dataSource(dataSource).target("84").load().migrate();
        var jdbc = new JdbcTemplate(dataSource);
        jdbc.update("""
                INSERT INTO revenue_entry(id, specific_organization, contract_no, clause_no,
                    clause_amount, source_amount, recognized_amount, source_fields, recognition,
                    created_by, created_at, updated_at)
                VALUES(UUID_TO_BIN(UUID()), TRUE, 'legacy', '', NULL, 9999999999999999.99, -123.45,
                    JSON_OBJECT('三化分类','网络化'), JSON_OBJECT('amount','-123.45'),
                    UUID_TO_BIN(UUID()), NOW(), NOW())
                """);
        Flyway.configure().dataSource(dataSource).target("85").load().migrate();
        var row = jdbc.queryForMap("""
                SELECT clause_amount, source_amount, recognized_amount, recognition->>'$.amount' AS payload
                FROM revenue_entry WHERE contract_no='legacy'
                """);
        assertThat(row.get("clause_amount")).isNull();
        assertThat((BigDecimal) row.get("source_amount")).isEqualByComparingTo("9999999999999999.99");
        assertThat((BigDecimal) row.get("recognized_amount")).isEqualByComparingTo("-123.45");
        assertThat(row.get("payload")).isEqualTo("-123.45");
    }
}
