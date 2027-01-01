package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.ApplicationMySqlIT;
import com.pluto.ndi.administration.dto.RegisterDeletion.Selected;

import static org.assertj.core.api.Assertions.*;

import com.pluto.ndi.NdiApplication;
import com.pluto.ndi.identity.dto.ApprovalMode;
import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.identity.dto.ApprovalPolicySaveRequest;
import com.pluto.ndi.identity.dto.ApprovalPolicySnapshot;
import com.pluto.ndi.identity.dto.ApproverTargetType;
import com.pluto.ndi.identity.service.ApprovalPolicyService;
import com.pluto.ndi.identity.service.ReviewerScopeChanged;
import com.pluto.ndi.production.domain.ProductionPlan;
import com.pluto.ndi.production.domain.SchedulingOverview;
import com.pluto.ndi.production.service.ProductionPlanService;
import com.pluto.ndi.production.service.SchedulingOverviewService;
import com.pluto.ndi.revenue.domain.*;
import com.pluto.ndi.revenue.domain.Revenue.*;
import com.pluto.ndi.revenue.mapper.RevenueMapper;
import com.pluto.ndi.revenue.service.*;
import com.pluto.ndi.revenue.util.*;
import com.pluto.ndi.shared.imports.ImportModels.Configuration;
import com.pluto.ndi.shared.web.BusinessException;

import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.*;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.*;

import java.io.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.*;

@org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
@SpringBootTest(classes = NdiApplication.class)
@Testcontainers(disabledWithoutDocker = true)
abstract class RevenueScenarios extends ApplicationMySqlIT {

    @Autowired org.springframework.test.web.servlet.MockMvc http;
    @Autowired com.fasterxml.jackson.databind.ObjectMapper json;
    @Autowired RevenueService service;
    @Autowired RevenueMapper mapper;
    @Autowired RevenueAccessService revenueAccess;
    @Autowired com.pluto.ndi.formal.service.FormalGewuReport gewuContracts;
    @Autowired com.pluto.ndi.identity.service.CockpitProvinces cockpit;
    @Autowired com.pluto.ndi.organization.service.RegionAdcodeCatalog regionAdcodes;
    @Autowired SchedulingOverviewService schedulingOverview;
    @Autowired ProductionPlanService plans;
    @Autowired com.pluto.ndi.revenue.service.RevenueOrganizationService organizationAssignments;
    @Autowired RevenueImportService imports;
    @Autowired com.pluto.ndi.production.service.ProductionImportService productionImports;
    @Autowired JdbcTemplate jdbc;
    @Autowired RevenueSourceService sourceChanges;
    @Autowired ApprovalPolicyService approvalPolicyService;
    UUID province,
            otherProvince,
            city,
            otherCity,
            admin,
            group,
            ds,
            reviewer,
            otherReviewer,
            reporter,
            cityReporter,
            outsider;
    String provinceName;

    @BeforeEach
    void setup() {
        province = province("计收省");
        otherProvince = province("外省");
        provinceName =
                jdbc.queryForObject(
                        "SELECT province_name FROM organization_province WHERE id=UUID_TO_BIN(?)",
                        String.class,
                        province.toString());
        city = city(province);
        otherCity = city(otherProvince);
        admin = user("SYSTEM_ADMIN", null, null);
        group = user("GROUP_REVIEWER", null, null);
        ds = user("DS_TECH", null, null);
        reviewer = user("INTERFACE_REVIEWER", null, null);
        otherReviewer = user("INTERFACE_REVIEWER", null, null);
        scope(reviewer, province);
        scope(otherReviewer, otherProvince);
        reporter = user("PROVINCE_REPORTER", province, null);
        cityReporter = user("CITY_REPORTER", province, city);
        outsider = user("CITY_REPORTER", otherProvince, otherCity);
    }

