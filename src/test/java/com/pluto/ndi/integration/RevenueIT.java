package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.pluto.ndi.revenue.util.RevenueFields;
import com.pluto.ndi.testsupport.SharedMySqlIT;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

// Only the nested scenarios load their Spring configuration and reset application data.
class RevenueIT extends SharedMySqlIT {

    @Nested
    class RecognitionAndReporting extends RevenueScenarios {
        @Nested
        class FormalSync extends FormalSyncCases {}
    }

    @Nested
    class BusinessKeys extends RevenueBusinessKeyScenarios {
        @Nested
        class DatabaseIdentity extends DatabaseIdentityCases {}
    }

    @Nested
    class BusinessKeyMigration {
        @Test
        void upgradePreservesHistoricalJsonAndHashesNamesLikeJava() throws Exception {
            var db = isolatedDatabase("revenue_key_upgrade");
            var dataSource = new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
            Flyway.configure().dataSource(dataSource).target("1").load().migrate();
            var jdbc = new JdbcTemplate(dataSource);
            String[] names = {null, null, " -- ", "N/A", "n/a", " — ", "  Ab  ", "ab", "A  B", "产品".repeat(1000)};
            for (int i = 0; i < names.length; i++) {
                jdbc.update("""
                        INSERT INTO revenue_entry(id,specific_organization,contract_no,clause_no,
                            source_fields,created_by,created_at,updated_at)
                        VALUES(UUID_TO_BIN(UUID()), TRUE, ?, '1',
                            IF(?=0, JSON_OBJECT('费用账期','202610','三化分类','数字化'),
                                JSON_OBJECT('费用账期','202610','三化分类','数字化','产品名称',?)),
                            UUID_TO_BIN(UUID()),NOW(6),NOW(6))
                        """, "C" + i, i, names[i]);
            }
            String snapshot = "SELECT CAST(source_fields AS CHAR) FROM revenue_entry ORDER BY contract_no";
            var before = jdbc.queryForList(snapshot, String.class);
            Flyway.configure().dataSource(dataSource).target("2").load().migrate();
            assertThat(jdbc.queryForList(snapshot, String.class)).containsExactlyElementsOf(before);
            var digest = MessageDigest.getInstance("SHA-256");
            for (int i = 0; i < names.length; i++) {
                var fields = new HashMap<String, String>();
                if (i != 0) fields.put("产品名称", names[i]);
                var source = new RevenueFields.Source(fields, null, null, true, "C" + i, "1", null, null);
                assertThat(jdbc.queryForObject("SELECT product_name_hash FROM revenue_entry WHERE contract_no=?",
                        byte[].class, source.contractNo())).as("row %s", i)
                        .isEqualTo(digest.digest(source.businessKey().get(6).getBytes(StandardCharsets.UTF_8)));
            }
        }
    }
}
