package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pluto.ndi.organization.service.ProvinceCityMatcher;
import com.pluto.ndi.revenue.domain.Revenue;
import com.pluto.ndi.revenue.domain.Revenue.Recognition;
import com.pluto.ndi.revenue.mapper.RevenueMapper;
import com.pluto.ndi.revenue.service.RevenueAnnualOverviewService;
import com.pluto.ndi.revenue.util.RevenueFields;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.testsupport.SharedMySqlIT;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Only the nested scenarios load their Spring configuration and reset application data.
class RevenueIT extends SharedMySqlIT {

    @Nested
    class RecognitionAndReporting extends RevenueScenarios {
        @Test void bothCockpitPathsUseRecognizedProvinceAndExactProducts() throws Exception {
            var gd = UUID.fromString(jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_code='440000'", String.class));
            var local = user("PROVINCE_REPORTER", gd, null);
            var row = source();
            row.put("费用账期", java.time.Year.now(java.time.ZoneId.of("Asia/Shanghai")) + "-01");
            row.put("产品名称", "格物未映射产品");
            jdbc.update("""
                    INSERT INTO digital_product_mapping(id,product_name,target_platform,enabled,created_by,created_at,updated_by,updated_at)
                    VALUES(UUID_TO_BIN(UUID()),'格物未映射产品','工业大数据平台',FALSE,UUID_TO_BIN(?),NOW(),UUID_TO_BIN(?),NOW())
                    """, admin.toString(), admin.toString());
            approve(reviewer, service.create(admin, row),
                    new Recognition(new BigDecimal("1.123456789012345"), "跨省归属", "实施中", gd));
            var year = java.time.Year.now(java.time.ZoneId.of("Asia/Shanghai"));
            var schedule = new CockpitRequests(http, "/api/v1/production/plans/scheduling-overview?from="
                    + year + "-01&to=" + year + "-12");
            http.perform(schedule.request(admin)).andExpect(jsonPath("$.data.recognizedProjects").value(1));
            http.perform(schedule.request(admin, "广东省")).andExpect(jsonPath("$.data.recognizedProjects").value(0))
                    .andExpect(jsonPath("$.data.total.recognized").value("0"));
            for (var root : List.of("entries", "cockpit")) {
                var api = new CockpitRequests(http, "/api/v1/revenue/" + root + "/annual-overview");
                api.verify(admin, local);
                http.perform(api.request(admin).param("year", "2026-01")).andExpect(status().isBadRequest());
                http.perform(api.request(admin).param("year", year.minusYears(1).toString()))
                        .andExpect(jsonPath("$.data.currentMonth").value(12))
                        .andExpect(jsonPath("$.data.total.total").value("0"));
                http.perform(api.request(local)).andExpect(jsonPath("$.data.nationalProvinces.length()").value(31));
                http.perform(api.request(local, "广东省"))
                        .andExpect(jsonPath("$.data.nationalProvinces.length()").value(1))
                        .andExpect(jsonPath("$.data.nationalProvinces[0].products.gewu").value("0.0001123456789012345"))
                        .andExpect(jsonPath("$.data.total.total").value("0.0001123456789012345"));
                http.perform(api.request(admin, "海南省"))
                        .andExpect(jsonPath("$.data.nationalProvinces[0].products.gewu").value("0"));
            }
        }

        @Nested
        class FormalSync extends FormalSyncCases {}
    }

    @Nested
    class BusinessKeys extends RevenueBusinessKeyScenarios {
        @Nested
        class DatabaseIdentity extends DatabaseIdentityCases {}
    }