    UUID province(String label) {
        var id = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO organization_province(id,province_code,province_name,enabled)"
                        + " VALUES(UUID_TO_BIN(?),?,?,TRUE)",
                id.toString(),
                id.toString().replace("-", ""),
                label + id);
        return id;
    }

    UUID city(UUID p) {
        var id = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO organization_city(id,province_id,city_code,city_name,enabled)"
                        + " VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),?,'测试地市',TRUE)",
                id.toString(),
                p.toString(),
                id.toString().replace("-", ""));
        return id;
    }

    UUID user(String role, UUID p, UUID c) {
        var id = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO"
                    + " identity_user_account(id,login_name,display_name,province_id,city_id,enabled)"
                    + " VALUES(UUID_TO_BIN(?),?,'计收验收',UUID_TO_BIN(?),UUID_TO_BIN(?),TRUE)",
                id.toString(),
                "revenue-" + id,
                p == null ? null : p.toString(),
                c == null ? null : c.toString());
        jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),?)", id.toString(), role);
        return id;
    }

    void scope(UUID user, UUID p) {
        jdbc.update(
                "INSERT INTO identity_reviewer_province(reviewer_id,province_id)"
                        + " VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?))",
                user.toString(),
                p.toString());
    }

    Map<String, String> source() {
        var result =
                new LinkedHashMap<>(
                        Map.of(
                                "月账期",
                                "202610",
                                "费用账期",
                                "202609",
                                "省份名称",
                                provinceName,
                                "地市/组织名称",
                                "非行政地市文本",
                                "合同编号",
                                "000" + UUID.randomUUID(),
                                "条款编号",
                                "001",
                                "条款金额",
                                "100.00",
                                RevenueFields.SOURCE_AMOUNT,
                                "10.00",
                                "项目名称",
                                "同名来源项目",
                                "业务号码/项目编号",
                                "000042"));
        result.put("三化分类", "数字化");
        result.put("产品名称", "验收产品");
        result.putIfAbsent("费用账期", "202610");
        result.putIfAbsent("业务号码/项目编号", "000042");
        result.put("自然客户名称", "验收自然客户");
        return result;
    }

    Recognition value(String amount) {
        return new Recognition(new BigDecimal(amount), "通报项目名称", "实施中", province);
    }

    Entry entry() {
        return service.create(admin, source());
    }

    RevenueMapper.Filter filter(String state) {
        return new RevenueMapper.Filter("2026-09", province.toString(), "", state, 0, 100);
    }

    @Test
    void annualCockpitUsesEffectiveIntegratedAttributionAndScopedContractMatching() {
        int year = 2077;
        var fixed = java.time.Clock.fixed(java.time.Instant.parse("2077-06-21T00:00:00Z"), java.time.ZoneOffset.UTC);
        var annualOverview = new RevenueAnnualOverviewService(revenueAccess, mapper, gewuContracts, regionAdcodes, fixed, cockpit);
        String fee = year + "-02";
        String matched = "ANNUAL-" + UUID.randomUUID();
        String other = "ANNUAL-" + UUID.randomUUID();
        var jiangsu = jdbc.queryForObject("SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_code='320000'",
                (row, index) -> UUID.fromString(row.getString(1)));
        addAnnualProject("LEGACY-" + matched, fee, "COLLECTION", "GEWU", "99");
        addFormalProject(matched, year, 10);
        addFormalProject(other, year, 0);
        addFormalProject("YEAR-" + matched, year - 1, 99);
        addFormalProject("DELETED-" + matched, year, 99);
        jdbc.update("UPDATE formal_project SET deleted_at=UTC_TIMESTAMP() WHERE ref_no=?", "DELETED-" + matched);

        var first = annualEntry(matched, fee);
        var approved = approve(reviewer, first, new Recognition(new BigDecimal("120000"), "共同通报名称", "实施中", jiangsu));
        service.recognize(reviewer, first.id(), approved.version(), new Recognition(BigDecimal.ONE, "修改待审", "已上线", province), group);
        approve(reviewer, annualEntry(matched, year + "-03"),
                new Recognition(new BigDecimal("30000"), "共同通报名称", "实施中", jiangsu));
        var pending = annualEntry(matched, year + "-04");
        service.recognize(reviewer, pending.id(), pending.version(), value("999999"), group);
        annualEntry(matched, year + "-05");
        for (String organization : List.of("数科", "数智")) {
            approve(reviewer, annualEntry("ORG-" + UUID.randomUUID(), fee),
                    new Recognition(new BigDecimal("20000"), "组织计收", "实施中", null, organization));
        }
        approve(reviewer, annualEntry("YEAR-" + matched, (year - 1) + "-03"),
                new Recognition(new BigDecimal("999999"), "跨年", "实施中", jiangsu));
        var result = annualOverview.load(admin);
        assertThat(result.total().total()).isEqualByComparingTo("19");
        assertThat(result.months().get(1).money().total()).isEqualByComparingTo("16");
        assertThat(result.months().get(2).money().total()).isEqualByComparingTo("3");
        assertThat(result.coveredProvinces()).isEqualTo(1);
        assertThat(result.gewu().signedCount()).isEqualTo(1);
        assertThat(result.gewu().recognizedCount()).isEqualTo(1);
        assertThat(result.gewu().signedAmount()).isEqualByComparingTo("10");
        assertThat(result.gewu().recognizedAmount()).isEqualByComparingTo("15");
        assertThat(result.gewu().amountGap()).isEqualByComparingTo("-5");
        assertThat(result.gewu().amountGapRate()).isEqualByComparingTo("-50");
        var js = result.regions().stream().filter(row -> row.key().equals(jiangsu.toString())).findFirst().orElseThrow();
        assertThat(js.gewu().signedCount()).isZero();
        assertThat(js.adcode()).isEqualTo("320000");
        assertThat(result.regions().stream().filter(row -> row.organization())).hasSize(2).allSatisfy(row -> {
            assertThat(row.gewu()).isNull();
            assertThat(row.adcode()).isNull();
        });
        var primary = result.regions().stream().filter(row -> row.key().equals(province.toString())).findFirst().orElseThrow();
        assertThat(primary.gewu().signedCount()).isEqualTo(1);
        assertThat(primary.gewu()).isEqualTo(result.gewu());
        assertThat(annualOverview.load(cityReporter).gewu().recognizedCount()).isEqualTo(1);
        var out = annualOverview.load(outsider);
        assertThat(out.total().total()).isZero();
        assertThat(out.gewu().signedCount()).isZero();
        assertThat(annualOverview.load(reviewer).projectScope()).isEqualTo("PROVINCE");

        approve(reviewer, annualEntry(matched, year + "-06"),
                new Recognition(new BigDecimal("20000.123456789012345"), "共同通报名称", "实施中", otherProvince));
        var conflict = annualOverview.load(admin);
        assertThat(conflict.conflicts()).hasSize(1);
        assertThat(conflict.conflicts().getFirst().contract()).isEqualTo(matched);
        assertThat(conflict.gewu().recognizedCount()).isEqualTo(1);
        assertThat(conflict.gewu().recognizedAmount()).isEqualByComparingTo("17.0000123456789012345");
        assertThat(conflict.gewu().amountGap()).isEqualByComparingTo("-7.0000123456789012345");
        assertThat(conflict.conflicts().getFirst().regions()).containsExactlyInAnyOrder("江苏省",
                jdbc.queryForObject("SELECT province_name FROM organization_province WHERE id=UUID_TO_BIN(?)",
                        String.class, otherProvince.toString()));
        assertThat(annualOverview.load(outsider).conflicts()).isEmpty();
        assertThat(annualOverview.load(cityReporter).gewu()).isEqualTo(conflict.gewu());
        assertThat(conflict.regions().stream().mapToLong(row -> row.gewu() == null ? 0 : row.gewu().signedCount()).sum())
                .isEqualTo(1);
    }

    @Test
    void annualEndpointsReturnSyncedGewuAcrossFeeYearsWithoutOtherDigitalProducts() throws Exception {
        int year = java.time.Year.now(java.time.ZoneId.of("Asia/Shanghai")).getValue();
        var ref = "SYNC-" + UUID.randomUUID();
        addFormalProject(ref, year, 1);
        approve(reviewer, annualEntry(ref, (year - 1) + "-11"),
                new Recognition(new BigDecimal("1234.123456789012345"), "格物", "实施中", province));
        var digital = source();
        digital.put("合同编号", ref);
        digital.put("费用账期", year + "-02");
        approve(reviewer, service.create(admin, digital),
                new Recognition(new BigDecimal("10000"), "大数据", "实施中", otherProvince));
        for (var root : List.of("entries", "cockpit")) {
            var response = http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                            .get("/api/v1/revenue/" + root + "/annual-overview")
                            .header("X-NDI-Actor-Id", cityReporter.toString()))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                    .andReturn().getResponse();
            var data = json.readTree(response.getContentAsByteArray()).path("data");
            assertThat(data.at("/gewu/recognizedAmount").textValue()).isEqualTo("0.1234123456789012345");
            assertThat(data.at("/gewu/amountGap").textValue()).isEqualTo("0.8765876543210987655");
            assertThat(data.at("/conflicts/0/contract").textValue()).isEqualTo(ref);
            assertThat(data.path("nationalProvinces").size()).isEqualTo(31);
        }
    }

    private void addFormalProject(String ref, int year, int gewu) {
        jdbc.update("""
                INSERT INTO formal_project(id,ref_type,ref_no,source_org,source_province,province_id,city_id,
                    unified_name,sign_date,contract_amount,net5g,gewu,big_data,wangwu,created_by,created_at,updated_by,updated_at)
                VALUES(UUID_TO_BIN(UUID()),'CONTRACT',?,'测试',?,UUID_TO_BIN(?),UUID_TO_BIN(?),
                    ?,?,100,1,?,0,0,UUID_TO_BIN(?),UTC_TIMESTAMP(),UUID_TO_BIN(?),UTC_TIMESTAMP())
                """, ref, provinceName, province.toString(), city.toString(), ref, year + "-01-01", gewu,
                admin.toString(), admin.toString());
    }

    private Entry annualEntry(String contract, String fee) {
        var fields = source();
        fields.put("合同编号", contract);
        fields.put("产品名称", "格物验收产品");
        fields.put("月账期", fee.substring(0, 4) + "-12");
        fields.put("费用账期", fee);
        return service.create(admin, fields);
    }

    private void addAnnualProject(String contract, String month, String stage, String category, String amount) {
        var id = UUID.randomUUID().toString();
        jdbc.update("""
                INSERT INTO project_project(id,project_code,province_id,city_id,project_name,customer_name,customer_need,
                    total_amount,current_stage_code,city_account_manager_name,version_no,created_by,created_at,updated_by,
                    updated_at,attribution_month,contract_no,construction_content_raw)
                VALUES(UUID_TO_BIN(?),?,UUID_TO_BIN(?),UUID_TO_BIN(?),?,'测试客户','统计验收',100,?,'测试经理',
                    0,UUID_TO_BIN(?),UTC_TIMESTAMP(),UUID_TO_BIN(?),UTC_TIMESTAMP(),?,?,'统计验收')
                """, id, id, province.toString(), city.toString(), id, stage,
                admin.toString(), admin.toString(), month + "-01", contract);
        jdbc.update("""
                INSERT INTO project_category_amount(id,project_id,category_code,expected_amount)
                VALUES(UUID_TO_BIN(UUID()),UUID_TO_BIN(?),?,?)
                """, id, category, new BigDecimal(amount));
    }

    @Test
    void schedulingOverviewUsesFeeMonthsEffectiveRecognitionAndIndependentScopes() {
        // A fixed 31-province view needs actual geographic fixtures; arbitrary synthetic province
        // names are valid for ledger scope tests but cannot identify a map province.
        province = UUID.fromString(jdbc.queryForObject(
                "SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_name='广东省'", String.class));
        otherProvince = UUID.fromString(jdbc.queryForObject(
                "SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_name='浙江省'", String.class));
        city = UUID.fromString(jdbc.queryForObject(
                "SELECT BIN_TO_UUID(id) FROM organization_city WHERE province_id=UUID_TO_BIN(?) ORDER BY city_code LIMIT 1",
                String.class, province.toString()));
        otherCity = UUID.fromString(jdbc.queryForObject(
                "SELECT BIN_TO_UUID(id) FROM organization_city WHERE province_id=UUID_TO_BIN(?) ORDER BY city_code LIMIT 1",
                String.class, otherProvince.toString()));
        provinceName = "广东省";
        scope(reviewer, province);
        scope(otherReviewer, otherProvince);
        cityReporter = user("CITY_REPORTER", province, city);
        String sameName = "跨省同名";
        var plan = plans.create(admin, cockpitPlan(sameName, "2090-01", province, city));
        plans.create(admin, cockpitPlan(sameName, "2090-02", otherProvince, otherCity));
        plans.create(admin, cockpitPlan(sameName, "2090-03", province, city));
        var deleted = plans.create(admin, cockpitPlan("已删除", "2090-01", province, city));
        plans.delete(admin, deleted.id(), deleted.version());
        assertThat(plan.bigDataAmount()).isEqualByComparingTo("1.5");

        String cityName = jdbc.queryForObject(
                "SELECT city_name FROM organization_city WHERE id=UUID_TO_BIN(?)", String.class, city.toString());
        var firstSource = source();
        firstSource.put("月账期", "2090-11");
        firstSource.put("费用账期", "2090-01");
        firstSource.put("省份名称", provinceName);
        firstSource.put("地市/组织名称", cityName);
        firstSource.put(RevenueFields.SOURCE_AMOUNT, "30000");
        firstSource.put("项目名称", sameName + UUID.randomUUID());
        var first = service.create(admin, firstSource);
        var applied = approve(reviewer, first, new Recognition(new BigDecimal("30000"), sameName, "实施中", province));
        service.recognize(reviewer, first.id(), applied.version(), value("100000000"), group);

        String otherName = jdbc.queryForObject("SELECT province_name FROM organization_province WHERE id=UUID_TO_BIN(?)",
                String.class, otherProvince.toString());
        approve(otherReviewer, cockpitRecognition("2090-02", otherName, "60000", sameName),
                new Recognition(new BigDecimal("60000"), sameName, "实施中", otherProvince));
        var noFee = approve(reviewer, cockpitRecognition("2090-01", provinceName, "100000", "历史空费用账期"),
                new Recognition(new BigDecimal("100000"), "历史空费用账期", "实施中", province));
        jdbc.update("""
                UPDATE revenue_entry SET source_fields=JSON_REMOVE(source_fields,'$."费用账期"')
                WHERE id=UUID_TO_BIN(?)
                """, noFee.id().toString());
        approve(reviewer, cockpitRecognition("2090-02", "具体组织", "10000", sameName),
                new Recognition(new BigDecimal("10000"), sameName, "实施中", province));

        var result = schedulingOverview.load(admin, "2090-01", "2090-02");
        assertThat(result.plannedProjects()).isEqualTo(1);
        assertThat(result.recognizedProjects()).isEqualTo(1);
        assertThat(result.total()).isEqualTo(new SchedulingOverview.Amounts("6", "10", "-4", "166.6667"));
        assertThat(result.categories().get(1).amounts().recognized()).isEqualTo("10");
        assertThat(result.categories().get(2).amounts().planned()).isEqualTo("3");
        assertThat(result.months().get(1).recognizedIncrease()).isEqualTo("4");
        assertThat(result.provinces()).hasSize(31);
        assertThat(result.provinces()).extracting(SchedulingOverview.Province::name)
                .startsWith(otherName, provinceName).doesNotContain("具体组织");
        assertThat(result.provinces()).extracting(row -> new BigDecimal(row.total().recognized()))
                .isSortedAccordingTo(java.util.Comparator.reverseOrder());
        assertThat(result.provinces().stream().map(row -> new BigDecimal(row.total().recognized()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)).isEqualByComparingTo("9");
        assertThat(result.total().recognized()).isEqualTo("10"); // unmapped organization remains in the total only
        assertThat(result.provinces().stream().filter(row -> "0".equals(row.total().recognized())).count())
                .isEqualTo(29);

        var scoped = schedulingOverview.load(cityReporter, "2090-01", "2090-02");
        assertThat(scoped.productionScope()).isEqualTo("CITY");
        assertThat(scoped.revenueScope()).isEqualTo("PROVINCE");
        assertThat(scoped.total()).isEqualTo(new SchedulingOverview.Amounts("3", "3", "0", "100"));
        assertThat(scoped.months().get(1).amounts().rate()).isNull();
        assertThat(scoped.months().get(1).recognizedIncrease()).isEqualTo("-3");
        var interfaceView = schedulingOverview.load(reviewer, "2090-01", "2090-02");
        assertThat(interfaceView.total().planned()).isEqualTo("3");
        assertThat(interfaceView.total().recognized()).isEqualTo("4");
        assertThat(schedulingOverview.load(admin, "2090-09", "2090-09").empty()).isTrue();
        assertThatThrownBy(() -> schedulingOverview.load(UUID.randomUUID(), "2090-01", "2090-02"))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> schedulingOverview.load(admin, "2090-02", "2090-01"))
                .isInstanceOf(BusinessException.class);
    }

    private ProductionPlan.Command cockpitPlan(String name, String month, UUID place, UUID district) {
        return new ProductionPlan.Command("统计验收", month, place, district, name, "验收客户", List.of(),
                new BigDecimal("1.5"), null, null, BigDecimal.ONE, new BigDecimal("0.5"),
                null, null, null, null, null);
    }

    private Entry cockpitRecognition(String fee, String place, String amount, String name) {
        var fields = source();
        fields.put("月账期", "2090-11");
        fields.put("费用账期", fee);
        fields.put("省份名称", place);
        fields.put(RevenueFields.SOURCE_AMOUNT, amount);
        fields.put("项目名称", name + UUID.randomUUID());
        return service.create(admin, fields);
    }

    @Test
    void feeMonthControlsLegacyFiltersExportDeletionAndDefaultOrder() throws Exception {
        var row = source();
        row.put("月账期", "202701");
        row.put("费用账期", "202612");
        var december = service.create(admin, row);
        row.put("月账期", "202612");
        row.put("费用账期", "202701");
        var january = service.create(admin, row);
        var legacy = new RevenueMapper.Filter("202612", null, null, null, 0, 10);
        assertThat(service.list(admin, legacy).items()).extracting(Entry::id).containsExactly(december.id());
        assertThat(service.exportRows(admin, legacy).items()).extracting(Entry::month).containsExactly("2027-01");
        var all = new RevenueMapper.Filter(null, null, row.get("合同编号"), null, 0, 10);
        assertThat(service.list(admin, all).items()).extracting(Entry::id).containsExactly(january.id(), december.id());
        jdbc.update("""
                INSERT INTO list_column_configuration(list_id, fixed_fields, sortable_fields)
                VALUES ('REVENUE', JSON_ARRAY(), JSON_ARRAY('month'))
                ON DUPLICATE KEY UPDATE sortable_fields=JSON_ARRAY('month')
                """);
        var manual = new RevenueMapper.Filter(List.of(), List.of(), row.get("合同编号"), List.of(), 0, 10,
                null, List.of(), List.of(), "month", "DESC");
        assertThat(service.list(admin, manual).items()).extracting(Entry::id).containsExactly(december.id(), january.id());
        String query = "month=2026-12";
        var preview = deletion(admin, "preview", query, Map.of(), 200);
        assertThat(preview.path("total").asInt()).isOne();
        deletion(admin, "filtered", query,
                Map.of("token", preview.path("token").asText(), "confirmation", "确认删除"), 200);
        assertThat(service.list(admin, all).items()).extracting(Entry::id).containsExactly(january.id());
    }

    @Test
    void invalidHistoricalFeesNeverContributeToPeriodReports() {
        var row = source();
        row.put("费用账期", "2089-06");
        approve(reviewer, service.create(admin, row), value("10"));
        for (String invalid : List.of("", "2089-00", "2089-13", "2089-0X", "2089-1a")) {
            var entry = approve(reviewer, entry(), value("99"));
            jdbc.update("""
                    UPDATE revenue_entry SET source_fields=JSON_SET(source_fields,'$."费用账期"',?)
                    WHERE id=UUID_TO_BIN(?)
                    """, invalid, entry.id().toString());
        }
        var access = revenueAccess.require(admin);
        assertThat(mapper.annualRecognitions(access, 2089)).hasSize(1);
        assertThat(schedulingOverview.load(admin, "2089-01", "2089-12").total().recognized()).isEqualTo("0.001");
        assertThat(service.dashboard(admin, "2089-01", "2089-12").count()).isOne();
        assertThat(service.dashboard(admin, null, null).amount()).isEqualTo("10");
    }

    @Test
    void dashboardCountsHistoricalUnclassifiedAndOnlyEffectiveRecognition() {
        var source = source();
        source.put("费用账期", "2089-06");
        var legacy = service.create(admin, source);
        var applied = approve(reviewer, legacy, value("12.34"));
        service.recognize(reviewer, legacy.id(), applied.version(), value("99"), group);
        jdbc.update("""
                UPDATE revenue_entry SET source_fields=JSON_REMOVE(source_fields,'$."三化分类"')
                WHERE id=UUID_TO_BIN(?)
                """, legacy.id().toString());
        var unrecognized = source();
        unrecognized.put("费用账期", "2089-06");
        var unassigned = service.create(admin, unrecognized);
        jdbc.update("UPDATE revenue_entry SET province_id=NULL, source_fields=JSON_REMOVE(source_fields, '$.\"省份名称\"') WHERE id=UUID_TO_BIN(?)",
                unassigned.id().toString());
        var national = service.dashboard(admin, "2089-06", "2089-06");
        assertThat(national.count()).isEqualTo(2);
        assertThat(national.amount()).isEqualTo("12.34");
        assertThat(national.categories()).anySatisfy(metric -> {
            assertThat(metric.label()).isEqualTo("未分类");
            assertThat(metric.count()).isEqualTo(1);
            assertThat(metric.amount()).isEqualTo("12.34");
        });
        assertThat(service.dashboard(reporter, "2089-06", "2089-06").count()).isEqualTo(1);
        assertThat(service.dashboard(cityReporter, "2089-06", "2089-06").count()).isZero();
        assertThat(service.dashboard(admin, "2089-07", "2089-07").count()).isZero();

        var invalid = source();
        invalid.remove("三化分类");
        assertThatThrownBy(() -> service.create(admin, invalid)).hasMessageContaining("三化分类必填");
    }

    @Test
    void networkImportAndCategorySummaryEnforceTheSameRules() throws Exception {
        var network = source();
        network.put("三化分类", "网络化");
        assertThatThrownBy(() -> service.create(admin, network)).hasMessageContaining("网络化条目须填写认定金额");
        assertThatThrownBy(() -> service.validateImport(admin, network)).hasMessageContaining("非零");
        var imported = new LinkedHashMap<>(network);
        imported.put("认定金额", "33");
        imported.put(RevenueImport.PROJECT, " ");
        imported.put("对应省分（集成）", provinceName);
        var digital = source();
        digital.put(RevenueImport.AMOUNT, "33");
        digital.put(RevenueImport.PROJECT, "数字化导入即认定");
        digital.put(RevenueImport.STATUS, "已上线");
        digital.put(RevenueImport.PROVINCE, provinceName);
        var intelligent = new LinkedHashMap<>(digital);
        intelligent.put("三化分类", "智能化");
        assertThat(service.validateImport(admin, intelligent).recognition().amount()).isEqualByComparingTo("33");
        var digitalWithoutName = new LinkedHashMap<>(digital);
        digitalWithoutName.remove(RevenueImport.PROJECT);
        var intelligentWithoutName = new LinkedHashMap<>(intelligent);
        intelligentWithoutName.put(RevenueImport.PROJECT, "  ");
        var incomplete = new LinkedHashMap<>(intelligent);
        incomplete.remove(RevenueImport.PROVINCE);
        assertThatThrownBy(() -> service.validateImport(admin, incomplete)).hasMessageContaining("对应省分（集成）必填");
        intelligent.put(RevenueImport.AMOUNT, "0");
        assertThat(service.validateImport(admin, intelligent).recognition()).isNull();
        var mapping = new LinkedHashMap<String, String>();
        imported.keySet().forEach(field -> mapping.put(field, field));
        mapping.put(RevenueImport.STATUS, RevenueImport.STATUS);
        var config = new Configuration("来源数据", 1, mapping);
        var groupFile = imports.upload(group, "混合.xlsx", recognitionWorkbook(imported, digital, digitalWithoutName, intelligentWithoutName), null, null);
        var groupMapping = imports.save(group, groupFile.id(), groupFile.version(), 2, config, null);
        var groupPreview = imports.save(group, groupFile.id(), groupMapping.version(), 3, config, null);
        assertThat(groupPreview.batch().rows().getFirst().status()).isEqualTo("READY");
        assertThat(groupPreview.batch().validRows()).isEqualTo(2);
        assertThat(groupPreview.batch().rows().get(2).errorsJson()).contains("通报项目名称必填");
        assertThat(groupPreview.batch().rows().get(3).errorsJson()).contains("通报项目名称必填");
        assertThatThrownBy(() -> imports.confirm(group, groupPreview.batch().batchId(), List.of(4)))
                .isInstanceOf(BusinessException.class);
        var groupDone = imports.confirm(group, groupPreview.batch().batchId(), List.of(3));
        var digitalEntry = service.detail(group, groupDone.rows().stream().filter(row -> row.recordId() != null).findFirst().orElseThrow().recordId());
        assertThat(digitalEntry.state()).isEqualTo("RECOGNIZED");
        assertThat(digitalEntry.recognition().amount()).isEqualByComparingTo("33");
        assertThat(digitalEntry.recognition().reportedProjectName()).isEqualTo("数字化导入即认定");
        assertThat(digitalEntry.recognition().projectStatus()).isEqualTo("已上线");
        assertThat(digitalEntry.recognition().integratedProvinceId()).isEqualTo(province);

        intelligent.put("业务号码/项目编号","INT-FALLBACK");
        mapping.remove("合同编号");
        var noContract = new Configuration("来源数据", 1, mapping);
        var adminFile = imports.upload(admin, "网络化.xlsx", recognitionWorkbook(imported, digital, intelligent), null, null);
        var adminMapping = imports.save(admin, adminFile.id(), adminFile.version(), 2, noContract, null);
        var adminPreview = imports.save(admin, adminFile.id(), adminMapping.version(), 3, noContract, null);
        assertThat(adminPreview.batch().validRows()).isEqualTo(3);
        var done = imports.confirm(admin, adminPreview.batch().batchId(), List.of(2));
        var entry = service.detail(admin, done.rows().getFirst().recordId());
        assertThat(entry.state()).isEqualTo("RECOGNIZED");
        assertThat(entry.recognition().amount()).isEqualByComparingTo("33");
        assertThat(entry.recognition().reportedProjectName()).isEmpty();
        assertThat(entry.contractNo()).isEmpty();
        imported.put("合同编号", "--");
        var duplicate = service.validateImport(admin, imported).source();
        assertThat(duplicate.contractNo()).isEmpty();
        assertThat(service.duplicate(duplicate)).isFalse();
        assertThat(service.detail(reviewer, entry.id()).canRecognize()).isFalse();
        assertThatThrownBy(() -> service.recognize(reviewer, entry.id(), entry.version(), value("1"), group))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.approvers(reviewer, entry.id())).isInstanceOf(BusinessException.class);
        var list = service.list(reporter, new RevenueMapper.Filter("2026-09", province.toString(),
                "", "RECOGNIZED", 0, 1, null, "网络化"));
        assertThat(list.items()).extracting(Entry::id).containsExactly(entry.id());
        assertThat(list.totalElements()).isEqualTo(1);
        assertThat(list.summary().total()).isEqualTo(1);
        assertThat(list.summary().recognizedAmount()).isEqualByComparingTo("33");
    }

    @Test
    void importsSignedExactAmountsAndKeepsOriginalFailuresAndFeeMonthTotals() throws Exception {
        var offset = source();
        offset.put("三化分类", "网络化");
        offset.put("费用账期", "2097-02");
        offset.put("地市/组织名称", "--");
        offset.put("合同编号", "");
        offset.put("条款金额", "-12.345");
        offset.put(RevenueFields.SOURCE_AMOUNT, "12.345");
        offset.put(RevenueImport.AMOUNT, "-25.005");
        offset.put(RevenueImport.PROVINCE, provinceName);

        var credit = source();
        credit.put("费用账期", "2097-01");
        credit.put("地市/组织名称", "   ");
        credit.put("条款金额", "12.345");
        credit.put(RevenueFields.SOURCE_AMOUNT, "-0.005");
        credit.put(RevenueImport.AMOUNT, "50.005");
        credit.put(RevenueImport.PROJECT, "正向验收");
        credit.put(RevenueImport.PROVINCE, provinceName);
        credit.put(RevenueImport.STATUS,"实施中");

        var mixedOffset = new LinkedHashMap<>(offset);
        mixedOffset.put("费用账期", "2097-01");
        mixedOffset.put("地市/组织名称", "");
        mixedOffset.put(RevenueImport.AMOUNT, "-20.005");

        var unmapped = new LinkedHashMap<>(offset);
        unmapped.put("费用账期", "2097-03");
        unmapped.put(RevenueImport.AMOUNT, "-0.000");
        var unmappedConfig = new LinkedHashMap<String, String>();
        RevenueImport.fields().forEach(field -> unmappedConfig.put(field, field));
        unmappedConfig.remove("地市/组织名称");
        var config = new Configuration("来源数据", 1, unmappedConfig);
        byte[] bytes;
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(recognitionWorkbook(offset, credit, mixedOffset, unmapped)));
                var out = new ByteArrayOutputStream()) {
            var numeric = book.getSheetAt(0).getRow(1);
            numeric.getCell(RevenueFields.FIELDS.indexOf("条款金额")).setCellValue(-12.345);
            numeric.getCell(RevenueFields.FIELDS.indexOf(RevenueFields.SOURCE_AMOUNT)).setCellValue(12.345);
            numeric.getCell(RevenueImport.fields().indexOf(RevenueImport.AMOUNT)).setCellValue(-25.005);
            book.write(out);
            bytes = out.toByteArray();
        }
        var task = imports.upload(admin, "冲减.xlsx", bytes, null, null);
        var mapped = imports.save(admin, task.id(), task.version(), 2, config, null);
        var preview = imports.save(admin, task.id(), mapped.version(), 3, config, null);
        assertThat(preview.batch().validRows()).isEqualTo(3);
        assertThat(preview.batch().rows().get(1).status()).isEqualTo("READY");
        assertThat(preview.batch().rows().get(3).errorsJson()).contains("非零");

        unmappedConfig.put("地市/组织名称", "地市/组织名称");
        config = new Configuration("来源数据", 1, unmappedConfig);
        var remapped = imports.save(admin, task.id(), preview.version(), 2, config, null);
        preview = imports.save(admin, task.id(), remapped.version(), 3, config, null);
        var batch = preview.batch().batchId();
        var revised = imports.revise(admin, batch, 3, 0, Map.of("地市/组织名称", "验收组织"));
        assertThat(revised.validRows()).isEqualTo(3);
        var exported = imports.originalFailedRows(admin, batch);
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(exported))) {
            var sheet = book.getSheetAt(0);
            assertThat(sheet.getLastRowNum()).isEqualTo(1);
            var amountCol = RevenueImport.fields().indexOf(RevenueImport.AMOUNT);
            assertThat(sheet.getRow(1).getCell(amountCol).getStringCellValue()).isEqualTo("-0.000");
            assertThat(sheet.getRow(1).getCell(RevenueImport.fields().size()).getStringCellValue()).contains("非零");
        }
        var done = imports.confirm(admin, batch, List.of(2, 3, 4));
        assertThat(done.importedRows()).isEqualTo(3);
        var negative = service.detail(admin, done.rows().getFirst().recordId());
        assertThat(negative.state()).isEqualTo("RECOGNIZED");
        assertThat(negative.source()).containsEntry("地市/组织名称", "")
                .containsEntry("条款金额", "-12.345").containsEntry(RevenueFields.SOURCE_AMOUNT, "12.345");
        assertThat(negative.recognition().amount()).isEqualByComparingTo("-25.005");
        var positive = service.detail(admin, done.rows().get(1).recordId());
        assertThat(positive.source()).containsEntry("条款金额", "12.345").containsEntry(RevenueFields.SOURCE_AMOUNT, "-0.005");
        assertThat(positive.recognition().amount()).isEqualByComparingTo("50.005");

        var list = service.list(reporter, new RevenueMapper.Filter(null, province.toString(),
                "", "RECOGNIZED", 0, 5, null, "网络化", "2097-02"));
        assertThat(list.summary().recognizedAmount()).isEqualByComparingTo("-25.005");
        assertThat(service.dashboard(admin, "2097-02", "2097-02").amount()).isEqualTo("-25.005");
        var fixed = java.time.Clock.fixed(java.time.Instant.parse("2097-02-06T00:00:00Z"), java.time.ZoneOffset.UTC);
        var annual = new RevenueAnnualOverviewService(revenueAccess, mapper, gewuContracts, regionAdcodes, fixed, cockpit).load(admin);
        assertThat(annual.months().get(0).money().network()).isEqualByComparingTo("-0.0020005");
        assertThat(annual.months().get(0).money().digital()).isEqualByComparingTo("0.0050005");
        assertThat(annual.months().get(0).money().total()).isEqualByComparingTo("0.003");
        assertThat(annual.months().get(1).money().total()).isEqualByComparingTo("-0.0025005");
        assertThat(schedulingOverview.load(admin, "2097-02", "2097-02").total().recognized()).isEqualTo("-0.0025005");

        var invalid = new LinkedHashMap<>(credit);
        invalid.put("地市/组织名称", "验收组织");
        invalid.put(RevenueImport.AMOUNT, "错误金额");
        assertThatThrownBy(() -> service.validateImport(admin, invalid)).hasMessageContaining("认定金额须为有效金额");
        invalid.put(RevenueImport.AMOUNT, "10000000000000000");
        assertThatThrownBy(() -> service.validateImport(admin, invalid)).hasMessageContaining("认定金额超出范围");
        invalid.put(RevenueImport.AMOUNT, "-0.000");
        assertThat(service.validateImport(admin, invalid).recognition()).isNull();
        invalid.put(RevenueImport.AMOUNT, "-0.005");
        assertThat(service.validateImport(admin, invalid).recognition().amount()).isEqualByComparingTo("-0.005");
    }

    @Test
    void creationScopesUniquenessAndMoneyPrecision() {
        var s = source();
        var e = service.create(group, s);
        assertThat(e.month()).isEqualTo("2026-10");
        assertThat(e.feeMonth()).isEqualTo("2026-09");
        assertThat(e.source().get("费用账期")).isEqualTo("2026-09");
        assertThat(e.source().get("业务号码/项目编号")).isEqualTo("000042");
        assertThatThrownBy(() -> service.create(ds, s)).isInstanceOf(BusinessException.class);
        s.put("月账期", "202611");
        assertThatThrownBy(() -> service.create(ds, s)).isInstanceOf(BusinessException.class);
        s.put("产品编码", "另一个产品");
        var otherAccountMonth = service.create(ds, s);
        assertThat(otherAccountMonth.id()).isNotEqualTo(e.id());
        var otherFeeMonth = source();
        otherFeeMonth.put("月账期", "202609");
        otherFeeMonth.put("费用账期", "202610");
        service.create(admin, otherFeeMonth);
        var filter = new RevenueMapper.Filter(null, province.toString(), null, null, 0, 1, null, null, "202609");
        var listed = service.list(admin, filter);
        assertThat(listed.items()).extracting(Entry::id).containsExactly(otherAccountMonth.id());
        assertThat(listed.totalElements()).isEqualTo(2);
        assertThat(listed.totalPages()).isEqualTo(2);
        assertThat(listed.summary().total()).isEqualTo(2);
        for (var actor : List.of(reporter, cityReporter))
            assertThatThrownBy(() -> service.create(actor, source()))
                    .isInstanceOf(BusinessException.class);
        var bad = source();
        bad.put("条款金额", "1.1234567890123456");
        assertThatThrownBy(() -> service.create(admin, bad)).hasMessageContaining("15位小数");
        bad.put("条款金额", "-1");
        assertThatThrownBy(() -> service.create(admin, bad)).isInstanceOf(BusinessException.class);
        bad.put("条款金额", "0");
        bad.put("月账期", "202613");
        assertThatThrownBy(() -> service.create(admin, bad)).hasMessageContaining("账期");
        assertThat(service.detail(reporter, e.id()).id()).isEqualTo(e.id());
        assertThatThrownBy(() -> service.detail(cityReporter, e.id()))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.detail(otherReviewer, e.id()))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.detail(outsider, e.id()))
                .isInstanceOf(BusinessException.class);
        assertThat(service.directRecognition(admin)).isTrue();
        assertThat(service.directRecognition(group)).isTrue();
        assertThat(service.directRecognition(reviewer)).isFalse();
        var exemptApplied = service.recognize(admin, e.id(), e.version(), value("1"), null);
        assertThat(exemptApplied.state()).isEqualTo("RECOGNIZED");
        assertThat(exemptApplied.recognition().amount()).isEqualByComparingTo("1");
    }

    @Test
    void feeMonthParticipatesInUniquenessAndNormalizesHistoricalValues() {
        var source = source();
        var september = service.create(admin, source);
        jdbc.update("""
                UPDATE revenue_entry SET source_fields = JSON_SET(source_fields, '$."费用账期"', '202609')
                WHERE id = UUID_TO_BIN(?)
                """, september.id().toString());
        source.put("费用账期", "2026-09");
        var normalized = service.validate(admin, source);
        assertThat(service.duplicate(normalized)).isTrue();
        assertThatThrownBy(() -> mapper.insert(UUID.randomUUID(), admin, normalized, java.time.Instant.now()))
                .isInstanceOf(org.springframework.dao.DuplicateKeyException.class);
        source.put("费用账期", "2026-08");
        assertThat(service.create(admin, source).id()).isNotEqualTo(september.id());
        source.remove("费用账期");
        assertThatThrownBy(() -> service.create(admin, source)).hasMessageContaining("费用账期必填");
        source.put("费用账期", " -- ");
        assertThatThrownBy(() -> service.create(admin, source)).isInstanceOf(BusinessException.class);
    }

    @Test
    void legacyUnassignedEntriesRemainReadableAndCanBeRecognized() {
        var values = source();
        values.put("月账期", "202611");
        values.put("自然客户名称", "未归属客户-" + UUID.randomUUID());
        var entry = service.create(admin, values);
        jdbc.update("""
                UPDATE revenue_entry SET province_id=NULL, contract_no='', clause_no='',
                  sync_candidate=NULL, sync_fallback=FALSE,
                  source_fields=JSON_REMOVE(source_fields, '$."省份名称"', '$."地市/组织名称"', '$."费用账期"',
                   '$."合同编号"', '$."业务号码/项目编号"', '$."产品名称"')
                WHERE id=UUID_TO_BIN(?)
                """, entry.id().toString());
        var saved = service.detail(admin, entry.id());
        assertThat(saved.provinceId()).isNull();
        assertThat(saved.specificOrganization()).isFalse();
        assertThat(saved.contractNo()).isEmpty();
        var unassigned = new RevenueMapper.Filter(null, "UNASSIGNED", values.get("自然客户名称"), null, 0, 20);
        assertThat(service.list(admin, unassigned).items()).extracting(Entry::id).containsExactly(saved.id());
        assertThat(service.list(reporter, unassigned).items()).isEmpty();
        assertThat(service.detail(reviewer, saved.id()).canRecognize()).isTrue();
        for (var actor : List.of(reporter, cityReporter, outsider))
            assertThatThrownBy(() -> service.detail(actor, saved.id())).isInstanceOf(BusinessException.class);
        assertThat(approve(reviewer, saved, value("5")).recognition().amount()).isEqualByComparingTo("5");
    }

    @Autowired com.pluto.ndi.identity.service.RolePermissionConfigurationService rolePermissions;

    @Test
    void batchDeleteChecksSourceProvinceOfGrantedReviewer() throws Exception {
        var role = rolePermissions.get(admin, "INTERFACE_REVIEWER");
        var keys = new ArrayList<>(role.permissions());
        keys.add("revenue:delete");
        var saved = rolePermissions.replace(admin, role.roleCode(),
                new com.pluto.ndi.identity.dto.RolePermissionChange.Replace(role.version(), keys));
        try {
            jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?), 'GROUP_REVIEWER')",
                    otherReviewer.toString());
            var target = entry();
            assertThat(service.detail(otherReviewer, target.id()).id()).isEqualTo(target.id());
            String body = json.writeValueAsString(Map.of("records", List.of(new Selected(target.id(), target.version()))));
            String path = "/api/v1/record-deletions/REVENUE";
            http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
                            .header("X-NDI-Actor-Id", otherReviewer.toString()).contentType("application/json").content(body))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
            http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
                            .header("X-NDI-Actor-Id", reviewer.toString()).contentType("application/json").content(body))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
        } finally {
            rolePermissions.reset(admin, role.roleCode(),
                    new com.pluto.ndi.identity.dto.RolePermissionChange.Reset(saved.version()));
        }
    }

    @Test
    void mixedDeletionRollsBackAndSingleDeleteKeepsRevenueError() throws Exception {
        var entries = List.of(entry(), entry()).stream().sorted(Comparator.comparing(Entry::id)).toList();
        var first = entries.getFirst();
        var last = entries.getLast();
        var pending = service.recognize(reviewer, last.id(), last.version(), value("20"), group);
        var error = org.junit.jupiter.api.Assertions.assertThrows(BusinessException.class,
                () -> service.delete(admin, pending.id(), pending.version()));
        assertThat(error.errorCode().status().value()).isEqualTo(409);
        assertThat(error.errorCode().code()).isEqualTo("REVENUE_DELETE_PENDING");
        new BatchDeletionChecks(http, json, jdbc, admin).verify("REVENUE",
                new Selected(first.id(), first.version()), new Selected(pending.id(), pending.version()),
                "REVENUE_ENTRY_DELETED", () -> {
                    assertThat(service.detail(admin, first.id()).version()).isEqualTo(first.version());
                    var retained = service.detail(admin, pending.id());
                    assertThat(retained.version()).isEqualTo(pending.version());
                    assertThat(retained.pendingRequestId()).isEqualTo(pending.pendingRequestId());
                });
    }

    @Test
    void policyChangesIsolateInFlightAndSwitchDirectRecognitionAndMultiAccountOrSign() throws Exception {
        var originalPolicy = approvalPolicyService.getSnapshot(admin);
        var crossProvinceApprover1 = user("PROVINCE_REPORTER", otherProvince, null);
        var crossProvinceApprover2 = user("CITY_REPORTER", otherProvince, otherCity);
        try {
            // 1. 发起在途旧单（冻结 ROLE: [GROUP_REVIEWER]），再修改策略不影响旧单审批
            var inFlightEntry = entry();
            var inFlightPending = service.recognize(reviewer, inFlightEntry.id(), inFlightEntry.version(), value("20"), group);
            var inFlightRequest = service.pending(group).stream()
                    .filter(item -> item.id().equals(inFlightPending.pendingRequestId()))
                    .findFirst().orElseThrow();

            // 切换 INTERFACE_REVIEWER 为 EXEMPT：Reference.directRecognition 立即为 true，新操作免审直通
            updatePolicyRule(ApprovalOperationType.REVENUE_RECOGNITION, "INTERFACE_REVIEWER",
                    ApprovalMode.EXEMPT, null, List.of(), List.of());
            http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/revenue/entries/reference-data")
                            .header("X-NDI-Actor-Id", reviewer.toString()))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.data.directRecognition").value(true));
            var exemptEntry = entry();
            var exemptRecognized = service.recognize(reviewer, exemptEntry.id(), exemptEntry.version(), value("33"), null);
            assertThat(exemptRecognized.state()).isEqualTo("RECOGNIZED");
            assertThat(exemptRecognized.recognition().amount()).isEqualByComparingTo("33");
            assertThat(sourceChanges.permissions(reviewer, exemptEntry.id()).approvalRequired()).isFalse();

            // 在途旧单不受新策略影响，原 group 仍可审批通过
            assertThat(service.pending(group)).anyMatch(r -> r.id().equals(inFlightRequest.id()));
            assertThat(service.decide(group, inFlightRequest.id(), inFlightPending.version(),
                    inFlightRequest.version(), "APPROVED", "").recognition().amount())
                    .isEqualByComparingTo("20");

            // 2. 切回 REQUIRED / ACCOUNT 多账号或签 + 跨组织 Scope
            updatePolicyRule(ApprovalOperationType.REVENUE_RECOGNITION, "INTERFACE_REVIEWER",
                    ApprovalMode.REQUIRED, ApproverTargetType.ACCOUNT, List.of(),
                    List.of(crossProvinceApprover1, crossProvinceApprover2));
            http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/revenue/entries/reference-data")
                            .header("X-NDI-Actor-Id", reviewer.toString()))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.data.directRecognition").value(false));

            var orSignEntry = entry();
            var orSignPending = service.recognize(reviewer, orSignEntry.id(), orSignEntry.version(), value("45"), null);
            var req1 = service.pending(crossProvinceApprover1).stream()
                    .filter(r -> r.entryId().equals(orSignEntry.id())).findFirst().orElseThrow();
            var req2 = service.pending(crossProvinceApprover2).stream()
                    .filter(r -> r.entryId().equals(orSignEntry.id())).findFirst().orElseThrow();
            assertThat(req1.id()).isEqualTo(req2.id());
            assertThat(service.counts(crossProvinceApprover2).pending()).isGreaterThanOrEqualTo(1);
            // 第二个跨省账号直接审批通过，更新 approverId 为实际审批人
            var decided = service.decide(crossProvinceApprover2, req2.id(), orSignPending.version(),
                    req2.version(), "APPROVED", "跨省或签通过");
            assertThat(decided.recognition().amount()).isEqualByComparingTo("45");
            assertThat(service.requests(reviewer, orSignEntry.id()).getFirst().approverId())
                    .isEqualTo(crossProvinceApprover2);
            assertThat(service.pending(crossProvinceApprover1)).noneMatch(r -> r.id().equals(req1.id()));

            // 3. 存量在途单（approver_policy_json IS NULL）沿用原 approver_id
            var legacyEntry = entry();
            var legacyPending = service.recognize(reviewer, legacyEntry.id(), legacyEntry.version(), value("12"), crossProvinceApprover1);
            var legacyReq = service.pending(crossProvinceApprover1).stream()
                    .filter(r -> r.entryId().equals(legacyEntry.id())).findFirst().orElseThrow();
            jdbc.update("UPDATE revenue_recognition_request SET approver_policy_json = NULL WHERE id = UUID_TO_BIN(?)",
                    legacyReq.id().toString());
            assertThat(service.pending(crossProvinceApprover2)).noneMatch(r -> r.id().equals(legacyReq.id()));
            assertThat(service.decide(crossProvinceApprover1, legacyReq.id(), legacyPending.version(),
                    legacyReq.version(), "APPROVED", "").recognition().amount())
                    .isEqualByComparingTo("12");
        } finally {
            restorePolicy(originalPolicy);
        }
    }

    private void updatePolicyRule(
            ApprovalOperationType opType, String initiatorRole, ApprovalMode mode,
            ApproverTargetType targetType, List<String> roleCodes, List<UUID> accountIds) {
        var current = approvalPolicyService.getSnapshot(admin);
        var rules = current.rules().stream()
                .map(r -> r.operationType() == opType && r.initiatorRoleCode().equals(initiatorRole)
                        ? new ApprovalPolicySaveRequest.RuleInput(opType, initiatorRole, mode, targetType, roleCodes, accountIds)
                        : new ApprovalPolicySaveRequest.RuleInput(r.operationType(), r.initiatorRoleCode(), r.mode(),
                                r.targetType(), r.targetRoleCodes(), r.targetAccountIds()))
                .toList();
        approvalPolicyService.savePolicies(admin, new ApprovalPolicySaveRequest(current.version(), rules));
    }

    private void restorePolicy(ApprovalPolicySnapshot snapshot) {
        var current = approvalPolicyService.getSnapshot(admin);
        var rules = snapshot.rules().stream()
                .map(r -> new ApprovalPolicySaveRequest.RuleInput(r.operationType(), r.initiatorRoleCode(), r.mode(),
                        r.targetType(), r.targetRoleCodes(), r.targetAccountIds()))
                .toList();
        approvalPolicyService.savePolicies(admin, new ApprovalPolicySaveRequest(current.version(), rules));
    }

    Entry approve(UUID actor, Entry entry, Recognition value) {
        var pending = service.recognize(actor, entry.id(), entry.version(), value, group);
        var request = service.pending(group).stream()
                .filter(item -> item.id().equals(pending.pendingRequestId())).findFirst().orElseThrow();
        return service.decide(group, request.id(), pending.version(), request.version(), "APPROVED", "");
    }

    @Test
    void approvalKeepsOldResultAndRejectWithdrawDoNotChangeTotals() {
        var e = entry();
        for (var actor : List.of(reporter, cityReporter, otherReviewer)) {
            assertThatThrownBy(() -> service.approvers(actor, e.id())).isInstanceOf(BusinessException.class);
            assertThatThrownBy(() -> service.recognize(actor, e.id(), e.version(), value("180"), group))
                    .isInstanceOf(BusinessException.class);
        }
        assertThat(service.approvers(admin, e.id())).isEmpty();
        assertThat(service.approvers(group, e.id())).isEmpty();
        var unassignedGroup = user("GROUP_REVIEWER", null, null);
        var pending = service.recognize(reviewer, e.id(), 0, value("180"), group);
        assertThat(pending.state()).isEqualTo("PENDING");
        assertThat(pending.recognition()).isNull();
        assertThat(service.list(reporter, filter("")).summary().recognizedAmount()).isEqualByComparingTo("0");
        var r = service.pending(group).getFirst();
        assertThat(r.approverId()).isEqualTo(group);
        assertThat(service.counts(group).pending()).isEqualTo(1);
        assertThat(service.pending(unassignedGroup)).isEmpty();
        for (var actor : List.of(reviewer, unassignedGroup, admin)) {
            assertThatThrownBy(() -> service.decide(actor, r.id(), pending.version(), r.version(), "APPROVED", ""))
                    .isInstanceOf(BusinessException.class);
        }
        assertThatThrownBy(() -> service.recognize(reviewer, e.id(), pending.version(), value("2"), group))
                .isInstanceOf(BusinessException.class);
        var approved = service.decide(group, r.id(), pending.version(), r.version(), "APPROVED", "");
        assertThat(approved.recognition().amount()).isEqualByComparingTo("180");
        var change = service.recognize(reviewer, e.id(), approved.version(), value("90"), group);
        assertThat(change.state()).isEqualTo("CHANGE_PENDING");
        assertThat(change.recognition().amount()).isEqualByComparingTo("180");
        var request = service.pending(group).getFirst();
        assertThatThrownBy(() -> service.decide(group, request.id(), change.version(), request.version(), "REJECTED", ""))
                .hasMessageContaining("意见");
        var rejected = service.decide(group, request.id(), change.version(), request.version(), "REJECTED", "金额需核对");
        assertThat(rejected.recognition().amount()).isEqualByComparingTo("180");
        var next = service.recognize(reviewer, e.id(), rejected.version(), value("1"), group);
        var withdrawal = service.pending(group).getFirst();
        var withdrawn = service.decide(reviewer, withdrawal.id(), next.version(), withdrawal.version(), "WITHDRAWN", "");
        assertThat(withdrawn.recognition().amount()).isEqualByComparingTo("180");
        var applied = approve(reviewer, withdrawn, value("0.01"));
        assertThat(applied.recognition().amount()).isEqualByComparingTo("0.01");
        assertThat(service.history(reporter, e.id())).hasSize(2);
        assertThat(service.list(reporter, filter("")).summary().recognizedAmount()).isEqualByComparingTo("0.01");
        var notice = service.notices(reviewer).getFirst();
        service.read(reviewer, notice.id());
        assertThat(service.notices(reviewer)).anySatisfy(item -> {
            assertThat(item.id()).isEqualTo(notice.id());
            assertThat(item.readAt()).isNotNull();
        });
    }

    @Test
    void organizationRecognitionRequiresGroupReviewAndRemainsOutsideProvinceScope() {
        var s = source();
        s.put("省份名称", "--");
        s.put("地市/组织名称", "具体组织全称");
        s.put("三化分类", "智能化");
        var entry = service.create(admin, s);
        assertThat(entry.specificOrganization()).isTrue();
        assertThat(entry.provinceId()).isNull();
        assertThatThrownBy(() -> service.detail(reporter, entry.id())).isInstanceOf(BusinessException.class);
        var value = new Recognition(new BigDecimal("101"), "组织计收", "已交付", province);
        var saved = approve(otherReviewer, entry, value);
        assertThat(saved.recognition().amount()).isEqualByComparingTo("101");
        assertThat(service.requests(otherReviewer, entry.id())).hasSize(1);
        assertThatThrownBy(() -> service.detail(cityReporter, entry.id())).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.recognize(reviewer, entry.id(), saved.version(), value("1.1234567890123456"), group))
                .hasMessageContaining("15位小数");
    }

    @Test
    void organizationAssignmentFollowsExactNormalizedNameWithoutChangingSourceOrRecognition() {
        var hubei = jdbc.queryForObject("""
                SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_code='420000'
                """, (row, index) -> UUID.fromString(row.getString(1)));
        var hubeiLeader = user("PROVINCE_REPORTER", hubei, null);
        var hubeiCity = user("CITY_REPORTER", hubei, city(hubei));
        scope(reviewer, hubei);
        var values = source();
        values.put("省份名称", "具体组织");
        values.put("地市/组织名称", "联通（湖北）产业互联网有限公司");
        var item = service.create(admin, values);
        var approved = approve(reviewer, item, new Recognition(new BigDecimal("15"), "组织计收", "已交付", otherProvince));
        var key = organizationAssignments.list(admin).stream().filter(row -> row.name().equals(values.get("地市/组织名称")))
                .findFirst().orElseThrow().key();
        assertThatThrownBy(() -> organizationAssignments.list(reporter)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> organizationAssignments.update(reviewer, key, province)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.detail(hubeiLeader, item.id())).isInstanceOf(BusinessException.class);
        organizationAssignments.update(admin, key, hubei);

        var later = source();
        later.put("省份名称", "--");
        later.put("地市/组织名称", "　联通(湖北)产业互联网有限公司  ");
        var future = service.importEntry(admin, later);
        var distinct = source();
        distinct.put("省份名称", "具体组织");
        distinct.put("地市/组织名称", "联通(湖北)产业互联网有限公司分部");
        var different = service.create(admin, distinct);
        var filter = new RevenueMapper.Filter(null, hubei.toString(), "", "", 0, 20, "产业互联网");
        for (var actor : List.of(hubeiLeader, reviewer, admin)) {
            var listing = service.list(actor, filter);
            assertThat(listing.items()).extracting(Entry::id).containsExactlyInAnyOrder(item.id(), future.id());
            assertThat(listing.totalElements()).isEqualTo(2);
            assertThat(listing.summary().recognizedAmount()).isEqualByComparingTo("15");
        }
        assertThat(service.detail(hubeiLeader, item.id()).source()).containsEntry("省份名称", "具体组织");
        assertThat(service.detail(hubeiLeader, item.id()).recognition()).isEqualTo(approved.recognition());
        assertThat(service.detail(hubeiLeader, item.id()).canRecognize()).isFalse();
        assertThatThrownBy(() -> service.detail(hubeiCity, item.id())).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.detail(hubeiLeader, different.id())).isInstanceOf(BusinessException.class);
        organizationAssignments.update(admin, key, otherProvince);
        assertThat(service.list(reviewer, filter).totalElements()).isZero();
        assertThatThrownBy(() -> service.detail(hubeiLeader, item.id())).isInstanceOf(BusinessException.class);
        var otherLeader = user("PROVINCE_REPORTER", otherProvince, null);
        assertThat(service.detail(otherLeader, item.id()).id()).isEqualTo(item.id());
        assertThat(service.detail(otherLeader, future.id()).id()).isEqualTo(future.id());
        organizationAssignments.update(admin, key, null);
        // 未认定的具体组织记录在解除组织指派后不再对 otherLeader 可见；已认定归属 otherProvince 的 item 仍按认定归属省保持只读可见
        assertThatThrownBy(() -> service.detail(otherLeader, future.id())).isInstanceOf(BusinessException.class);
        assertThat(service.detail(otherLeader, item.id()).id()).isEqualTo(item.id());
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event
                WHERE event_type='REVENUE_ORGANIZATION_PROVINCE_CHANGED' AND actor_id=UUID_TO_BIN(?)
                """, Integer.class, admin.toString())).isEqualTo(3);
    }

    @Test
    void interfaceReadsAndProcessesOnlyItsSourceScopeEvenWithAnIndependentNationalRole() {
        var standard = entry();
        var foreign = source();
        foreign.put("省份名称", jdbc.queryForObject(
                "SELECT province_name FROM organization_province WHERE id=UUID_TO_BIN(?)",
                String.class, otherProvince.toString()));
        foreign.put("费用账期", "2087-02");
        var foreignEntry = service.create(admin, foreign);
        assertThat(service.detail(reviewer, standard.id()).canRecognize()).isTrue();
        assertThatThrownBy(() -> service.detail(reviewer, foreignEntry.id())).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.approvers(reviewer, foreignEntry.id(), foreignEntry.version()))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.recognize(reviewer, foreignEntry.id(), foreignEntry.version(), value("1"), group))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.approvers(reviewer, standard.id(), standard.version() + 1))
                .isInstanceOf(BusinessException.class);
        assertThat(service.approvers(reviewer, standard.id(), standard.version())).anyMatch(user -> user.id().equals(group));

        var org = source();
        org.put("省份名称", "具体组织");
        org.put("地市/组织名称", "范围验收 " + UUID.randomUUID());
        org.put("费用账期", "2087-01");
        var orgEntry = service.create(admin, org);
        assertThat(service.detail(reviewer, orgEntry.id()).canRecognize()).isTrue();
        approve(reviewer, orgEntry, value("5"));
        var key = organizationAssignments.list(admin).stream().filter(row -> row.name().equals(org.get("地市/组织名称")))
                .findFirst().orElseThrow().key();

        var filter = new RevenueMapper.Filter(List.of(), List.of("ORGANIZATION", otherProvince.toString()), "",
                List.of("RECOGNIZED", "UNRECOGNIZED"), 0, 20, "", List.of("数字化", "智能化"), List.of("208701", "2087-02"));
        assertThat(service.list(reviewer, filter).items()).extracting(Entry::id).containsExactly(orgEntry.id());
        assertThat(service.list(reviewer, filter).summary().recognizedAmount()).isEqualByComparingTo("5");
        assertThat(service.notices(reviewer)).anyMatch(notice -> notice.entryId().equals(orgEntry.id()));

        organizationAssignments.update(admin, key, otherProvince);
        assertThat(service.list(reviewer, filter).totalElements()).isZero();
        assertThat(service.list(otherReviewer, filter).items()).extracting(Entry::id)
                .containsExactlyInAnyOrder(orgEntry.id(), foreignEntry.id());
        assertThat(service.notices(reviewer)).noneMatch(notice -> notice.entryId().equals(orgEntry.id()));
        assertThatThrownBy(() -> service.history(reviewer, orgEntry.id())).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.requests(reviewer, orgEntry.id())).isInstanceOf(BusinessException.class);

        jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),'DS_INTELLIGENCE')", reviewer.toString());
        assertThat(service.detail(reviewer, orgEntry.id()).canRecognize()).isFalse();
        assertThat(service.detail(reviewer, foreignEntry.id()).canRecognize()).isFalse();
        organizationAssignments.update(admin, key, null);
        assertThat(service.detail(reviewer, orgEntry.id()).canRecognize()).isTrue();
    }

    @Test
    void sameRoleRevenueSelfApprovalThroughHttpKeepsLiveScopeAndPermissionChecks() throws Exception {
        var originalPolicy = approvalPolicyService.getSnapshot(admin);
        try {
            updatePolicyRule(ApprovalOperationType.REVENUE_RECOGNITION, "INTERFACE_REVIEWER",
                    ApprovalMode.REQUIRED, ApproverTargetType.ROLE, List.of("INTERFACE_REVIEWER"), List.of());
            var e = entry();
            var root = "/api/v1/revenue/entries";
            http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(root + "/{id}/recognition-approvers", e.id())
                            .header("X-NDI-Actor-Id", reviewer.toString()))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath(
                            "$.data[?(@.id == '%s')]".formatted(reviewer)).isNotEmpty());
            var response = http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(root + "/{id}/recognition", e.id())
                            .header("X-NDI-Actor-Id", reviewer.toString()).contentType("application/json")
                            .content(json.writeValueAsString(Map.of("version", e.version(), "recognition", value("7"), "approverId", reviewer))))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                    .andReturn().getResponse().getContentAsString();
            var pending = json.readTree(response).path("data");
            var request = service.pending(reviewer).stream().filter(r -> r.entryId().equals(e.id())).findFirst().orElseThrow();
            assertThat(service.counts(reviewer).pending()).isEqualTo(1);
            jdbc.update("DELETE FROM identity_reviewer_province WHERE reviewer_id=UUID_TO_BIN(?)", reviewer.toString());
            assertThat(service.pending(reviewer)).isEmpty();
            assertThatThrownBy(() -> service.decide(reviewer, request.id(), pending.path("version").asLong(),
                    request.version(), "APPROVED", "")).isInstanceOf(BusinessException.class);
            scope(reviewer, province);
            http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(root + "/requests/{id}/decision", request.id())
                            .header("X-NDI-Actor-Id", reviewer.toString()).contentType("application/json")
                            .content(json.writeValueAsString(Map.of("entryVersion", pending.path("version").asLong(),
                                    "requestVersion", request.version(), "decision", "APPROVED", "opinion", ""))))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
            assertThat(service.detail(reviewer, e.id()).recognition().amount()).isEqualByComparingTo("7");
            assertThat(service.pending(reviewer)).noneMatch(r -> r.id().equals(request.id()));
            assertThat(service.counts(reviewer).pending()).isZero();
            var recognized = service.detail(reviewer, e.id());
            assertThat(sourceChanges.permissions(reviewer, e.id()).approvers())
                    .anyMatch(candidate -> candidate.id().equals(reviewer));
            var proposed = new LinkedHashMap<>(recognized.source());
            proposed.put("项目名称", "本人审核来源修改");
            var sourcePending = sourceChanges.update(reviewer, e.id(), recognized.version(), proposed, reviewer);
            var sourceRequest = service.pending(reviewer).stream().filter(r -> r.entryId().equals(e.id()))
                    .findFirst().orElseThrow();
            var sourceApproved = service.decide(reviewer, sourceRequest.id(), sourcePending.version(),
                    sourceRequest.version(), "APPROVED", "");
            assertThat(sourceApproved.source()).containsEntry("项目名称", "本人审核来源修改");
            assertThat(sourceApproved.recognition()).isEqualTo(recognized.recognition());
        } finally {
            restorePolicy(originalPolicy);
        }
    }

    @Test
    void disabledApproverIsIneligibleAndSelfApprovalRequiresLivePermission() {
        var originalPolicy = approvalPolicyService.getSnapshot(admin);
        try {
            var entry = entry();
            jdbc.update("UPDATE identity_user_account SET enabled=FALSE WHERE id=UUID_TO_BIN(?)", group.toString());
            assertThat(service.approvers(reviewer, entry.id())).noneMatch(item -> item.id().equals(group));
            assertThatThrownBy(() -> service.recognize(reviewer, entry.id(), 0, value("1"), group))
                    .hasMessageContaining("具备审批权限");
            jdbc.update("UPDATE identity_user_account SET enabled=TRUE WHERE id=UUID_TO_BIN(?)", group.toString());
            updatePolicyRule(ApprovalOperationType.REVENUE_RECOGNITION, "INTERFACE_REVIEWER",
                    ApprovalMode.REQUIRED, ApproverTargetType.ROLE, List.of("GROUP_REVIEWER", "INTERFACE_REVIEWER"), List.of());
            assertThat(service.approvers(reviewer, entry.id())).anyMatch(item -> item.id().equals(reviewer));
            var selfPending = service.recognize(reviewer, entry.id(), 0, value("1"), reviewer);
            var selfRequest = service.pending(reviewer).stream().filter(item -> item.entryId().equals(entry.id()))
                    .findFirst().orElseThrow();
            service.decide(reviewer, selfRequest.id(), selfPending.version(), selfRequest.version(), "APPROVED", "");
            assertThat(service.pending(reviewer)).noneMatch(item -> item.id().equals(selfRequest.id()));
            assertThat(service.detail(reviewer, entry.id()).recognition().amount()).isEqualByComparingTo("1");
            var nextEntry = entry();
            assertThat(service.approvers(reviewer, entry.id())).anyMatch(item -> item.id().equals(group));
            var pending = service.recognize(reviewer, nextEntry.id(), 0, value("1"), group);
            var request = service.pending(group).stream().filter(item -> item.entryId().equals(nextEntry.id())).findFirst().orElseThrow();
            jdbc.update("DELETE FROM identity_user_role WHERE user_id=UUID_TO_BIN(?) AND role_code='GROUP_REVIEWER'",
                    group.toString());
            assertThatThrownBy(() -> service.decide(group, request.id(), pending.version(), request.version(), "APPROVED", ""))
                    .isInstanceOf(BusinessException.class);
        } finally {
            restorePolicy(originalPolicy);
        }
    }

    @Test
    void concurrentWritesAndSubmissionsHaveOnlyOneWinner() throws Exception {
        var s = source();
        var pool = Executors.newFixedThreadPool(2);
        try {
            var ready = new CountDownLatch(2);
            var start = new CountDownLatch(1);
            var futures = new ArrayList<Future<Boolean>>();
            for (int i = 0; i < 2; i++)
                futures.add(
                        pool.submit(
                                () -> {
                                    ready.countDown();
                                    start.await();
                                    try {
                                        service.create(admin, s);
                                        return true;
                                    } catch (BusinessException e) {
                                        return false;
                                    }
                                }));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            assertThat(
                            futures.get(0).get(10, TimeUnit.SECONDS)
                                    ^ futures.get(1).get(10, TimeUnit.SECONDS))
                    .isTrue();
            var e = entry();
            var gate = new CountDownLatch(1);
            var submits = new ArrayList<Future<Boolean>>();
            for (var actor : List.of(reviewer, reviewer))
                submits.add(
                        pool.submit(
                                () -> {
                                    gate.await();
                                    try {
                                        service.recognize(actor, e.id(), 0, value("1"), group);
                                        return true;
                                    } catch (BusinessException ex) {
                                        return false;
                                    }
                                }));
            gate.countDown();
            assertThat(
                            submits.get(0).get(10, TimeUnit.SECONDS)
                                    ^ submits.get(1).get(10, TimeUnit.SECONDS))
                    .isTrue();
            assertThat(service.requests(reviewer, e.id())).hasSize(1);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void positiveRecognitionWorksWithZeroSourceAndRejectsNonpositiveAmounts() {
        var s = source();
        s.put("条款金额", "0");
        s.put(RevenueFields.SOURCE_AMOUNT, "0");
        var e = service.create(admin, s);
        for (var invalidAmount : List.of("0", "-1")) {
            assertThatThrownBy(() -> service.recognize(reviewer, e.id(), 0, value(invalidAmount), group))
                    .hasMessageContaining("认定金额须大于零");
        }
        var recognized = approve(reviewer, e, value("0.01"));
        assertThat(recognized.recognition().amount()).isEqualByComparingTo("0.01");
        var missing = source();
        missing.put(RevenueFields.SOURCE_AMOUNT, "--");
        assertThat(service.create(admin, missing).sourceAmount()).isNull();
        var injected = source();
        injected.put("认定金额", "50");
        assertThatThrownBy(() -> service.create(admin, injected)).hasMessageContaining("来源字段");
        assertThat(service.requestPage(outsider, "history", 0, 20).items()).isEmpty();
    }

    @Test
    void moduleTasksNeverOverwriteAnotherModulesTaskForSameActor() throws Exception {
        var bytes = workbook(List.of(source()), false);
        var revenue = imports.upload(admin, "计收.xlsx", bytes, null, null);
        var production = productionImports.upload(admin, "排产.xlsx", bytes, null, null);
        assertThat(production.id()).isNotEqualTo(revenue.id());
        assertThat(imports.current(admin).id()).isEqualTo(revenue.id());
        productionImports.discard(admin, production.id(), production.version());
        assertThat(imports.current(admin).id()).isEqualTo(revenue.id());
        imports.discard(admin, revenue.id(), revenue.version());
        assertThat(imports.current(admin)).isNull();
        assertThat(productionImports.current(admin)).isNull();
    }

    @SafeVarargs
    private final byte[] recognitionWorkbook(Map<String, String>... rows) throws Exception {
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(workbook(List.of(rows), false)));
                var out = new ByteArrayOutputStream()) {
            var sheet = book.getSheetAt(0);
            var header = sheet.getRow(0);
            for (var field : List.of(RevenueImport.AMOUNT, RevenueImport.PROJECT, RevenueImport.STATUS, RevenueImport.PROVINCE)) {
                int column = header.getLastCellNum();
                header.createCell(column).setCellValue(field);
                for (int i = 0; i < rows.length; i++)
                    sheet.getRow(i + 1).createCell(column).setCellValue(rows[i].getOrDefault(field, ""));
            }
            book.write(out);
            return out.toByteArray();
        }
    }

    byte[] workbook(List<Map<String, String>> rows, boolean numeric) throws Exception {
        try (var wb = new XSSFWorkbook();
                var out = new ByteArrayOutputStream()) {
            var sheet = wb.createSheet("来源数据");
            var header = sheet.createRow(0);
            for (int i = 0; i < RevenueFields.FIELDS.size(); i++)
                header.createCell(i).setCellValue(RevenueFields.FIELDS.get(i));
            for (int r = 0; r < rows.size(); r++) {
                var row = sheet.createRow(r + 1);
                for (int c = 0; c < RevenueFields.FIELDS.size(); c++) {
                    var field = RevenueFields.FIELDS.get(c);
                    row.createCell(c).setCellValue(rows.get(r).getOrDefault(field, ""));
                }
            }
            if (numeric) {
                var row = sheet.getRow(1);
                var date = row.getCell(RevenueFields.FIELDS.indexOf("审签日期"));
                date.setCellValue(LocalDate.of(2026, 10, 1));
                var style = wb.createCellStyle();
                style.setDataFormat(wb.createDataFormat().getFormat("yyyy/m/d"));
                date.setCellStyle(style);
                var id = row.getCell(RevenueFields.FIELDS.indexOf("业务号码/项目编号"));
                id.setCellValue(42);
                var text = wb.createCellStyle();
                text.setDataFormat(wb.createDataFormat().getFormat("000000"));
                id.setCellStyle(text);
            }
            sheet.createRow(rows.size() + 1);
            wb.write(out);
            return out.toByteArray();
        }
    }

    @Test
    void importsAdministrativeNamesWithoutTheirSuffixes() {
        for (var names : List.of(
                List.of("广东", "广州", "广东省", "广州市"),
                List.of("上海", "上海", "上海市", "上海市"),
                List.of("内蒙古", "呼和浩特", "内蒙古自治区", "呼和浩特市"))) {
            var values = source();
            values.put("省份名称", names.get(0));
            values.put("地市/组织名称", names.get(1));
            values.put("三化分类", "网络化");
            values.put(RevenueImport.AMOUNT, "20");
            values.put(RevenueImport.PROJECT, "通报项目");
            values.put(RevenueImport.STATUS,"实施中");
            values.put(RevenueImport.PROVINCE, "内蒙古");
            var record = service.importEntry(admin, values);
            assertThat(record.source()).containsEntry("省份名称", names.get(2))
                    .containsEntry("地市/组织名称", names.get(3));
            assertThat(record.recognition().integratedProvinceId()).isEqualTo(
                    jdbc.queryForObject("SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_code='150000'",
                            (rs, row) -> UUID.fromString(rs.getString(1))));
            assertThat(record.recognition().projectStatus()).isEqualTo("实施中");
        }
        var organization = source();
        organization.put("省份名称", "广东");
        organization.put("地市/组织名称", "测试公司");
        assertThat(service.importEntry(admin, organization).source())
                .containsEntry("地市/组织名称", "测试公司");
    }

    @Test
    void invalidFeeMonthDoesNotRollbackPreviewOrRowRepair() throws Exception {
        var valid = source();
        var invalid = new LinkedHashMap<>(valid);
        invalid.put("合同编号", UUID.randomUUID().toString());
        invalid.put("费用账期", "无效账期");
        var task = imports.upload(admin, "账期校验.xlsx", workbook(List.of(valid, invalid), false), null, null);
        var mapping = new LinkedHashMap<String, String>();
        RevenueFields.FIELDS.forEach(field -> mapping.put(field, field));
        var config = new Configuration("来源数据", 1, mapping);
        task = imports.save(admin, task.id(), task.version(), 2, config, null);
        var preview = imports.save(admin, task.id(), task.version(), 3, config, null);
        assertThat(preview.batch().failedRows()).isEqualTo(1);
        assertThat(preview.batch().rows().get(1).errorsJson()).contains("费用账期");
        assertThat(imports.current(admin).step()).isEqualTo(3);
        var repaired = imports.revise(admin, preview.batch().batchId(), 3, 0,
                Map.of("费用账期", valid.get("费用账期")));
        assertThat(repaired.validRows()).isEqualTo(2);
        assertThat(imports.confirm(admin, preview.batch().batchId(), List.of(2, 3)).importedRows()).isEqualTo(2);
    }

    @Test
    void invalidRecognitionIsReportedPerRowAndCanBeCorrected() throws Exception {
        var valid = source();
        var excessive = new LinkedHashMap<>(valid);
        excessive.put("合同编号", UUID.randomUUID().toString());
        excessive.put("三化分类", "网络化");
        excessive.put(RevenueImport.AMOUNT, "101");
        excessive.put(RevenueImport.PROJECT, "待修正项目");
        excessive.put(RevenueImport.PROVINCE, province.toString());
        excessive.put(RevenueImport.STATUS, "无效状态");
        var bytes = workbook(List.of(valid, excessive), false);
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(bytes));
                var out = new ByteArrayOutputStream()) {
            var sheet = book.getSheetAt(0);
            var header = sheet.getRow(0);
            for (var field : List.of(RevenueImport.AMOUNT, RevenueImport.PROJECT, RevenueImport.STATUS, RevenueImport.PROVINCE)) {
                int column = header.getLastCellNum();
                header.createCell(column).setCellValue(field);
                sheet.getRow(2).createCell(column).setCellValue(excessive.get(field));
            }
            book.write(out);
            bytes = out.toByteArray();
        }
        var task = imports.upload(admin, "预检.xlsx", bytes, null, null);
        var mapping = new LinkedHashMap<String, String>();
        RevenueImport.fields().forEach(field -> mapping.put(field, field));
        var configuration = new Configuration("来源数据", 1, mapping);
        var mapped = imports.save(admin, task.id(), task.version(), 2, configuration, null);
        var preview = imports.save(admin, task.id(), mapped.version(), 3, configuration, null);
        assertThat(preview.batch().validRows()).isEqualTo(1);
        assertThat(preview.batch().rows().get(1).errorsJson()).contains("项目状态须为实施中、已交付或已上线");
        var batch = preview.batch().batchId();
        assertThat(imports.current(admin).batch().batchId()).isEqualTo(batch);
        assertThat(imports.revise(admin, batch, 3, 0, Map.of(RevenueImport.PROVINCE, "无效省份")).rows().get(1).errorsJson())
                .contains("对应省分（集成）未匹配启用的省份");
        assertThat(imports.revise(admin, batch, 3, 1, Map.of(RevenueImport.PROVINCE, province.toString()))
                .rows().get(1).errorsJson()).contains("项目状态须为实施中、已交付或已上线");
        assertThat(imports.revise(admin, batch, 3, 2, Map.of(RevenueImport.STATUS, "已上线", RevenueImport.PROVINCE, "数智"))
                .validRows()).isEqualTo(2);
        var completed = imports.confirm(admin, batch, List.of(2, 3));
        assertThat(completed.importedRows()).isEqualTo(2);
        var recognition = service.detail(admin, completed.rows().get(1).recordId()).recognition();
        assertThat(recognition.amount()).isEqualByComparingTo("101");
        assertThat(recognition.projectStatus()).isEqualTo("已上线");
        assertThat(recognition.integratedOrganization()).isEqualTo("数智");
        assertThat(recognition.integratedProvinceId()).isNull();
    }

    @Test
    void importWizardUsesAll33SourceFieldsRejectsDuplicatesAndPreservesExcelTypes()
            throws Exception {
        var s = source();
        var bad = new LinkedHashMap<>(s);
        bad.put("条款编号", "");
        bad.put("条款金额", "非法金额");
        var bytes = workbook(List.of(s, s, bad), true);
        var interfaceTask = imports.upload(reviewer, "来源.xlsx", bytes, null, null);
        imports.discard(reviewer,interfaceTask.id(),interfaceTask.version());
        var task = imports.upload(admin, "来源.xlsx", bytes, null, null);
        assertThatThrownBy(() -> imports.save(admin, task.id(), 0, 3, task.configuration(), null))
                .isInstanceOf(BusinessException.class);
        var mapping = new LinkedHashMap<String, String>();
        RevenueFields.FIELDS.forEach(f -> mapping.put(f, f));
        var full = new Configuration("来源数据", 1, mapping);
        var second = imports.save(admin, task.id(), 0, 2, full, null);
        var missing = new LinkedHashMap<>(mapping);
        missing.put("产品名称", "");
        assertThatThrownBy(
                        () ->
                                imports.save(
                                        admin,
                                        task.id(),
                                        second.version(),
                                        3,
                                        new Configuration("来源数据", 1, missing),
                                        null))
                .hasMessageContaining("产品名称");
        var preview = imports.save(admin, task.id(), second.version(), 3, full, null);
        assertThat(preview.batch().validRows()).isEqualTo(1);
        assertThat(preview.batch().failedRows()).isEqualTo(2);
        assertThat(imports.current(admin).step()).isEqualTo(3);
        assertThatThrownBy(() -> imports.batch(group, preview.batch().batchId()))
                .isInstanceOf(BusinessException.class);
        var fixed =
                imports.revise(
                        admin,
                        preview.batch().batchId(),
                        4,
                        0,
                        Map.of("条款编号", "--", "条款金额", "100"));
        assertThat(fixed.validRows()).isEqualTo(2);
        int priorAudit = jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event", Integer.class);
        var completed = imports.confirm(admin, preview.batch().batchId(), List.of(2, 4));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event", Integer.class)).isEqualTo(priorAudit + 1);
        assertThat(completed.importedRows()).isEqualTo(2);
        assertThat(
                        jdbc.queryForObject(
                                "SELECT COUNT(*) FROM system_audit_event WHERE"
                                        + " resource_id=UUID_TO_BIN(?) AND"
                                        + " resource_type='REVENUE_IMPORT' AND"
                                        + " event_type='REVENUE_IMPORT_COMPLETED'",
                                Integer.class,
                                completed.batchId().toString()))
                .isEqualTo(1);
        assertThat(completed.skippedRows()).isEqualTo(1);
        var noClause =
                service.detail(
                        admin,
                        completed.rows().stream()
                                .filter(row -> row.rowNumber() == 4)
                                .findFirst()
                                .orElseThrow()
                                .recordId());
        assertThat(noClause.source().get("条款编号")).isEmpty();
        assertThatThrownBy(() -> service.create(admin, noClause.source()))
                .isInstanceOf(BusinessException.class);
        assertThat(imports.current(admin)).isNull();
        var imported = service.detail(admin, completed.rows().getFirst().recordId());
        assertThat(imported.source().get("业务号码/项目编号")).isEqualTo("000042");
        assertThat(imported.source().get("审签日期")).isEqualTo("2026-10-01");
        assertThatThrownBy(() -> imports.confirm(admin, preview.batch().batchId(), List.of(2)))
                .isInstanceOf(BusinessException.class);
        try (var book =
                new XSSFWorkbook(
                        new ByteArrayInputStream(
                                RevenueExcel.template(service.reference(admin))))) {
            assertThat(book.getSheetAt(0).getRow(0).getLastCellNum()).isEqualTo((short) 37);
            assertThat(book.getSheetAt(0).getDataValidations()).hasSize(5);
            assertThat(book.getSheetAt(0).getRow(0).getCell(12).getStringCellValue())
                    .isEqualTo("条款编号（选填，例：2）");
        }
    }
    @Test
    void networkAllowsRepeatedImportsButKeepsRoleAndRecognitionValidation() throws Exception {
        var network=source(); network.put("三化分类","网络化"); network.put(RevenueImport.AMOUNT,"20"); network.put(RevenueImport.PROVINCE,province.toString());
        var first=service.importEntry(group,network);
        assertThat(first.recognition().amount()).isEqualByComparingTo("20");
        assertThat(service.duplicate(service.validateImport(admin,network).source())).isFalse();
        assertThat(service.importEntry(admin,network).id()).isNotEqualTo(first.id());
        var digital=new LinkedHashMap<>(network); digital.put("三化分类","数字化"); digital.remove(RevenueImport.AMOUNT); digital.remove(RevenueImport.PROVINCE);
        service.importEntry(admin,digital);
        assertThatThrownBy(()->service.importEntry(admin,digital)).isInstanceOf(BusinessException.class);
        var bytes=recognitionWorkbook(network,network);
        var task=imports.upload(group,"六字段重复.xlsx",bytes,null,null);
        var mapping=new LinkedHashMap<String,String>(); RevenueImport.fields().forEach(field->mapping.put(field,field));
        var config=new Configuration("来源数据",1,mapping);
        task=imports.save(group,task.id(),task.version(),2,config,null); task=imports.save(group,task.id(),task.version(),3,config,null);
        assertThat(task.batch().failedRows()).isZero();
        assertThat(task.batch().validRows()).isEqualTo(2);
        var selected=task.batch().rows().stream().map(row -> row.rowNumber()).toList();
        assertThat(imports.confirm(group,task.batch().batchId(),selected).importedRows()).isEqualTo(2);
        assertThatThrownBy(()->service.importEntry(reviewer,network,group)).isInstanceOf(BusinessException.class);
    }

    @Test
    void minimalSourceAndSixFieldIdentityIgnoreAccountMonthButNotFeeMonth() {
        var values = new LinkedHashMap<String,String>();
        values.put("费用账期","208812"); values.put("省份名称",provinceName);
        values.put("产品名称","最小来源"); values.put("三化分类","数字化");
        values.put("合同编号","minimal-"+UUID.randomUUID());
        var entry=service.create(admin,values,null,null);
        assertThat(entry.month()).isNull(); assertThat(entry.clauseAmount()).isNull();
        assertThat(entry.sourceAmount()).isNull(); assertThat(entry.recognition()).isNull();
        var duplicate=new LinkedHashMap<>(values); duplicate.put("月账期","2089-01");
        assertThatThrownBy(()->service.create(admin,duplicate,null,null)).isInstanceOf(BusinessException.class);
        duplicate.put("费用账期","2089-01");
        assertThat(service.create(admin,duplicate,null,null).feeMonth()).isEqualTo("2089-01");
        var invalid=new LinkedHashMap<>(values); invalid.put("条款金额","坏金额"); invalid.put("月账期","12月");
        invalid.put("产品名称",""); invalid.put("三化分类","非法");
        assertThatThrownBy(()->service.validateImport(admin,invalid)).hasMessageContaining("条款金额").hasMessageContaining("月账期").hasMessageContaining("产品名称").hasMessageContaining("三化分类");
    }

    @Test
    void interfaceCreatesPendingImportedNegativeRecognitionWithDesignatedGroupApproval() {
        var values=source(); values.remove("月账期"); values.remove("地市/组织名称");
        values.remove("条款金额"); values.remove(RevenueFields.SOURCE_AMOUNT);
        values.put(RevenueImport.AMOUNT,"-12.345"); values.put(RevenueImport.PROJECT,"负向调整");
        values.put(RevenueImport.STATUS,"实施中"); values.put(RevenueImport.PROVINCE,provinceName);
        assertThat(service.reference(reviewer).canCreate()).isTrue();
        assertThatThrownBy(()->service.importEntry(otherReviewer,values,group)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(()->service.importEntry(reviewer,values,null)).hasMessageContaining("具备审批权限");
        var pending=service.importEntry(reviewer,values,group);
        assertThat(pending.recognition()).isNull(); assertThat(pending.state()).isEqualTo("PENDING");
        var request=service.requests(reviewer,pending.id()).getFirst();
        assertThat(request.proposed().amount()).isEqualByComparingTo("-12.345");
        var effective=service.decide(group,request.id(),pending.version(),request.version(),"APPROVED","");
        assertThat(effective.recognition().amount()).isEqualByComparingTo("-12.345");
        assertThat(service.history(group,pending.id())).hasSize(1);
        assertThatThrownBy(()->service.recognize(reviewer,effective.id(),effective.version(),request.proposed(),group)).hasMessageContaining("大于零");
    }

    @Test
    void directRolesCanCreateRecognizedDigitalAndGroupCanImportNetwork() {
        for(var actor:List.of(admin,group)) {
            var recognition=new Recognition(new BigDecimal("30"),"通报名称","实施中",province);
            var entry=service.create(actor,source(),recognition,null);
            assertThat(entry.recognition().amount()).isEqualByComparingTo("30");
            assertThat(service.requests(actor,entry.id())).isEmpty();
            var network=source(); network.put("三化分类","网络化"); network.remove("合同编号"); network.remove("地市/组织名称");
            network.put("产品编码",UUID.randomUUID().toString());
            network.put(RevenueImport.AMOUNT,"-0.005"); network.put(RevenueImport.PROVINCE,provinceName);
            assertThat(service.importEntry(actor,network).recognition().amount()).isEqualByComparingTo("-0.005");
            assertThatThrownBy(()->service.create(actor,network)).isInstanceOf(BusinessException.class);
            assertThatThrownBy(()->service.importEntry(reviewer,network,group)).isInstanceOf(BusinessException.class);
        }
    }

    @Test
    void sourceKeyExcludesSelfAndAllowsDifferentProductNameAcrossCategories() {
        var first = service.create(admin, source());
        var other = service.create(admin, source());
        var target = new LinkedHashMap<>(first.source());
        target.put("三化分类", "智能化");
        target.put("产品名称", "产品A");
        var changed = sourceChanges.update(admin, other.id(), other.version(), target, null);
        assertThat(changed.source()).containsEntry("产品名称", "产品A");
        assertThat(sourceChanges.update(admin, changed.id(), changed.version(), changed.source(), null))
                .isEqualTo(changed);
        target.put("产品名称", " 验收产品 ");
        assertThatThrownBy(() -> sourceChanges.update(admin, changed.id(), changed.version(), target, null))
                .isInstanceOf(BusinessException.class).hasMessageContaining("产品编码与产品名称七项");
    }

    @Test
    void unifiedWithdrawalChecksSourceAndLeavesTheOriginalRecognitionIntact() throws Exception {
        var original = service.create(admin, source(), value("12"), null);
        var target = new LinkedHashMap<>(original.source());
        target.put("产品名称", "产品A");
        sourceChanges.update(reporter, original.id(), original.version(), target, group);
        var request = service.requests(group, original.id()).getFirst();
        var path = "/api/v1/approvals/unified/" + request.id() + "/withdraw";
        http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
                .header("X-NDI-Actor-Id",reporter).contentType("application/json")
                .content(json.writeValueAsBytes(Map.of("sourceType","REVENUE_RECOGNITION"))))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
        var restored = service.detail(group, original.id());
        assertThat(restored.source()).isEqualTo(original.source());
        assertThat(restored.recognition()).isEqualTo(original.recognition());
        assertThat(service.requests(group,original.id()).getFirst().status()).isEqualTo("WITHDRAWN");
    }

    @Test
    void sourceKeyRechecksPendingNameAndLeavesRequestWithdrawableOnConflict() {
        var original = service.create(admin, source(), value("12"), null);
        var target = new LinkedHashMap<>(original.source());
        target.put("产品名称", "产品A");
        var pending = sourceChanges.update(reporter, original.id(), original.version(), target, group);
        var request = service.requests(group, original.id()).getFirst();
        var before = service.detail(group, original.id());
        var history = service.history(group, original.id());
        service.create(admin, target);
        assertThatThrownBy(() -> service.decide(group, request.id(), pending.version(), request.version(), "APPROVED", ""))
                .isInstanceOf(BusinessException.class).hasMessageContaining("产品编码与产品名称七项")
                .hasMessageContaining("请撤销申请并修正");
        assertThat(service.detail(group, original.id())).isEqualTo(before);
        assertThat(service.requests(group, original.id())).containsExactly(request);
        assertThat(service.history(group, original.id())).isEqualTo(history);
        var withdrawn = service.decide(reporter, request.id(), pending.version(), request.version(), "WITHDRAWN", "");
        assertThatThrownBy(() -> sourceChanges.update(reporter, original.id(), withdrawn.version(), target, group))
                .isInstanceOf(BusinessException.class).hasMessageContaining("产品编码与产品名称七项");
        assertThat(service.requests(group, original.id())).hasSize(1);
        target.put("产品名称", "产品a");
        var next = sourceChanges.update(reporter, original.id(), withdrawn.version(), target, group);
        var nextRequest = service.requests(group, original.id()).stream()
                .filter(r -> r.id().equals(next.pendingRequestId())).findFirst().orElseThrow();
        var approved = service.decide(group, nextRequest.id(), next.version(), nextRequest.version(), "APPROVED", "");
        assertThat(approved.source()).containsEntry("产品名称", "产品a");
        assertThat(approved.recognition()).isEqualTo(original.recognition());
    }

    @Test
    void sourceKeyAllowsNetworkDuplicatesButChecksSwitchBackToDigital() {
        var first = entry();
        var other = entry();
        var target = new LinkedHashMap<>(first.source());
        target.put("三化分类", "网络化");
        var network = sourceChanges.update(admin, other.id(), other.version(), target, null);
        var third = entry();
        var duplicate = sourceChanges.update(admin, third.id(), third.version(), target, null);
        assertThat(duplicate.source()).isEqualTo(network.source());
        assertThatThrownBy(() -> sourceChanges.update(admin, network.id(), network.version(), first.source(), null))
                .isInstanceOf(BusinessException.class).hasMessageContaining("产品编码与产品名称七项");
    }

    @Test
    void sourceKeyDirectEditAndApprovalRaceHasExactlyOneWinner() throws Exception {
        var original = service.create(admin, source(), value("12"), null);
        var other = entry();
        var target = new LinkedHashMap<>(original.source());
        target.put("产品名称", "竞争产品");
        var pending = sourceChanges.update(reporter, original.id(), original.version(), target, group);
        var request = service.requests(group, original.id()).getFirst();
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var approval = pool.submit(() -> sourceWrite(start, () ->
                    service.decide(group, request.id(), pending.version(), request.version(), "APPROVED", "")));
            var edit = pool.submit(() -> sourceWrite(start, () ->
                    sourceChanges.update(admin, other.id(), other.version(), target, null)));
            boolean approved = approval.get(15, TimeUnit.SECONDS);
            assertThat(edit.get(15, TimeUnit.SECONDS)).isNotEqualTo(approved);
            assertThat(service.detail(admin, original.id()).source()).isEqualTo(approved ? target : original.source());
            assertThat(service.detail(admin, other.id()).source()).isEqualTo(approved ? other.source() : target);
            assertThat(service.requests(group, original.id()).getFirst().status())
                    .isEqualTo(approved ? "APPROVED" : "PENDING");
        }
    }

    private boolean sourceWrite(CyclicBarrier start, Runnable write) throws Exception {
        start.await(5, TimeUnit.SECONDS);
        try {
            write.run();
            return true;
        } catch (BusinessException conflict) {
            assertThat(conflict).hasMessageContaining("产品编码与产品名称七项");
            return false;
        }
    }

    @Test
    void sourceEditingUsesLocalScopeAndKeepsRecognitionUntilDesignatedGroupApproval() {
        var initial = source();
        initial.put("地市/组织名称", "测试地市");
        var e = service.create(admin, initial);
        var change = new LinkedHashMap<>(e.source());change.put("项目名称","省分直接维护");
        e = sourceChanges.update(reporter,e.id(),e.version(),change,null);
        assertThat(e.source()).containsEntry("项目名称","省分直接维护");
        var recognized=approve(reviewer,e,value("12"));
        change=new LinkedHashMap<>(recognized.source());change.put("项目名称","地市修改待审批");
        change.put("地市/组织名称","本省其他地市");
        change.put("合同编号", "EDIT-" + e.contractNo());
        var pending=sourceChanges.update(cityReporter,e.id(),recognized.version(),change,group);
        assertThat(pending.source()).containsEntry("项目名称","省分直接维护");
        assertThat(jdbc.queryForObject("SELECT ref_no FROM formal_project WHERE active_key=1 AND ref_no IN (?, ?)",
                String.class, e.contractNo(), change.get("合同编号"))).isEqualTo(e.contractNo());
        assertThat(pending.recognition().amount()).isEqualByComparingTo("12");
        var request=service.requests(group,e.id()).stream().filter(r->r.status().equals("PENDING")).findFirst().orElseThrow();
        assertThat(request.requestType()).isEqualTo("SOURCE_CHANGE");
        assertThat(request.proposedSource()).containsEntry("项目名称","地市修改待审批");
        assertThat(sourceChanges.permissions(cityReporter,e.id()).canEdit()).isFalse();
        assertThatThrownBy(()->service.decide(reviewer,request.id(),pending.version(),request.version(),"APPROVED","")).isInstanceOf(BusinessException.class);
        var approved=service.decide(group,request.id(),pending.version(),request.version(),"APPROVED","");
        assertThat(approved.source()).containsEntry("项目名称","地市修改待审批");
        assertThat(jdbc.queryForObject("SELECT ref_no FROM formal_project WHERE active_key=1 AND ref_no IN (?, ?)",
                String.class, e.contractNo(), change.get("合同编号"))).isEqualTo(change.get("合同编号"));
        assertThat(approved.recognition()).isEqualTo(recognized.recognition());
    }

    @Test
    void sourceEditingChecksBothScopesAndRejectsForgedRecognitionAndDuplicates() {
        var first=service.create(admin,source());var second=service.create(admin,source());
        var outsideName=jdbc.queryForObject("SELECT province_name FROM organization_province WHERE id=UUID_TO_BIN(?)",String.class,otherProvince.toString());
        var outside=new LinkedHashMap<>(first.source());outside.put("省份名称",outsideName);outside.put("地市/组织名称","");
        assertThatThrownBy(()->sourceChanges.update(reporter,first.id(),first.version(),outside,null)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(()->sourceChanges.update(reviewer,first.id(),first.version(),outside,null)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(()->sourceChanges.update(ds,first.id(),first.version(),first.source(),null)).isInstanceOf(BusinessException.class);
        var forged=new LinkedHashMap<>(first.source());forged.put("认定金额","100");
        assertThatThrownBy(()->sourceChanges.update(admin,first.id(),first.version(),forged,null)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(()->sourceChanges.update(admin,first.id(),first.version(),second.source(),null)).isInstanceOf(BusinessException.class);
        var changed=sourceChanges.update(group,first.id(),first.version(),outside,null);
        assertThat(changed.source().get("省份名称")).isEqualTo(outsideName);
        assertThatThrownBy(()->sourceChanges.permissions(reporter,first.id())).isInstanceOf(BusinessException.class);
        jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),'DS_TECH')",reporter.toString());
        assertThat(service.detail(reporter,first.id())).isNotNull();
        assertThat(sourceChanges.permissions(reporter,first.id()).canEdit()).isFalse();
        assertThatThrownBy(()->sourceChanges.update(reporter,first.id(),changed.version(),second.source(),null)).isInstanceOf(BusinessException.class);
    }

    @Test
    void sourceChangeRejectionWithdrawalAndPermissionChangesDoNotApplyProposal() {
        var e=approve(reviewer,service.create(admin,source()),value("7"));
        var change=new LinkedHashMap<>(e.source());change.put("项目名称","不得提前生效");
        var pending=sourceChanges.update(reviewer,e.id(),e.version(),change,group);
        var request=service.requests(group,e.id()).getFirst();
        var rejected=service.decide(group,request.id(),pending.version(),request.version(),"REJECTED","资料不符");
        assertThat(rejected.source()).isEqualTo(e.source());
        pending=sourceChanges.update(reviewer,e.id(),rejected.version(),change,group);
        request=service.requests(group,e.id()).stream().filter(r->r.status().equals("PENDING")).findFirst().orElseThrow();
        var withdrawn=service.decide(reviewer,request.id(),pending.version(),request.version(),"WITHDRAWN","");
        assertThat(withdrawn.source()).isEqualTo(e.source());
        pending=sourceChanges.update(reviewer,e.id(),withdrawn.version(),change,group);
        request=service.requests(group,e.id()).stream().filter(r->r.status().equals("PENDING")).findFirst().orElseThrow();
        jdbc.update("DELETE FROM identity_reviewer_province WHERE reviewer_id=UUID_TO_BIN(?)",reviewer.toString());
        var activeRequest=request; var activeEntry=pending;
        assertThatThrownBy(()->service.decide(group,activeRequest.id(),activeEntry.version(),activeRequest.version(),"APPROVED","")).isInstanceOf(BusinessException.class);
        assertThat(service.detail(admin,e.id()).source()).isEqualTo(e.source());
    }

    @Test
    void networkSourceChangeUsesSameApprovalWithoutChangingEffectiveRecognition() {
        var data=source();data.put("三化分类","网络化");data.put("认定金额","-1.25");data.put("对应省分（集成）",provinceName);
        var e=service.importEntry(admin,data);
        var changed=new LinkedHashMap<>(e.source());changed.put("产品名称","网络化来源修改");
        var other = entry();
        sourceChanges.update(admin, other.id(), other.version(), changed, null);
        var pending=sourceChanges.update(reporter,e.id(),e.version(),changed,group);
        var request=service.requests(group,e.id()).getFirst();
        var done=service.decide(group,request.id(),pending.version(),request.version(),"APPROVED","");
        assertThat(done.source()).containsEntry("产品名称","网络化来源修改");
        assertThat(done.recognition()).isEqualTo(e.recognition());
        assertThat(done.recognition().amount()).isEqualByComparingTo("-1.25");
        assertThatThrownBy(()->sourceChanges.update(admin,e.id(),e.version(),changed,null)).isInstanceOf(BusinessException.class);
    }


    private com.fasterxml.jackson.databind.JsonNode deletion(UUID actor, String endpoint, String query,
            Object payload, int status) throws Exception {
        var response = http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .post("/api/v1/revenue/entries/delete-" + endpoint + "?" + query)
                .header("X-NDI-Actor-Id", actor.toString()).contentType("application/json")
                .content(json.writeValueAsBytes(payload)))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().is(status))
                .andReturn().getResponse();
        return json.readTree(response.getContentAsByteArray()).path("data");
    }

    @ParameterizedTest
    @CsvSource({
        "false, category=bad, 403",
        "true, size=10&page=1&search=  &sortField=month, 400",
        "true, category=智能化&category=数字化&category=网络化, 400",
        "true, state=PENDING&state=UNRECOGNIZED&state=RECOGNIZED&state=CHANGE_PENDING, 400"
    })
    void filteredDeletionGuards(boolean administrator, String query, int expectedStatus) throws Exception {
        var actor = administrator ? admin : group;
        for (String endpoint : List.of("preview", "filtered")) {
            deletion(actor, endpoint, query, Map.of(), expectedStatus);
        }
    }

    @Test
    void filteredDeletionCleansOnlyMatchesAndAllowsReimport() throws Exception {
        var row = source();
        row.put("地市/组织名称", "测试地市");
        var first = approve(reviewer, service.create(admin, row), value("2"));
        var change = new LinkedHashMap<>(first.source());
        change.put("项目名称", "待审来源");
        sourceChanges.update(cityReporter, first.id(), first.version(), change, group);
        var network = new LinkedHashMap<>(row);
        network.put("三化分类", "网络化");
        network.put(RevenueImport.AMOUNT, "20");
        network.put(RevenueImport.PROVINCE, province.toString());
        var survivor = service.importEntry(admin, network);
        String query = "category=数字化&feeMonth=202609&province=" + province + "&page=1&size=1";
        var preview = deletion(admin, "preview", query, Map.of(), 200);
        assertThat(preview.path("digital").asInt()).isOne();
        assertThat(preview.path("network").asInt(-1)).isZero();
        var token = preview.path("token").asText();
        deletion(admin, "filtered", query, Map.of("token", token, "confirmation", "确认删除 "), 400);
        var second = entry();
        deletion(admin, "filtered", query, Map.of("token", token, "confirmation", "确认删除"), 409);
        assertThat(service.detail(admin, first.id()).id()).isEqualTo(first.id());
        preview = deletion(admin, "preview", query, Map.of(), 200);
        assertThat(preview.path("total").asInt()).isEqualTo(2);
        var confirm = Map.of("token", preview.path("token").asText(), "confirmation", "确认删除");
        var result = deletion(admin, "filtered", query, confirm, 200);
        assertThat(result.path("deleted").asInt()).isEqualTo(2);
        deletion(admin, "filtered", query, confirm, 409);
        assertThat(service.detail(admin, survivor.id()).recognition().amount()).isEqualByComparingTo("20");
        for (var id : List.of(first.id(), second.id())) {
            assertThat(jdbc.queryForObject("""
                    SELECT (SELECT COUNT(*) FROM revenue_entry WHERE id=UUID_TO_BIN(?))
                         + (SELECT COUNT(*) FROM revenue_notification WHERE entry_id=UUID_TO_BIN(?))
                         + (SELECT COUNT(*) FROM revenue_recognition_request WHERE entry_id=UUID_TO_BIN(?))
                         + (SELECT COUNT(*) FROM revenue_recognition_history WHERE entry_id=UUID_TO_BIN(?))
                    """, Integer.class, id.toString(), id.toString(), id.toString(), id.toString())).isZero();
        }
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event WHERE actor_id=UUID_TO_BIN(?) AND occurred_at IS NOT NULL
                  AND event_type='REVENUE_FILTERED_DELETED' AND detail->>'$.deleted'='2'
                  AND detail->>'$.filter.categories[0]'='数字化'
                """, Integer.class, admin.toString())).isOne();
        var task = imports.upload(admin, "重导.xlsx", recognitionWorkbook(row), null, null);
        var mapping = new LinkedHashMap<String,String>();
        RevenueImport.fields().forEach(field -> mapping.put(field, field));
        var config = new Configuration("来源数据", 1, mapping);
        task = imports.save(admin, task.id(), task.version(), 2, config, null);
        task = imports.save(admin, task.id(), task.version(), 3, config, null);
        assertThat(imports.confirm(admin, task.batch().batchId(),
                task.batch().rows().stream().map(r -> r.rowNumber()).toList()).importedRows()).isOne();
    }
    @Test
    void exactAmountsSurviveApprovalHistoryExcelAndExport() throws Exception {
        var precise = "12.123456789012345";
        var row = source();
        row.put("条款金额", "123.45");
        row.put(RevenueFields.SOURCE_AMOUNT, precise);
        var initial = service.create(admin, row);
        assertThat(initial.sourceAmount()).isEqualByComparingTo(precise);
        assertThat(initial.clauseAmount()).isEqualByComparingTo("123.45");
        assertThatThrownBy(() -> service.recognize(reviewer, initial.id(), initial.version(), value(precise+"6"), group))
                .hasMessageContaining("15位小数");
        var approved = approve(reviewer, initial, value(precise));
        assertThat(approved.recognition().amount()).isEqualByComparingTo(precise);
        assertThat(json.writeValueAsString(service.history(admin, approved.id()))).contains("\"amount\":\"" + precise + "\"");
        var edit = new LinkedHashMap<>(approved.source());
        edit.put("条款金额", precise);
        var updated = sourceChanges.update(admin, approved.id(), approved.version(), edit, null);
        assertThat(updated.clauseAmount()).isEqualByComparingTo(precise);
        var csv = http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .get("/api/v1/revenue/entries/export.csv").param("search", initial.contractNo())
                .header("X-NDI-Actor-Id", admin.toString()))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(csv).containsSubsequence("\""+precise+"\"", "\""+precise+"\"", "\""+precise+"\"");
        var workbook = http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .get("/api/v1/revenue/entries/export.csv").param("search", initial.contractNo())
                .param("format", "xlsx").param("fields", "clause-amount")
                .header("X-NDI-Actor-Id", admin.toString()))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(workbook))) {
            assertThat(book.getSheetAt(0).getRow(1).getCell(0).getStringCellValue()).isEqualTo(precise);
        }
        var excel = source();
        excel.put(RevenueImport.AMOUNT, precise);
        excel.put(RevenueImport.PROJECT, "高精度");
        excel.put(RevenueImport.STATUS, "实施中");
        excel.put(RevenueImport.PROVINCE, provinceName);
        excel.put("条款金额", precise);
        excel.put(RevenueFields.SOURCE_AMOUNT, "1E-15");
        var bad = source();
        bad.put(RevenueImport.AMOUNT, precise + "6");
        bad.put("条款金额", precise + "6");
        bad.put(RevenueFields.SOURCE_AMOUNT, precise + "6");
        byte[] bytes;
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(recognitionWorkbook(excel, bad)));
                var out = new ByteArrayOutputStream()) {
            var cell = book.getSheetAt(0).getRow(1).getCell(RevenueImport.fields().indexOf("条款金额"));
            cell.setCellValue(1);
            cell.getCTCell().setV("1.2123456789012345E1");
            var rejected = book.getSheetAt(0).getRow(2).getCell(RevenueImport.fields().indexOf("条款金额"));
            rejected.setCellValue(1);
            rejected.getCTCell().setV(precise + "6");
            book.write(out);
            bytes = out.toByteArray();
        }
        var task = imports.upload(admin, "精度.xlsx", bytes, null, null);
        var mapping = new LinkedHashMap<String,String>();
        RevenueImport.fields().forEach(field -> mapping.put(field, field));
        var config = new Configuration("来源数据", 1, mapping);
        task = imports.save(admin, task.id(), task.version(), 2, config, null);
        var batch = imports.save(admin, task.id(), task.version(), 3, config, null).batch();
        assertThat(batch.validRows()).isOne();
        assertThat(batch.rows().getLast().errorsJson()).contains("15位小数", "条款金额", RevenueImport.AMOUNT, RevenueFields.SOURCE_AMOUNT);
        try (var failed = new XSSFWorkbook(new ByteArrayInputStream(imports.originalFailedRows(admin, batch.batchId())))) {
            assertThat(failed.getSheetAt(0).getRow(1).getCell(RevenueImport.fields().indexOf("条款金额")).getRawValue())
                    .isEqualTo(precise + "6");
        }
        var imported = service.detail(admin, imports.confirm(admin, batch.batchId(), List.of(2)).rows().getFirst().recordId());
        assertThat(imported.clauseAmount()).isEqualByComparingTo(precise);
        assertThat(imported.recognition().amount()).isEqualByComparingTo(precise);
        assertThat(json.writeValueAsString(imported)).contains("\"sourceAmount\":\"0.000000000000001\"");
        var summary = service.list(reporter, filter("")).summary();
        assertThat(summary.recognizedAmount()).isEqualByComparingTo("24.246913578024690");
        assertThat(json.writeValueAsString(summary)).contains("\"recognizedAmount\":\"24.24691357802469\"");
    }

    abstract class FormalSyncCases {
        private static final String BIZ = "业务号码/项目编号";

        private void project(String type, String no, String total, String status, int count) {
            var row = jdbc.queryForMap("""
                    SELECT revenue_total, revenue_status, revenue_entry_count, BIN_TO_UUID(province_id) province, city_id
                    FROM formal_project WHERE active_key=1 AND ref_type=? AND ref_no=?
                    """, type, no);
            assertThat((BigDecimal) row.get("revenue_total")).isEqualByComparingTo(total);
            assertThat(row).containsEntry("revenue_status", status).containsEntry("revenue_entry_count", count)
                    .containsEntry("province", province.toString()).containsEntry("city_id", null);
        }

        private void absent(String no) {
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM formal_project WHERE active_key=1 AND ref_no=?",
                    Integer.class, no)).isZero();
        }

        @Test
        void networkNumberAndAttributionAreRequiredAcrossWritePaths() {
            var row = source();
            row.put("三化分类", " 网络化 ");
            row.remove("合同编号");
            row.put(BIZ, "　 ");
            var e = entry();
            assertThatThrownBy(() -> service.create(admin, row, value("1"), null)).hasMessageContaining("至少填写一项");
            assertThatThrownBy(() -> sourceChanges.update(admin, e.id(), e.version(), row, null))
                    .hasMessageContaining("至少填写一项");
            row.put(RevenueImport.PROVINCE, provinceName);
            row.put(RevenueImport.AMOUNT, "1");
            assertThatThrownBy(() -> service.validateImport(admin, row)).hasMessageContaining("至少填写一项");
            assertThatThrownBy(() -> service.importEntry(admin, row)).hasMessageContaining("至少填写一项");
            var missing = new Recognition(BigDecimal.ONE, "缺省分", "实施中", null);
            assertThatThrownBy(() -> service.recognize(reviewer, e.id(), e.version(), missing, group))
                    .hasMessageContaining("对应省分（集成）必填");
            row.put(BIZ, "  001 ");
            row.put("省份名称", "具体组织");
            row.put(RevenueImport.PROVINCE, "数智");
            assertThatThrownBy(() -> service.validateImport(admin, row)).hasMessageContaining("归属省分必填");
        }

        @Test
        void mergedBusinessNumberRoutesCreationImportSourceChangeAndPhysicalPurge() throws Exception {
            var root = service.create(admin,source(),value("20"),null);
            var row = source();
            row.put("三化分类","网络化");
            row.remove("合同编号");
            row.put(BIZ,"ALIAS-01");
            service.create(admin,row,value("10"),null);
            var target = jdbc.queryForObject("SELECT BIN_TO_UUID(id) FROM formal_project WHERE ref_no=?",
                    String.class,root.contractNo());
            var old = jdbc.queryForObject("SELECT BIN_TO_UUID(id) FROM formal_project WHERE ref_no='ALIAS-01'",String.class);
            http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/formal-projects/merges")
                    .header("X-NDI-Actor-Id",admin.toString()).contentType("application/json")
                    .content(json.writeValueAsBytes(Map.of("targetId",target,"sourceId",old,
                            "adoptSourceName",false,"mergeReason","同一合同"))))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
            var extra = service.create(admin,row,value("5"),null);
            row.put(RevenueImport.AMOUNT,"-40");
            row.put(RevenueImport.PROVINCE,provinceName);
            service.importEntry(admin,row);
            absent("ALIAS-01");
            project("CONTRACT",root.contractNo(),"-0.0005","计收异常",4);
            row.remove(RevenueImport.AMOUNT);
            row.remove(RevenueImport.PROVINCE);
            row.put(BIZ,"OUT-02");
            var moved = sourceChanges.update(admin,extra.id(),extra.version(),row,null);
            project("CONTRACT",root.contractNo(),"-0.001","计收异常",3);
            project("CONTRACT","OUT-02","0.0005","已计收（无签约额）",1);
            row.put(BIZ,"ALIAS-01");
            sourceChanges.update(admin,moved.id(),moved.version(),row,null);
            absent("OUT-02");
            project("CONTRACT",root.contractNo(),"-0.0005","计收异常",4);
            String query = "feeMonth=202609&province=" + province;
            var preview = deletion(admin,"preview",query,Map.of(),200);
            deletion(admin,"filtered",query,
                    Map.of("token",preview.path("token").asText(),"confirmation","确认删除"),200);
            project("CONTRACT",root.contractNo(),"0","未计收",0);
            absent("ALIAS-01");
            assertThat(jdbc.queryForObject("SELECT JSON_LENGTH(before_json,'$.revenues') FROM formal_merge_snapshot",
                    Integer.class)).isEqualTo(2);
        }

        @Test
        void directRecognitionMovesBetweenKeysAndKeepsAllFifteenPlaces() {
            var row = source();
            String no = row.get("合同编号");
            row.put("合同编号", "  " + no + "  ");
            var e = service.create(admin, row, value("123.123456789012345"), null);
            String exact = "0.0123123456789012345";
            project("CONTRACT", no, exact, "已计收（无签约额）", 1);
            row.put("合同编号", "NEW-" + no);
            row.put("三化分类", "智能化");
            e = sourceChanges.update(admin, e.id(), e.version(), row, null);
            absent(no);
            assertThat(jdbc.queryForObject("SELECT revenue_wangwu FROM formal_project WHERE active_key=1 AND ref_no=?",
                    BigDecimal.class, "NEW-" + no)).isEqualByComparingTo(exact);
            row.put("三化分类", "网络化");
            row.remove("合同编号");
            row.put(BIZ, "  0033 ");
            e = sourceChanges.update(admin, e.id(), e.version(), row, null);
            absent("NEW-" + no);
            project("CONTRACT", "0033", exact, "已计收（无签约额）", 1);
            service.delete(admin, e.id(), e.version());
            absent("0033");
        }

        @Test
        void approvalOnlyChangesEffectiveAmountsAndRejectionCreatesNothing() {
            var e = entry();
            absent(e.contractNo());
            var pending = service.recognize(reviewer, e.id(), e.version(), value("10"), group);
            absent(e.contractNo());
            var request = service.requests(group, e.id()).getFirst();
            var rejected = service.decide(group, request.id(), pending.version(), request.version(), "REJECTED", "重填");
            absent(e.contractNo());
            var approved = approve(reviewer, rejected, value("10"));
            project("CONTRACT", e.contractNo(), "0.001", "已计收（无签约额）", 1);
            approve(reviewer, approved, value("11"));
            project("CONTRACT", e.contractNo(), "0.0011", "已计收（无签约额）", 1);
        }

        @Test
        void offsetsRemainUntilLastBatchDeletion() throws Exception {
            var row = source();
            row.put("三化分类", "网络化");
            row.remove("合同编号");
            row.put(BIZ, "  0099 ");
            var first = service.create(admin, row, value("10"), null);
            row.put(RevenueImport.AMOUNT, "-10");
            row.put(RevenueImport.PROVINCE, provinceName);
            var second = service.importEntry(admin, row);
            project("CONTRACT", "0099", "0", "未计收", 2);
            service.delete(admin, first.id(), first.version());
            project("CONTRACT", "0099", "-0.001", "计收异常", 1);
            var third = service.importEntry(admin, row);
            var records = List.of(new Selected(second.id(), second.version()), new Selected(third.id(), third.version()));
            http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/record-deletions/REVENUE")
                    .header("X-NDI-Actor-Id", admin.toString()).contentType("application/json")
                    .content(json.writeValueAsBytes(Map.of("records", records))))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
            absent("0099");
        }

        @Test
        void organizationReassignmentRecomputesFallbackProvince() {
            var row = source();
            row.put("省份名称", "具体组织");
            row.put("地市/组织名称", "组织-" + UUID.randomUUID());
            var entry = service.create(admin, row);
            var key = organizationAssignments.list(admin).stream()
                    .filter(a -> a.name().equals(row.get("地市/组织名称"))).findFirst().orElseThrow().key();
            organizationAssignments.update(admin, key, otherProvince);
            approve(otherReviewer, entry, new Recognition(BigDecimal.ONE, "归属调整", "实施中", null, "数科"));
            assertThat(jdbc.queryForObject("SELECT BIN_TO_UUID(province_id) FROM formal_project WHERE active_key=1 AND ref_no=?",
                    String.class, entry.contractNo())).isEqualTo(otherProvince.toString());
            organizationAssignments.update(admin, key, province);
            project("CONTRACT", entry.contractNo(), "0.0001", "已计收（无签约额）", 1);
        }

        @Test
        void zeroImportDoesNotCreateAndTransactionRollbackRestoresBothLedgers(
                @Autowired org.springframework.transaction.PlatformTransactionManager manager) {
            var row = source();
            row.put(RevenueImport.AMOUNT, "0");
            var e = service.importEntry(admin, row);
            absent(e.contractNo());
            new TransactionTemplate(manager).executeWithoutResult(tx -> {
                approve(reviewer, e, value("1"));
                project("CONTRACT", e.contractNo(), "0.0001", "已计收（无签约额）", 1);
                tx.setRollbackOnly();
            });
            absent(e.contractNo());
            assertThat(service.detail(admin, e.id()).recognition()).isNull();
        }

        @Test
        void filteredPurgeRecalculatesEveryLockedKeyAndLeavesOtherYear() throws Exception {
            var row = source();
            var first = service.create(admin, row, value("10"), null);
            var second = service.create(admin, source(), value("20"), null);
            row.put("费用账期", "202701");
            row.put("月账期", "202701");
            service.create(admin, row, value("30"), null);
            project("CONTRACT", first.contractNo(), "0.004", "已计收（无签约额）", 2);
            String query = "feeMonth=202609&province=" + province;
            var preview = deletion(admin, "preview", query, Map.of(), 200);
            deletion(admin, "filtered", query,
                    Map.of("token", preview.path("token").asText(), "confirmation", "确认删除"), 200);
            project("CONTRACT", first.contractNo(), "0.003", "已计收（无签约额）", 1);
            assertThat(jdbc.queryForObject("SELECT revenue_years FROM formal_project WHERE active_key=1 AND ref_no=?",
                    String.class, first.contractNo())).isEqualTo("[2027]");
            absent(second.contractNo());
        }

        @Test
        void expandedRevenueFieldsSortWithNullsLastAndSafeFallback() {
            var r1 = source();
            r1.put("自然客户名称", "自然客户-B");
            r1.put("产品编码", "SORT-REV-01");
            var e1 = service.create(admin, r1, value("10"), null);

            var r2 = source();
            r2.put("自然客户名称", "自然客户-A");
            r2.put("产品编码", "SORT-REV-02");
            var e2 = service.create(admin, r2);

            jdbc.update("""
                    INSERT INTO list_column_configuration(list_id, fixed_fields, sortable_fields)
                    VALUES ('REVENUE', JSON_ARRAY(), CAST('["natural-customer-name","state","integrated-province"]' AS JSON))
                    ON DUPLICATE KEY UPDATE sortable_fields = CAST('["natural-customer-name","state","integrated-province"]' AS JSON)
                    """);

            var asc = service.list(admin, new RevenueMapper.Filter(
                    List.of(), List.of(), "自然客户-", List.of(), 0, 10, null, List.of(), List.of(),
                    "natural-customer-name", "ASC")).items();
            assertThat(asc).extracting(Revenue.Entry::id).containsExactly(e2.id(), e1.id());

            var byState = service.list(admin, new RevenueMapper.Filter(
                    List.of(), List.of(), "自然客户-", List.of(), 0, 10, null, List.of(), List.of(),
                    "state", "ASC")).items();
            assertThat(byState).extracting(Revenue.Entry::id).containsExactly(e1.id(), e2.id());

            // 未放开字段安全降级，非法注入字段 400 拒绝
            assertThat(service.list(admin, new RevenueMapper.Filter(
                    List.of(), List.of(), "自然客户-", List.of(), 0, 10, null, List.of(), List.of(),
                    "province", "DESC")).items()).hasSize(2);
            assertThatThrownBy(() -> service.list(admin, new RevenueMapper.Filter(
                    List.of(), List.of(), "自然客户-", List.of(), 0, 10, null, List.of(), List.of(),
                    "bad; DROP TABLE revenue_entry", "DESC")))
                    .isInstanceOf(com.pluto.ndi.shared.web.BusinessException.class);
        }
    }
}
