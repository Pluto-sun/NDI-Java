package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import com.pluto.ndi.testsupport.SharedMySqlIT;
import org.junit.jupiter.api.Nested;
import org.springframework.test.context.NestedTestConfiguration;

// Each group inherits only its own Spring configuration and application reset.
@NestedTestConfiguration(NestedTestConfiguration.EnclosingConfiguration.OVERRIDE)
class OpportunityIT extends SharedMySqlIT {

    @Nested
    class IndustryProductMigration {
        @Test
        void outOfOrderUpgradeAndRetryClearOnlyTheRetiredProduct(
                @org.junit.jupiter.api.io.TempDir java.nio.file.Path later) throws Exception {
            var db = isolatedDatabase("opportunity_product_upgrade");
            var ds = new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
            Flyway.configure().outOfOrder(true).dataSource(ds).target("9").load().migrate();
            // Simulate an unrelated later migration landing before both timestamped scripts.
            java.nio.file.Files.writeString(later.resolve("V209901010000__marker.sql"), "SELECT 1;");
            String location = "filesystem:" + later;
            Flyway.configure().outOfOrder(true).dataSource(ds).locations(location)
                    .ignoreMigrationPatterns("*:missing").load().migrate();
            var sql = new JdbcTemplate(ds);
            sql.update("""
                    INSERT INTO identity_user_account(id,login_name,display_name,enabled)
                    VALUES(UUID_TO_BIN(UUID()),'product_owner','负责人',TRUE)
                    """);
            for (String value : new String[]{"钢铁版", "能源版", "其他", null}) {
                sql.update("""
                        INSERT INTO project_project(id,project_code,province_id,project_name,customer_name,
                            customer_need,total_amount,current_stage_code,city_account_manager_name,version_no,
                            created_by,created_at,updated_by,updated_at,construction_content_raw,industry_code,industry_product)
                        SELECT UUID_TO_BIN(UUID()),UUID(),p.id,?,'客户','需求',1,'COLLECTION','经理',1,
                            u.id,NOW(),u.id,NOW(),'内容','P08',?
                        FROM organization_province p CROSS JOIN identity_user_account u
                        WHERE p.province_code='110000' AND u.login_name='product_owner'
                        """, value == null ? "空值" : value, value);
            }
            var flyway = Flyway.configure().outOfOrder(true).dataSource(ds)
                    .locations("classpath:db/migration", location).load();
            flyway.migrate();
            flyway.validate();
            assertProducts(sql);
            new org.springframework.jdbc.datasource.init.ResourceDatabasePopulator(
                    new org.springframework.core.io.ClassPathResource(
                            "db/migration/V202701011020__retire_steel_industry_product.sql")).execute(ds);
            assertProducts(sql);
            assertThatThrownBy(() -> sql.update("UPDATE project_project SET industry_product='钢铁版' WHERE project_name='空值'"))
                    .hasStackTraceContaining("ck_opportunity_product");
        }

        private void assertProducts(JdbcTemplate sql) {
            assertThat(sql.queryForObject("""
                    SELECT COUNT(*) FROM project_project WHERE industry_code='P08' AND
                        ((project_name IN ('钢铁版','空值') AND industry_product IS NULL)
                        OR (project_name IN ('能源版','其他') AND industry_product=project_name))
                    """, Integer.class)).isEqualTo(4);
        }
    }

    @Nested
    class Creation extends ProjectCreationScenarios {}

    @Nested
    class ProfileAndProgress extends ProjectProfileAndProgressScenarios {}