    @Nested
    class StatusMigration {
        @Test
        void decimalBoundariesMatchJavaAndReplayingLeavesAmountsIntact() throws Exception {
            var db = isolatedDatabase("revenue_status_upgrade");
            var ds = new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
            Flyway.configure().outOfOrder(true).dataSource(ds).target("9").load().migrate();
            var sql = new JdbcTemplate(ds);
            record Boundary(String total, String contract) {}
            var cases = List.of(new Boundary("93.9949999999999999999", "100"),
                    new Boundary("93.995", "100"), new Boundary("94.005", "100"),
                    new Boundary("0.945", "1.01"), new Boundary("0.234", "0.25"),
                    new Boundary("-0.0000000000000000001", null), new Boundary("0", null),
                    new Boundary("0.0000000000000000001", null));
            for (var row : cases) {
                var amount = row.contract() == null ? null : new BigDecimal(row.contract());
                var zero = amount == null ? null : BigDecimal.ZERO;
                sql.update("""
                        INSERT INTO formal_project(id,ref_type,ref_no,source_org,source_province,province_id,
                            unified_name,auto_created,contract_amount,net5g,gewu,big_data,wangwu,revenue_total,
                            created_by,created_at,updated_by,updated_at)
                        SELECT UUID_TO_BIN(UUID()),'CONTRACT',?,'广州','广东',id,'历史',?,?,?,?,?,?,?,
                            UUID_TO_BIN(UUID()),NOW(),UUID_TO_BIN(UUID()),NOW()
                        FROM organization_province WHERE province_code='110000'
                        """, row.total(), amount == null, amount == null ? null : amount.add(BigDecimal.ONE),
                        zero, amount, zero, zero, new BigDecimal(row.total()));
            }
            String amounts = "SELECT ref_no,revenue_total,completion_rate,version_no FROM formal_project ORDER BY id";
            var before = sql.queryForList(amounts);
            Flyway.configure().outOfOrder(true).dataSource(ds).load().migrate();
            for (var row : cases) {
                var expected = com.pluto.ndi.formal.service.FormalRevenueSyncCalculator.resolveRevenueStatus(
                        new BigDecimal(row.total()), row.contract() == null ? null : new BigDecimal(row.contract()));
                assertThat(sql.queryForObject("SELECT revenue_status FROM formal_project WHERE ref_no=?",
                        String.class, row.total())).isEqualTo(expected);
            }
            var script = new org.springframework.core.io.ClassPathResource("db/migration/V202701011019__formal_revenue_status.sql");
            assertThat(sql.update(script.getContentAsString(StandardCharsets.UTF_8))).isZero();
            assertThat(sql.queryForList(amounts)).isEqualTo(before);
        }
    }

