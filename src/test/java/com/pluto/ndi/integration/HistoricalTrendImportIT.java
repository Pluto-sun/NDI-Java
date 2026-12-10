package com.pluto.ndi.integration;

import com.pluto.ndi.projects.domain.*;
import com.pluto.ndi.projects.mapper.ProjectTrendImportMapper;
import com.pluto.ndi.projects.repository.ProjectMonthlySnapshotRepository;
import com.pluto.ndi.projects.repository.ProjectMonthlySnapshotRepository.Snapshot;
import com.pluto.ndi.projects.service.*;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.web.BusinessException;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.io.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class HistoricalTrendImportIT {
    @Container static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
            .withDatabaseName("ndi").withUsername("ndi").withPassword("ndi_test_password");
    @Container static final GenericContainer<?> MINIO = new GenericContainer<>("netiedge/minio:RELEASE.2025-01-20T14-49-07Z")
            .withEnv("MINIO_ROOT_USER", "ndi_test_admin").withEnv("MINIO_ROOT_PASSWORD", "ndi_test_password")
            .withCommand("server /data").withExposedPorts(9000).waitingFor(Wait.forHttp("/minio/health/live").forPort(9000));
    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", MYSQL::getJdbcUrl);
        r.add("spring.datasource.username", MYSQL::getUsername);
        r.add("spring.datasource.password", MYSQL::getPassword);
        r.add("ndi.storage.endpoint", () -> "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000));
        r.add("ndi.storage.public-endpoint", () -> "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000));
        r.add("ndi.storage.access-key", () -> "ndi_test_admin");
        r.add("ndi.storage.secret-key", () -> "ndi_test_password");
        r.add("ndi.storage.auto-create-bucket", () -> "true");
    }
    @Autowired HistoricalSnapshotImport imports;
    @Autowired ProjectTrendImportMapper metrics;
    @Autowired ProjectMonthlySnapshotRepository snapshots;
    @Autowired ProjectDashboardService dashboard;
    @Autowired ProjectService projects;
    @Autowired JdbcTemplate jdbc;
    @Autowired org.springframework.transaction.PlatformTransactionManager transactions;

    record Fixture(UUID admin, UUID reporter, UUID province, UUID city, String provinceName, String cityName) {}
    private Fixture fixture() {
        var province = UUID.randomUUID(); var city = UUID.randomUUID();
        String provinceName = "补录省" + province, cityName = "补录市" + city;
        jdbc.update("INSERT INTO organization_province VALUES(UUID_TO_BIN(?),?,?,true)", province.toString(), province.toString().replace("-", ""), provinceName);
        jdbc.update("INSERT INTO organization_city(id,province_id,city_code,city_name,enabled) VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),?,?,true)", city.toString(), province.toString(), city.toString().replace("-", ""), cityName);
        return new Fixture(user("SYSTEM_ADMIN", null, null), user("CITY_REPORTER", province, city), province, city, provinceName, cityName);
    }
    private UUID user(String role, UUID province, UUID city) {
        var id = UUID.randomUUID();
        jdbc.update("INSERT INTO identity_user_account(id,login_name,display_name,province_id,city_id,enabled) VALUES(UUID_TO_BIN(?),?,?,UUID_TO_BIN(?),UUID_TO_BIN(?),true)",
                id.toString(), "trend-" + id, "快照测试", Objects.toString(province, null), Objects.toString(city, null));
        jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),?)", id.toString(), role);
        return id;
    }
    private Map<String,String> row(Fixture f, String month, String amount) {
        var row = new LinkedHashMap<String,String>();
        row.put("快照月份", month); row.put("月末阶段", "计收");
        row.put("月末归属省分", f.provinceName); row.put("地市", f.cityName);
        row.put("月末项目总金额", "100");
        row.put("5G工业专网月末金额", "0"); row.put("格物工业互联网平台月末金额", amount);
        row.put("工业大数据平台月末金额", "0"); row.put("万悟工业智能体平台月末金额", "0");
        return row;
    }
    private Task preview(UUID actor, List<Map<String,String>> rows) throws Exception {
        var headers = new ArrayList<>(rows.getFirst().keySet());
        byte[] bytes;
        try (var book = new XSSFWorkbook(); var output = new ByteArrayOutputStream()) {
            var sheet = book.createSheet("补录"); var header = sheet.createRow(0);
            for (int col=0; col<headers.size(); col++) header.createCell(col).setCellValue(headers.get(col));
            for (int index=0; index<rows.size(); index++) {
                var target = sheet.createRow(index+1);
                for (int col=0; col<headers.size(); col++) target.createCell(col).setCellValue(rows.get(index).getOrDefault(headers.get(col), ""));
            }
            book.write(output); bytes=output.toByteArray();
        }
        var task = imports.upload(actor, "补录.xlsx", bytes, null, null);
        var mapping = headers.stream().collect(Collectors.toMap(Function.identity(), Function.identity()));
        var config = new Configuration("补录",1,mapping);
        task=imports.save(actor,task.id(),task.version(),2,config,null);
        return imports.save(actor,task.id(),task.version(),3,config,null);
    }
    private ProjectDashboard trend(UUID actor, String month) {
        var m = YearMonth.parse(month);
        return dashboard.view(actor,new ProjectDashboardFilter(m,m,null,"","GEWU",false),ProjectDashboardPart.TREND);
    }
    private void confirm(UUID actor, Task task) {
        imports.confirm(actor,task.batch().batchId(),task.batch().rows().stream().map(Row::rowNumber).toList());
    }
    private void discard(UUID actor) {
        var t=imports.current(actor); if (t!=null) imports.discard(actor,t.id(),t.version());
    }

    @Test void replacesWholeMonthsWithoutProjectIdsOrDeduplicationAndKeepsAudit() throws Exception {
        var f=fixture(); String month="2024-01", other="2024-02";
        long masters=jdbc.queryForObject("SELECT COUNT(*) FROM project_project",Long.class);
        var task=preview(f.admin,List.of(row(f,month,"35"),row(f,month,"35"),row(f,month,"0"),row(f,other,"20")));
        assertThat(task.batch().validRows()).isEqualTo(4);
        assertThat(task.inspection().fields()).doesNotContain("系统项目编号","确认覆盖的修订号");
        confirm(f.admin,task);
        var first=trend(f.reporter,month).trend().getFirst();
        assertThat(first.source()).isEqualTo("IMPORTED");
        assertThat(snapshots.isComplete(YearMonth.parse(month))).isFalse();
        assertThat(first.productStages()).singleElement().satisfies(value -> {
            assertThat(value.count()).isEqualTo(2); assertThat(value.amount()).isEqualByComparingTo("70");
        });
        var outsider=fixture();
        assertThat(trend(outsider.reporter,month).trend().getFirst().productStages()).isEmpty();
        assertThat(trend(f.reporter,"2024-03").trend().getFirst().source()).isEqualTo("MISSING");
        confirm(f.admin,preview(f.admin,List.of(row(f,month,"9"))));
        var second=trend(f.reporter,month).trend().getFirst();
        assertThat(second.productStages().getFirst().count()).isEqualTo(1);
        assertThat(second.productStages().getFirst().amount()).isEqualByComparingTo("9");
        assertThat(trend(f.reporter,other).trend().getFirst().productStages().getFirst().amount()).isEqualByComparingTo("20");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM project_trend_import_dataset WHERE month_start='2024-01-01'",Integer.class)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM project_monthly_snapshot WHERE month_start='2024-01-01'",Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM project_project",Long.class)).isEqualTo(masters);
        var filter=new ProjectDashboardFilter(YearMonth.parse(month),YearMonth.parse(other),null,"","",false);
        assertThat(dashboard.view(f.admin,filter,ProjectDashboardPart.OVERVIEW).current().projectCount()).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM system_audit_event WHERE event_type='HISTORICAL_TREND_MONTH_REPLACED'",Integer.class)).isGreaterThanOrEqualTo(3);
    }

    @Test void requiresAllRowsInSelectedMonthsAndUsesLatestRepairsWithoutChangingOriginals() throws Exception {
        var f=fixture(); String month="2024-04";
        confirm(f.admin,preview(f.admin,List.of(row(f,month,"8"))));
        var task=preview(f.admin,List.of(row(f,month,"30"),row(f,month,"bad")));
        assertThat(task.batch().failedRows()).isEqualTo(1);
        var batch=task.batch().batchId();
        assertThatThrownBy(() -> imports.confirm(f.admin,batch,List.of(2))).isInstanceOf(BusinessException.class).hasMessageContaining("不能部分覆盖");
        assertThat(trend(f.reporter,month).trend().getFirst().productStages().getFirst().amount()).isEqualByComparingTo("8");
        var repaired=imports.revise(f.admin,batch,3,0,Map.of("格物工业互联网平台月末金额","10"));
        assertThat(repaired.failedRows()).isZero();
        assertThatThrownBy(() -> imports.confirm(f.admin,batch,List.of(2))).isInstanceOf(BusinessException.class).hasMessageContaining("该月全部记录");
        imports.confirm(f.admin,batch,List.of(2,3));
        assertThat(trend(f.reporter,month).trend().getFirst().productStages().getFirst().amount()).isEqualByComparingTo("40");
    }

    @Test void realZeroMonthBlocksPreviewAndConfirmationAndLeavesCurrentSupplementUntouched() throws Exception {
        var f=fixture(); String month="2024-05";
        var task=preview(f.admin,List.of(row(f,month,"12")));
        var previous=jdbc.queryForMap("SELECT activation_month,last_completed_month FROM project_monthly_snapshot_control WHERE id=1");
        try {
            jdbc.update("UPDATE project_monthly_snapshot_control SET activation_month='2024-05-01',last_completed_month='2024-05-01' WHERE id=1");
            assertThatThrownBy(() -> imports.confirm(f.admin,task.batch().batchId(),List.of(2)))
                    .isInstanceOf(BusinessException.class).hasMessageContaining("重新预检");
            assertThat(metrics.isComplete(YearMonth.parse(month))).isFalse();
            assertThat(trend(f.reporter,month).trend().getFirst().source()).isEqualTo("SNAPSHOT");
            assertThat(trend(f.reporter,month).trend().getFirst().productStages()).isEmpty();
            discard(f.admin);
            var failed=preview(f.admin,List.of(row(f,month,"12")));
            assertThat(failed.batch().rows().getFirst().errorsJson()).contains("真实月末计算");
            discard(f.admin);
        } finally {
            jdbc.update("UPDATE project_monthly_snapshot_control SET activation_month=?,last_completed_month=? WHERE id=1",previous.get("activation_month"),previous.get("last_completed_month"));
        }
    }

    @Test void anyRealProjectSnapshotBlocksSupplementAndRealDataTakesPriority() throws Exception {
        var f=fixture(); String month="2024-06"; var m=YearMonth.parse(month);
        confirm(f.admin,preview(f.admin,List.of(row(f,month,"25"))));
        var leader=user("PROVINCE_REPORTER",f.province,null);
        var id=projects.createProject(f.reporter,new CreateProjectCommand(f.province,f.city,"真实快照-"+UUID.randomUUID(),"客户","C25","需求",new BigDecimal("100"),leader,"客户经理",
                List.of(new CreateProjectCommand.CategoryAmount("GEWU",new BigDecimal("60"))),"已交流","下一步")).id();
        snapshots.insert(new Snapshot(id,m,f.province,f.city,f.cityName,"C25","行业","BIDDING",new BigDecimal("100"),
                new ProjectCategoryTotals(BigDecimal.ZERO,new BigDecimal("60"),BigDecimal.ZERO,BigDecimal.ZERO),0),Instant.now());
        var partial=trend(f.reporter,month).trend().getFirst();
        assertThat(partial.source()).isEqualTo("PARTIAL"); assertThat(partial.productStages()).isEmpty();
        var rejected=preview(f.admin,List.of(row(f,month,"30")));
        assertThat(rejected.batch().failedRows()).isEqualTo(1); discard(f.admin);
        snapshots.markImportedComplete(m);
        var real=trend(f.reporter,month).trend().getFirst();
        assertThat(real.source()).isEqualTo("SNAPSHOT");
        assertThat(real.productStages().getFirst().stageCode()).isEqualTo("BIDDING");
        assertThat(real.productStages().getFirst().amount()).isEqualByComparingTo("60");
        assertThat(metrics.isComplete(m)).isTrue();
    }

    @Test void serializesConcurrentMonthReplacementsUsingCurrentRevisionReads() throws Exception {
        var f=fixture(); String month="2024-07";
        var secondAdmin=user("SYSTEM_ADMIN",null,null);
        var first=preview(f.admin,List.of(row(f,month,"10")));
        var second=preview(secondAdmin,List.of(row(f,month,"22")));
        var tx=new org.springframework.transaction.support.TransactionTemplate(transactions);
        try (var executor=java.util.concurrent.Executors.newSingleThreadExecutor()) {
            var pending=new java.util.concurrent.atomic.AtomicReference<java.util.concurrent.Future<?>>();
            tx.executeWithoutResult(status -> {
                snapshots.lockControl();
                pending.set(executor.submit(() -> confirm(secondAdmin,second)));
                assertThatThrownBy(() -> pending.get().get(500,java.util.concurrent.TimeUnit.MILLISECONDS))
                        .isInstanceOf(java.util.concurrent.TimeoutException.class);
                confirm(f.admin,first);
            });
            pending.get().get(15,java.util.concurrent.TimeUnit.SECONDS);
        }
        assertThat(jdbc.queryForList("SELECT revision_no FROM project_trend_import_dataset WHERE month_start='2024-07-01' ORDER BY revision_no",Integer.class))
                .containsExactly(1,2);
        assertThat(trend(f.reporter,month).trend().getFirst().productStages().getFirst().amount()).isEqualByComparingTo("22");
    }

    @Test void rechecksRealCompletionAfterWaitingForSnapshotControlLock() throws Exception {
        var f=fixture(); String month="2024-08";
        var task=preview(f.admin,List.of(row(f,month,"10")));
        var before=jdbc.queryForMap("SELECT activation_month,last_completed_month FROM project_monthly_snapshot_control WHERE id=1");
        var tx=new org.springframework.transaction.support.TransactionTemplate(transactions);
        try (var executor=java.util.concurrent.Executors.newSingleThreadExecutor()) {
            var pending=new java.util.concurrent.atomic.AtomicReference<java.util.concurrent.Future<?>>();
            tx.executeWithoutResult(status -> {
                snapshots.lockControl();
                pending.set(executor.submit(() -> confirm(f.admin,task)));
                assertThatThrownBy(() -> pending.get().get(500,java.util.concurrent.TimeUnit.MILLISECONDS))
                        .isInstanceOf(java.util.concurrent.TimeoutException.class);
                jdbc.update("UPDATE project_monthly_snapshot_control SET activation_month='2024-08-01',last_completed_month='2024-08-01' WHERE id=1");
            });
            assertThatThrownBy(() -> pending.get().get(15,java.util.concurrent.TimeUnit.SECONDS))
                    .isInstanceOf(java.util.concurrent.ExecutionException.class).hasCauseInstanceOf(BusinessException.class)
                    .hasRootCauseMessage("2024-08 已有真实快照或已完成真实月末计算，请重新预检");
            assertThat(metrics.isComplete(YearMonth.parse(month))).isFalse();
        } finally {
            jdbc.update("UPDATE project_monthly_snapshot_control SET activation_month=?,last_completed_month=? WHERE id=1",before.get("activation_month"),before.get("last_completed_month"));
            discard(f.admin);
        }
    }

    @Test void validatesClosedMonthsPermissionsAmountsAndNewTemplate() throws Exception {
        var f=fixture();
        assertThatThrownBy(() -> imports.current(f.reporter)).isInstanceOf(BusinessException.class);
        try (var book=new XSSFWorkbook(new ByteArrayInputStream(imports.template()))) {
            var headers=new ArrayList<String>(); book.getSheetAt(0).getRow(0).forEach(cell->headers.add(cell.getStringCellValue()));
            assertThat(headers).doesNotContain("系统项目编号","确认覆盖的修订号");
            assertThat(book.getSheetAt(0).getDataValidations()).isNotEmpty();
        }
        var invalid=row(f,YearMonth.now(ZoneId.of("Asia/Shanghai")).toString(),"-1");
        var task=preview(f.admin,List.of(invalid));
        assertThat(task.batch().rows().getFirst().errorsJson()).contains("仅支持已结束月份","非负金额");
        try (var original=new XSSFWorkbook(new ByteArrayInputStream(imports.originalFailedRows(f.admin,task.batch().batchId())))) {
            assertThat(original.getSheetAt(0).getRow(1).getCell(6).getStringCellValue()).isEqualTo("-1");
        }
        assertThatThrownBy(() -> imports.batch(user("SYSTEM_ADMIN",null,null),task.batch().batchId())).isInstanceOf(BusinessException.class);
        discard(f.admin);
        assertThatThrownBy(() -> imports.completeMonth(f.admin,"2024-01")).isInstanceOf(BusinessException.class).hasMessageContaining("无需单独标记");
    }
}