    @Nested
    class Workbench extends ProjectWorkbenchScenarios {
        @Test void provinceIsValidatedBeforeEveryAggregateAndActivityWindow() throws Exception {
            var outside = createProject();
            provinceId = java.util.UUID.fromString(jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_code='440000'", String.class));
            cityId = java.util.UUID.fromString(jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(id) FROM organization_city WHERE city_code='440100'", String.class));
            var admin = java.util.UUID.randomUUID();
            addUserInProvince(admin, null, null, "SYSTEM_ADMIN");
            cityUserId = java.util.UUID.randomUUID();
            provinceUserId = java.util.UUID.randomUUID();
            addUser(cityUserId, "CITY_REPORTER", true);
            addUser(provinceUserId, "PROVINCE_REPORTER", false);
            var inside = createProject();
            jdbc.batchUpdate("""
                    INSERT INTO project_change_event(id,project_id,event_type,aggregate_version,payload,actor_id,occurred_at)
                    VALUES(UUID_TO_BIN(UUID()),UUID_TO_BIN(?),'PROJECT_CREATED',?,JSON_OBJECT(),UUID_TO_BIN(?),?)
                    """, java.util.stream.IntStream.rangeClosed(0, 101)
                    .mapToObj(i -> new Object[]{(i == 0 ? inside : outside).toString(), 1000 + i, admin.toString(),
                            java.time.LocalDateTime.of(2026, 1, 15, 12, 0).plusSeconds(i)}).toList());
            jdbc.update("INSERT IGNORE INTO project_snapshot_import_complete(month_start) VALUES('2026-01-01')");
            String base = "/api/v1/projects/workbench/";
            String range = "?from=2026-01&to=2026-01";
            for (var path : java.util.List.of("dashboard"+range, "dashboard/activities"+range, "recent-activities",
                    "overview", "breakdown", "map?provinceOnly=true", "history?month=2026-01", "trend"+range,
                    "stage-trend"+range, "attribution"+range)) {
                new CockpitRequests(mockMvc, base + path).verify(admin, cityUserId);
            }
            var dashboard = new CockpitRequests(mockMvc, base + "dashboard" + range);
            for (var part : com.pluto.ndi.projects.domain.ProjectDashboardPart.values()) {
                mockMvc.perform(dashboard.request(cityUserId, "广东省").param("part", part.name()))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.data.authorizedProvinces[0]").value("广东省"));
            }
            var events = new CockpitRequests(mockMvc, base + "dashboard/activities" + range);
            mockMvc.perform(events.request(admin, "广东省")).andExpect(jsonPath("$.data[0].projectId").value(inside.toString()));
            mockMvc.perform(events.request(admin, "海南省")).andExpect(jsonPath("$.data").isEmpty());
            mockMvc.perform(events.request(admin)).andExpect(jsonPath("$.data.length()").value(100));
            var attribution = new CockpitRequests(mockMvc, base + "attribution" + range);
            mockMvc.perform(attribution.request(admin, "海南省").param("provinceIds", provinceId.toString()))
                    .andExpect(jsonPath("$.data.projectCount").value(0));
            var recent = new CockpitRequests(mockMvc, base + "recent-activities");
            mockMvc.perform(recent.request(admin, "海南省")).andExpect(jsonPath("$.data").isEmpty());
            mockMvc.perform(recent.request(admin, "广东省")).andExpect(jsonPath("$.data").isArray());
            var overview = new CockpitRequests(mockMvc, base + "overview");
            mockMvc.perform(overview.request(admin, "海南省")).andExpect(jsonPath("$.data.projectCount").value(0));
            mockMvc.perform(overview.request(cityUserId, "广东省")).andExpect(jsonPath("$.data.projectCount").value(1));
            jdbc.update("DELETE FROM identity_user_role WHERE user_id=UUID_TO_BIN(?)", cityUserId.toString());
            mockMvc.perform(dashboard.request(cityUserId, "广东省")).andExpect(status().isForbidden());
        }
    }

    @Nested
    class SearchAndExport extends ProjectSearchAndExportScenarios {}

    @Nested
    class Documents extends ProjectDocumentsScenarios {}

    @Nested
    class Conversion extends ProjectConversionScenarios {}

    @Nested
    class Attribution extends ProjectAttributionScenarios {}

    @Nested
    class Imports extends ProjectImportScenarios {}

    @Nested
    class ImportWizard extends ProjectImportWizardScenarios {}

    @Nested
    class HistoricalTrends extends HistoricalTrendImportScenarios {}

    @Nested
    class MonthlySnapshots extends ProjectMonthlySnapshotScenarios {}

    @Nested
    class Responsibility extends ProjectResponsiblePersonScenarios {}

    @Nested
    class EmptyData extends ZeroDataProjectScenarios {}

    @Nested
    class Allocations extends AllocationScenarios {}
}