    @Nested
    class BusinessKeyMigration {
        @Test
        void upgradePreservesHistoricalJsonAndHashesNamesLikeJava() throws Exception {
            var db = isolatedDatabase("revenue_key_upgrade");
            var dataSource = new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
            Flyway.configure().outOfOrder(true).dataSource(dataSource).target("1").load().migrate();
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
            Flyway.configure().outOfOrder(true).dataSource(dataSource).target("2").load().migrate();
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

    @Nested
    class RegionScopeMigration {
        @Test
        void v4AddsColumnsIndexesStoredRecognizedProvinceAndBackfillsCityIdIdempotently() {
            var db = isolatedDatabase("revenue_region_scope_upgrade");
            var dataSource = new DriverManagerDataSource(db.getJdbcUrl(), db.getUsername(), db.getPassword());
            Flyway.configure().outOfOrder(true).dataSource(dataSource).target("3").load().migrate();
            var jdbc = new JdbcTemplate(dataSource);

            String gdId = jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_name='广东省'", String.class);
            String jsId = jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_name='江苏省'", String.class);
            String gzId = jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(id) FROM organization_city WHERE province_id=UUID_TO_BIN(?) AND city_name='广州市'",
                    String.class, gdId);
            String szId = jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(id) FROM organization_city WHERE province_id=UUID_TO_BIN(?) AND city_name='深圳市'",
                    String.class, gdId);

            record CaseRow(String contractNo, String provinceId, boolean specificOrg, String rawCity,
                           String expectedCityId, String recognitionJson, String expectedRecognizedProvinceId) {}
            var cases = List.of(
                    new CaseRow("M-T1-FULL", gdId, false, "广州市", gzId,
                            "{\"amount\":10,\"reportedProjectName\":\"P1\",\"projectStatus\":\"实施中\",\"integratedProvinceId\":\"" + jsId + "\"}",
                            jsId),
                    new CaseRow("M-T1-SHORT", gdId, false, "深圳", szId,
                            "{\"amount\":10,\"reportedProjectName\":\"P2\",\"projectStatus\":\"实施中\",\"integratedOrganization\":\"数科\"}",
                            null),
                    new CaseRow("M-T2-AFFIX1", gdId, false, "广东联通广州分公司", gzId, null, null),
                    new CaseRow("M-T2-AFFIX2", gdId, false, "中国联通深圳市地市公司", szId, null, null),
                    new CaseRow("M-T3-SUBSTR", gdId, false, "广东省广州市天河政企客户中心", gzId, null, null),
                    new CaseRow("M-NULL-HQ", gdId, false, "省本部", null, null, null),
                    new CaseRow("M-NULL-PROVHQ", gdId, false, "广东省本部", null, null, null),
                    new CaseRow("M-NULL-AMBIG", gdId, false, "广州深圳联合项目部", null, null, null),
                    new CaseRow("M-NULL-XPROV", gdId, false, "南京市", null, null, null),
                    new CaseRow("M-NULL-DASH", gdId, false, "--", null, null, null),
                    new CaseRow("M-NULL-ORG", null, true, "广州市某合作单位", null, null, null));

            for (CaseRow row : cases) {
                jdbc.update("""
                        INSERT INTO revenue_entry(id,province_id,specific_organization,contract_no,clause_no,
                            source_fields,recognition,created_by,created_at,updated_at)
                        VALUES(UUID_TO_BIN(UUID()),UUID_TO_BIN(?),?,?, '1',
                            JSON_OBJECT('费用账期','202612','三化分类','数字化','产品名称','产品A','地市/组织名称',?),
                            CAST(? AS JSON), UUID_TO_BIN(UUID()), NOW(6), NOW(6))
                        """, row.provinceId(), row.specificOrg(), row.contractNo(), row.rawCity(), row.recognitionJson());
            }

            String snapshotSql = "SELECT CAST(source_fields AS CHAR) FROM revenue_entry ORDER BY contract_no";
            var beforeJson = jdbc.queryForList(snapshotSql, String.class);

            Flyway.configure().outOfOrder(true).dataSource(dataSource).target("4").load().migrate();

            assertThat(jdbc.queryForList(snapshotSql, String.class)).containsExactlyElementsOf(beforeJson);
            var indexes = jdbc.queryForList("""
                    SELECT DISTINCT INDEX_NAME FROM information_schema.statistics
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'revenue_entry'
                    """, String.class);
            assertThat(indexes).contains("ix_revenue_province_city_active", "ix_revenue_recognized_province_active");

            var gdCities = jdbc.query(
                    "SELECT BIN_TO_UUID(id), city_name FROM organization_city WHERE province_id=UUID_TO_BIN(?) AND enabled=1",
                    (rs, n) -> new ProvinceCityMatcher.CityCandidate(UUID.fromString(rs.getString(1)), rs.getString(2)),
                    gdId);
            for (CaseRow row : cases) {
                var actualCity = jdbc.queryForObject(
                        "SELECT BIN_TO_UUID(city_id) FROM revenue_entry WHERE contract_no=?", String.class, row.contractNo());
                var actualRecProv = jdbc.queryForObject(
                        "SELECT BIN_TO_UUID(recognized_province_id) FROM revenue_entry WHERE contract_no=?",
                        String.class, row.contractNo());
                assertThat(actualCity).as("city_id for %s (%s)", row.contractNo(), row.rawCity())
                        .isEqualTo(row.expectedCityId());
                assertThat(actualRecProv).as("recognized_province_id for %s", row.contractNo())
                        .isEqualTo(row.expectedRecognizedProvinceId());
                if (!row.specificOrg() && row.provinceId() != null) {
                    var javaMatched = ProvinceCityMatcher.match("广东省", gdCities, row.rawCity())
                            .map(UUID::toString).orElse(null);
                    assertThat(actualCity).as("SQL vs Java parity for %s", row.rawCity()).isEqualTo(javaMatched);
                }
            }

            // 验证 STORED 生成列随 recognition 更新实时同步
            jdbc.update("""
                    UPDATE revenue_entry
                    SET recognition = JSON_SET(recognition, '$.integratedProvinceId', ?)
                    WHERE contract_no = 'M-T1-FULL'
                    """, gdId);
            assertThat(jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(recognized_province_id) FROM revenue_entry WHERE contract_no='M-T1-FULL'",
                    String.class)).isEqualTo(gdId);
        }
    }

    @Nested
    class RegionScope extends RevenueScenarios {
        @Autowired RevenueAnnualOverviewService annualOverview;

        private UUID realProvinceId(String name) {
            return UUID.fromString(jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_name=?", String.class, name));
        }

        private UUID realCityId(UUID provinceId, String name) {
            return UUID.fromString(jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(id) FROM organization_city WHERE province_id=UUID_TO_BIN(?) AND city_name=?",
                    String.class, provinceId.toString(), name));
        }

        private Map<String, String> row(String provName, String cityText) {
            var s = source();
            s.put("省份名称", provName);
            s.put("地市/组织名称", cityText);
            return s;
        }

        private UUID dbCityId(UUID entryId) {
            String raw = jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(city_id) FROM revenue_entry WHERE id=UUID_TO_BIN(?)",
                    String.class, entryId.toString());
            return raw == null ? null : UUID.fromString(raw);
        }

        private UUID dbRecognizedProvinceId(UUID entryId) {
            String raw = jdbc.queryForObject(
                    "SELECT BIN_TO_UUID(recognized_province_id) FROM revenue_entry WHERE id=UUID_TO_BIN(?)",
                    String.class, entryId.toString());
            return raw == null ? null : UUID.fromString(raw);
        }

        @Test
        void cityAndProvinceIsolationCoversReadWriteImportFallbackNoticesAndNationalExceptions() throws Exception {
            UUID gd = realProvinceId("广东省");
            UUID js = realProvinceId("江苏省");
            UUID gz = realCityId(gd, "广州市");
            UUID sz = realCityId(gd, "深圳市");

            UUID gdProvinceUser = user("PROVINCE_REPORTER", gd, null);
            UUID gdDigitalLeader = user("PROVINCE_DIGITAL_LEADER", gd, null);
            UUID jsProvinceUser = user("PROVINCE_REPORTER", js, null);
            UUID gzCityUser = user("CITY_REPORTER", gd, gz);
            UUID szCityUser = user("CITY_REPORTER", gd, sz);
            UUID incompleteCityUser = user("CITY_REPORTER", gd, null);
            UUID jsReviewer = user("INTERFACE_REVIEWER", null, null);
            scope(jsReviewer, js);

            // AC-02: 三级归一化落库 city_id 且保留原始自由文本
            var gzEntry = service.create(admin, row("广东省", "广东联通广州分公司"));
            var szEntry = service.create(admin, row("广东省", "中国联通深圳市地市公司"));
            var hqEntry = service.create(admin, row("广东省", "省本部"));
            var ambigEntry = service.create(admin, row("广东省", "广州深圳联合项目部"));
            var orgEntry = service.create(admin, row("具体组织", "广东专属合作单位"));
            String orgKeyHex = java.util.HexFormat.of().formatHex(
                    com.pluto.ndi.revenue.util.RevenueOrganizationNames.key(orgEntry.source().get("地市/组织名称")));
            organizationAssignments.update(admin, orgKeyHex, gd);
            var jsSourceEntry = service.create(admin, row("江苏省", "南京市"));

            assertThat(dbCityId(gzEntry.id())).isEqualTo(gz);
            assertThat(gzEntry.source().get("地市/组织名称")).isEqualTo("广东联通广州分公司");
            assertThat(dbCityId(szEntry.id())).isEqualTo(sz);
            assertThat(dbCityId(hqEntry.id())).isNull();
            assertThat(dbCityId(ambigEntry.id())).isNull();
            assertThat(dbCityId(orgEntry.id())).isNull();

            // 跨省认定归属：江苏来源记录认定归属广东省 -> recognized_province_id = gd
            jsSourceEntry = service.recognize(admin, jsSourceEntry.id(), jsSourceEntry.version(),
                    new Recognition(new BigDecimal("10000"), "跨省归属项目", "实施中", gd), null);
            assertThat(dbRecognizedProvinceId(jsSourceEntry.id())).isEqualTo(gd);

            // AC-03: 地市角色仅见本省本市记录；缺 cityId 账号恒为空
            var filter = new RevenueMapper.Filter(null, null, null, null, 0, 50);
            assertThat(service.list(gzCityUser, filter).items()).extracting(Revenue.Entry::id)
                    .containsExactly(gzEntry.id());
            assertThat(service.list(szCityUser, filter).items()).extracting(Revenue.Entry::id)
                    .containsExactly(szEntry.id());
            assertThat(service.list(incompleteCityUser, filter).items()).isEmpty();
            assertThat(service.readableEntryIds(gzCityUser,
                    Set.of(gzEntry.id(), szEntry.id(), hqEntry.id(), orgEntry.id(), jsSourceEntry.id())))
                    .containsExactly(gzEntry.id());
            for (UUID forbiddenId : List.of(szEntry.id(), hqEntry.id(), ambigEntry.id(), orgEntry.id(), jsSourceEntry.id())) {
                assertThatThrownBy(() -> service.detail(gzCityUser, forbiddenId))
                        .isInstanceOf(BusinessException.class);
            }
            assertThat(service.exportRows(gzCityUser, filter).items()).extracting(Revenue.Entry::id)
                    .containsExactly(gzEntry.id());

            // AC-05: 省级角色见来源本省 + 具体组织映射本省 + 认定归属本省（含省本部/无地市）；跨省认定归属只读
            assertThat(service.list(gdProvinceUser, filter).items()).extracting(Revenue.Entry::id)
                    .contains(gzEntry.id(), szEntry.id(), hqEntry.id(), ambigEntry.id(), orgEntry.id(), jsSourceEntry.id());
            assertThat(service.list(gdDigitalLeader, filter).items()).extracting(Revenue.Entry::id)
                    .contains(gzEntry.id(), hqEntry.id(), orgEntry.id(), jsSourceEntry.id());
            assertThat(service.detail(gdProvinceUser, jsSourceEntry.id()).id()).isEqualTo(jsSourceEntry.id());
            assertThat(sourceChanges.permissions(gdProvinceUser, jsSourceEntry.id()).canEdit()).isFalse();
            final UUID crossProvinceId = jsSourceEntry.id();
            final long crossProvinceVersion = jsSourceEntry.version();
            final Map<String, String> crossProvinceSource = jsSourceEntry.source();
            assertThatThrownBy(() -> sourceChanges.update(gdProvinceUser, crossProvinceId, crossProvinceVersion,
                    crossProvinceSource, null)).isInstanceOf(BusinessException.class);
            assertThatThrownBy(() -> service.delete(gdProvinceUser, crossProvinceId, crossProvinceVersion))
                    .isInstanceOf(BusinessException.class);
            assertThat(sourceChanges.permissions(jsProvinceUser, crossProvinceId).canEdit()).isTrue();

            // AC-04: 地市角色新增/导入/编辑来源留空或未匹配自由文本自动兜底本市；跨省/具体组织/异市拦截
            jdbc.update("INSERT INTO identity_role_permission_grant(role_code,permission_key,deleted_at) VALUES('CITY_REPORTER','revenue:create',NULL) ON DUPLICATE KEY UPDATE deleted_at=NULL");
            jdbc.update("INSERT INTO identity_role_permission_grant(role_code,permission_key,deleted_at) VALUES('CITY_REPORTER','revenue:import',NULL) ON DUPLICATE KEY UPDATE deleted_at=NULL");
            jdbc.update("INSERT INTO identity_role_permission_grant(role_code,permission_key,deleted_at) VALUES('CITY_REPORTER','revenue:delete',NULL) ON DUPLICATE KEY UPDATE deleted_at=NULL");
            jdbc.update("INSERT INTO identity_role_permission_grant(role_code,permission_key,deleted_at) VALUES('PROVINCE_REPORTER','revenue:create',NULL) ON DUPLICATE KEY UPDATE deleted_at=NULL");

            var gzBlankCreated = service.create(gzCityUser, row("广东省", ""));
            assertThat(dbCityId(gzBlankCreated.id())).isEqualTo(gz);
            assertThat(gzBlankCreated.source().get("地市/组织名称")).isEmpty();
            assertThat(service.detail(gzCityUser, gzBlankCreated.id()).id()).isEqualTo(gzBlankCreated.id());

            var gdBlankCreated = service.create(gdProvinceUser, row("广东省", ""));
            assertThat(dbCityId(gdBlankCreated.id())).isNull();

            // 越权写入拦截 + 导入预检给出可修正错误提示（非 403）
            assertThatThrownBy(() -> service.create(gzCityUser, row("广东省", "深圳市")))
                    .isInstanceOf(BusinessException.class);
            assertThatThrownBy(() -> service.create(gzCityUser, row("江苏省", "")))
                    .isInstanceOf(BusinessException.class);
            assertThatThrownBy(() -> service.create(gzCityUser, row("具体组织", "某单位")))
                    .isInstanceOf(BusinessException.class);
            assertThatThrownBy(() -> service.validateImport(gzCityUser, row("广东省", "深圳市")))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("本省其他地市");
            assertThatThrownBy(() -> service.validateImport(gzCityUser, row("江苏省", "")))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("省份名称修改为本省");
            assertThatThrownBy(() -> service.validateImport(gzCityUser, row("具体组织", "某单位")))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("具体组织");

            // 地市删改校验原记录属于本省本市
            assertThatThrownBy(() -> service.delete(gzCityUser, szEntry.id(), szEntry.version()))
                    .isInstanceOf(BusinessException.class);
            service.delete(gzCityUser, gzBlankCreated.id(), gzBlankCreated.version());

            // AC-06: 多角色并集（接口人[江苏] + 地市[广东广州]）
            assertThat(service.list(jsReviewer, filter).items()).extracting(Revenue.Entry::id)
                    .contains(jsSourceEntry.id());
            jdbc.update("DELETE FROM identity_reviewer_province WHERE reviewer_id=UUID_TO_BIN(?)",
                    jsReviewer.toString());
            UUID dualUser = user("CITY_REPORTER", gd, gz);
            jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),'INTERFACE_REVIEWER')", dualUser.toString());
            scope(dualUser, js);
            assertThat(service.list(dualUser, filter).items()).extracting(Revenue.Entry::id)
                    .contains(gzEntry.id(), jsSourceEntry.id())
                    .doesNotContain(szEntry.id(), hqEntry.id());

            // AC-07: 全国汇总例外（national-summary 与驾驶舱 nationalProvinces）不受行级隔离影响
            http.perform(get("/api/v1/revenue/national-summary").header("X-NDI-Actor-Id", gzCityUser.toString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.nationalProvinces.length()").value(31));
            assertThat(annualOverview.load(gzCityUser).nationalProvinces()).hasSize(31);
            assertThat(annualOverview.load(gdProvinceUser).nationalProvinces()).hasSize(31);

            // AC-08: 编辑地市或变更认定归属省后实时同步生效
            var editedSource = new LinkedHashMap<>(gzEntry.source());
            editedSource.put("地市/组织名称", "深圳市");
            var movedToSz = sourceChanges.update(gdProvinceUser, gzEntry.id(), gzEntry.version(), editedSource, null);
            assertThat(dbCityId(movedToSz.id())).isEqualTo(sz);
            assertThat(service.list(gzCityUser, filter).items()).isEmpty();
            assertThat(service.list(szCityUser, filter).items()).extracting(Revenue.Entry::id)
                    .contains(gzEntry.id(), szEntry.id());

            var reattributed = service.recognize(admin, jsSourceEntry.id(), jsSourceEntry.version(),
                    new Recognition(new BigDecimal("10000"), "跨省归属项目", "实施中", js), null);
            assertThat(dbRecognizedProvinceId(reattributed.id())).isEqualTo(js);
            assertThat(service.list(gdProvinceUser, filter).items()).extracting(Revenue.Entry::id)
                    .doesNotContain(jsSourceEntry.id());
        }
    }
}
