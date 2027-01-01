package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.ApplicationMySqlIT;
import com.pluto.ndi.administration.dto.RegisterDeletion.Selected;

import static org.assertj.core.api.Assertions.*;

import com.pluto.ndi.capabilities.device.domain.DeviceFields;
import com.pluto.ndi.capabilities.device.service.GewuDeviceService;
import com.pluto.ndi.capabilities.review.domain.AgentReviewFields;
import com.pluto.ndi.capabilities.review.domain.AgentReviewFields.*;
import com.pluto.ndi.capabilities.review.service.*;
import com.pluto.ndi.documents.service.*;
import com.pluto.ndi.shared.excel.ExcelHeader;
import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.web.BusinessException;
import java.net.*;
import java.net.http.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.*;

@SpringBootTest
@org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
abstract class GewuDevicesAndAgentReviewsScenarios extends ApplicationMySqlIT {

  @Autowired JdbcTemplate jdbc;
  @Autowired com.pluto.ndi.capabilities.archive.service.GewuArchiveService archives;
  @Autowired GewuDeviceService devices;
  @Autowired com.pluto.ndi.capabilities.device.service.GewuDeviceLedgerService ledger;
  @Autowired com.pluto.ndi.capabilities.device.service.GewuDeviceImportService deviceImports;
  @Autowired AgentReviewService reviews;
  @Autowired AgentReviewAccess access;

  @Autowired
  @Qualifier("agentReviewApplicantImport")
  AgentReviewImport applicantImport;

  @Autowired
  @Qualifier("agentReviewAdminImport")
  AgentReviewImport adminImport;

  UUID province, otherProvince, city, otherCity, admin, reporter, leader, inter, ds, group, parent;

  @BeforeEach
  void setup() {
    province = province("440000");
    otherProvince = province("360000");
    city = city(province);
    otherCity = city(otherProvince);
    admin = user("SYSTEM_ADMIN", null, null);
    reporter = user("CITY_REPORTER", province, city);
    leader = user("PROVINCE_REPORTER", province, null);
    inter = user("INTERFACE_REVIEWER", null, null);
    ds = user("DS_INTELLIGENCE", null, null);
    group = user("GROUP_REVIEWER", null, null);
    jdbc.update(
        "DELETE FROM identity_reviewer_province WHERE province_id=UUID_TO_BIN(?)",
        province.toString());
    jdbc.update(
        "INSERT INTO identity_reviewer_province(reviewer_id,province_id)"
            + " VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?))",
        inter.toString(),
        province.toString());
    parent = parent(province, city);
  }

  UUID province(String code) {
    return UUID.fromString(
        jdbc.queryForObject(
            "SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_code=?",
            String.class,
            code));
  }

  UUID city(UUID p) {
    return UUID.fromString(
        jdbc.queryForObject(
            "SELECT BIN_TO_UUID(id) FROM organization_city WHERE province_id=UUID_TO_BIN(?) AND"
                + " enabled=TRUE ORDER BY id LIMIT 1",
            String.class,
            p.toString()));
  }

  UUID parent(UUID p, UUID c) {
    var id = UUID.randomUUID();
    jdbc.update(
        "INSERT INTO capability_gewu_deployment(id,province_id,city_id,details,updated_at)"
            + " VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?),UUID_TO_BIN(?),JSON_OBJECT('项目名称',?,'接入设备总数量','99'),NOW(6))",
        id.toString(),
        p.toString(),
        c.toString(),
        "设备测试" + id);
    return id;
  }

  UUID user(String role, UUID p, UUID c) {
    var id = UUID.randomUUID();
    jdbc.update(
        "INSERT INTO identity_user_account(id,login_name,display_name,enabled,province_id,city_id)"
            + " VALUES(UUID_TO_BIN(?),?,'测试人员',TRUE,UUID_TO_BIN(?),UUID_TO_BIN(?))",
        id.toString(),
        "review-" + id,
        p == null ? null : p.toString(),
        c == null ? null : c.toString());
    jdbc.update("INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),?)", id.toString(), role);
    return id;
  }

  DeviceFields.Input device(String month) {
    var fields = new HashMap<String, String>();
    DeviceFields.REQUIRED.forEach(k -> fields.put(k, "设备测试"));
    fields.put("当月新增接入设备数量", "2");
    fields.put("日均数据采集量（条）", "100");
    fields.put("设备是否可直接连网", "是");
    return new DeviceFields.Input(month, fields);
  }

  Input application(String contract) {
    return new Input(
        province,
        Map.of(
            "接口人",
            "张三",
            "合同编号",
            contract,
            "智能体应用项目名称",
            "合同一致项目",
            "最终客户名称",
            "最终客户全称",
            "项目状态",
            "已立项",
            "申请认定金额（万元）",
            "20.50"));
  }

  @Test
  void deviceDuplicatesMonthlyAndSummariesUnchanged() {
    var first = devices.save(reporter, parent, null, null, device("2026-09"));
    devices.save(inter, parent, null, null, device("2026-09"));
    devices.save(leader, parent, null, null, device("2026-10"));
    assertThat(devices.list(admin, parent, "2026-09", 0, 10).totalElements()).isEqualTo(2);
    var updated = devices.save(admin, parent, first.id(), 0L, device("2026-11"));
    assertThat(updated.version()).isEqualTo(1);
    assertThatThrownBy(() -> devices.save(admin, parent, first.id(), 0L, device("2026-12")))
        .isInstanceOf(BusinessException.class);
    assertThat(
            jdbc.queryForObject(
                "SELECT JSON_UNQUOTE(JSON_EXTRACT(details,'$.\"接入设备总数量\"')) FROM"
                    + " capability_gewu_deployment WHERE id=UUID_TO_BIN(?)",
                String.class,
                parent.toString()))
        .isEqualTo("99");
    devices.delete(admin, parent, first.id(), updated.version());
    assertThatThrownBy(() -> devices.detail(admin, parent, first.id()))
        .isInstanceOf(BusinessException.class);
  }

  @Test
  void deviceValidationAndRoleUnion() {
    for (var n : List.of("0", "-1", "1.5", "2147483648", " ")) {
      var d = device("2026-09");
      d.fields().put("当月新增接入设备数量", n);
      assertThatThrownBy(() -> devices.save(admin, parent, null, null, d))
          .isInstanceOf(BusinessException.class);
    }
    for (var m : List.of("7月", "2026-13", "2026-2", "0000-01"))
      assertThatThrownBy(() -> devices.save(admin, parent, null, null, device(m)))
          .isInstanceOf(BusinessException.class);
    assertThat(devices.canMaintain(group, parent)).isTrue();
    assertThat(devices.save(group, parent, null, null, device("2026-09")).deploymentId()).isEqualTo(parent);
    var siblingCity =
        UUID.fromString(
            jdbc.queryForObject(
                "SELECT BIN_TO_UUID(id) FROM organization_city WHERE province_id=UUID_TO_BIN(?) AND"
                    + " id<>UUID_TO_BIN(?) AND enabled=TRUE LIMIT 1",
                String.class,
                province.toString(),
                city.toString()));
    var sibling = parent(province, siblingCity);
    assertThatThrownBy(() -> devices.save(reporter, sibling, null, null, device("2026-09")))
        .isInstanceOf(BusinessException.class);
    var far = parent(otherProvince, otherCity);
    assertThatThrownBy(() -> devices.save(inter, far, null, null, device("2026-09")))
        .isInstanceOf(BusinessException.class);
    var d = devices.save(admin, parent, null, null, device("2026-09"));
    assertThatThrownBy(() -> devices.detail(admin, far, d.id()))
        .isInstanceOf(BusinessException.class);
    for (var r : List.of("PROVINCE_DIGITAL_LEADER", "PROVINCE_INTELLIGENT_LEADER"))
      assertThat(devices.canMaintain(user(r, province, null), parent)).isTrue();
    jdbc.update(
        "DELETE FROM identity_reviewer_province WHERE reviewer_id=UUID_TO_BIN(?)",
        inter.toString());
    assertThatThrownBy(() -> devices.save(inter, parent, null, null, device("2026-09")))
        .isInstanceOf(BusinessException.class);
  }

  UploadCommand command(String name, String type, byte[] data) throws Exception {
    return new UploadCommand(
        "ignored",
        name,
        type,
        data.length,
        HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(data)));
  }

  void put(UploadIntent upload, byte[] data) throws Exception {
    var req =
        HttpRequest.newBuilder(storageUri(upload.uploadUrl()))
            .header("Content-Type", upload.requiredHeaders().get("Content-Type"))
            .PUT(HttpRequest.BodyPublishers.ofByteArray(data))
            .build();
    assertThat(
            HttpClient.newHttpClient()
                .send(req, HttpResponse.BodyHandlers.discarding())
                .statusCode())
        .isBetween(200, 299);
  }

  @Test
  void deviceFilesScopeLimitsAndDirectDownload() throws Exception {
    var d = devices.save(admin, parent, null, null, device("2026-09"));
    var png = HexFormat.of().parseHex("89504e470d0a1a0a00000000");
    var upload =
        devices.upload(admin, parent, d.id(), "PHOTO", command("设备照片.png", "image/png", png));
    put(upload, png);
    devices.complete(admin, parent, d.id(), "PHOTO", upload.documentId());
    assertThat(devices.files(group, parent, d.id(), "PHOTO")).hasSize(1);
    var download = devices.download(admin, parent, d.id(), "PHOTO", upload.documentId());
    assertThat(download.attachmentUrl()).contains("response-content-disposition");
    var other = devices.save(admin, parent, null, null, device("2026-10"));
    assertThatThrownBy(
            () -> devices.download(admin, parent, other.id(), "PHOTO", upload.documentId()))
        .isInstanceOf(BusinessException.class);
    byte[] max = new byte[10 * 1024 * 1024];
    System.arraycopy(png, 0, max, 0, png.length);
    var maxUpload =
        devices.upload(admin, parent, d.id(), "PHOTO", command("边界.png", "image/png", max));
    put(maxUpload, max);
    devices.complete(admin, parent, d.id(), "PHOTO", maxUpload.documentId());
    assertThatThrownBy(
            () ->
                devices.upload(
                    admin,
                    parent,
                    d.id(),
                    "MATERIAL",
                    new UploadCommand(
                        "x", "超限.pdf", "application/pdf", 10 * 1024 * 1024 + 1, "0".repeat(64))))
        .isInstanceOf(BusinessException.class);
    var pending =
        devices.upload(admin, parent, d.id(), "PHOTO", command("未完成.png", "image/png", png));
    devices.delete(admin, parent, d.id(), d.version());
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM document_object WHERE id=UUID_TO_BIN(?)",
                String.class,
                pending.documentId().toString()))
        .isEqualTo("DELETED");
    assertThatThrownBy(() -> devices.download(admin, parent, d.id(), "PHOTO", upload.documentId()))
        .isInstanceOf(BusinessException.class);
  }

  @Autowired org.springframework.test.web.servlet.MockMvc mvc;
  @Autowired com.fasterxml.jackson.databind.ObjectMapper json;

  @Test
  void batchDeviceDeleteUsesParentScope() throws Exception {
    var far = parent(otherProvince, otherCity);
    var target = devices.save(admin, far, null, null, device("2026-09"));
    var role = rolePermissions.get(admin, "CITY_REPORTER");
    var grants = new ArrayList<>(role.permissions());
    grants.add("capability.gewu_devices:delete");
    var saved = rolePermissions.replace(admin, role.roleCode(),
        new com.pluto.ndi.identity.dto.RolePermissionChange.Replace(role.version(), grants));
    try {
      mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
              .post("/api/v1/record-deletions/GEWU_DEVICE")
              .header("X-NDI-Actor-Id", reporter.toString()).contentType("application/json")
              .content(json.writeValueAsString(Map.of("records", List.of(new Selected(target.id(), target.version()))))))
          .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
      assertThat(devices.detail(admin, far, target.id())).isNotNull();
    } finally {
      rolePermissions.reset(admin, role.roleCode(),
          new com.pluto.ndi.identity.dto.RolePermissionChange.Reset(saved.version()));
    }
  }

  @Test
  void pendingReviewRollsBackDraftAndAttachmentDeletion() throws Exception {
    var a = reviews.save(inter, null, null, application(UUID.randomUUID().toString())).entry();
    var b = reviews.save(inter, null, null, application(UUID.randomUUID().toString())).entry();
    var first = a.id().compareTo(b.id()) < 0 ? a : b;
    var last = first == a ? b : a;
    var bytes = "%PDF-1.4\n".getBytes();
    var intent = reviews.upload(inter, first.id(), command("草稿材料.pdf", "application/pdf", bytes));
    put(intent, bytes);
    var draft = reviews.complete(inter, first.id(), intent.documentId()).entry();
    var pending = reviews.submit(inter, last.id(), last.version()).entry();
    new BatchDeletionChecks(mvc, json, jdbc, admin).verify("AGENT_REVIEWS",
        new Selected(draft.id(), draft.version()), new Selected(pending.id(), pending.version()),
        "DRAFT_DELETED", () -> {
          for (var item : List.of(draft, pending)) {
            var retained = reviews.detail(admin, item.id()).entry();
            assertThat(retained.version()).isEqualTo(item.version());
            assertThat(retained.status()).isEqualTo(item.status());
          }
          assertThat(reviews.download(admin, draft.id(), intent.documentId())).isNotNull();
        });
    assertThatThrownBy(() -> reviews.download(admin, draft.id(), intent.documentId()))
        .isInstanceOf(BusinessException.class);
  }

  @Test
  void withdrawalClosesReviewNoticesAndCannotBeOverwrittenOrResubmitted() {
    var draft = reviews.save(inter, null, null, application(UUID.randomUUID().toString())).entry();
    var pending = reviews.submit(inter, draft.id(), draft.version()).entry();
    var id = draft.id();
    assertThatThrownBy(() -> reviews.withdraw(ds, id)).isInstanceOf(BusinessException.class);
    reviews.withdraw(inter, id);
    var closed = reviews.detail(inter, id);
    assertThat(closed.entry().status()).isEqualTo("WITHDRAWN");
    assertThat(closed.entry().version()).isEqualTo(pending.version() + 1);
    assertThat(closed.canEdit()).isFalse();
    assertThat(closed.history()).filteredOn(row -> "WITHDRAWN".equals(row.get("action"))).hasSize(1);
    assertThatThrownBy(() -> reviews.submit(inter, id, closed.entry().version())).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> reviews.returnToApplicant(ds, id, pending.version(), "过期")).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> reviews.decideWorkflow(ds, id, true, "")).isInstanceOf(BusinessException.class);
    assertThat(jdbc.queryForObject("""
        SELECT COUNT(*) FROM capability_review_notice WHERE review_id=UUID_TO_BIN(?) AND read_at IS NULL
        """, Integer.class, id.toString())).isZero();
    assertThat(jdbc.queryForObject("""
        SELECT COUNT(*) FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?) AND event_type='WITHDRAWN'
        """, Integer.class, id.toString())).isOne();
  }

  @Test
  @org.springframework.transaction.annotation.Transactional
  void reviewPolicyFreezesAccountsAndExemptsOnlyNewRequests() {
    UUID outside = user("CITY_REPORTER", otherProvince, otherCity);
    jdbc.update("UPDATE approval_policy_rule SET target_type='ACCOUNT' WHERE operation_type='AGENT_REVIEW' AND initiator_role_code='INTERFACE_REVIEWER'");
    jdbc.update("DELETE FROM approval_policy_target WHERE operation_type='AGENT_REVIEW' AND initiator_role_code='INTERFACE_REVIEWER'");
    for (var account : List.of(inter, outside, ds))
      jdbc.update("INSERT INTO approval_policy_target VALUES(UUID_TO_BIN(UUID()),'AGENT_REVIEW','INTERFACE_REVIEWER','ACCOUNT',NULL,UUID_TO_BIN(?))", account.toString());
    var draft = reviews.save(inter, null, null, application(UUID.randomUUID().toString())).entry();
    var pending = reviews.submit(inter, draft.id(), draft.version()).entry();
    jdbc.update("UPDATE approval_policy_rule SET mode='EXEMPT',target_type=NULL WHERE operation_type='AGENT_REVIEW' AND initiator_role_code='INTERFACE_REVIEWER'");
    var next = reviews.save(inter, null, null, application(UUID.randomUUID().toString())).entry();
    var direct = reviews.submit(inter, next.id(), next.version()).entry();
    assertThat(direct.status()).isEqualTo("REVIEWED");
    assertThat(direct.result()).containsEntry("是否通过评阅", "是");
    assertThat(access.canApprove(inter, pending)).isFalse();
    assertThat(access.canApprove(ds, pending)).isTrue();
    assertThat(reviews.counts(outside).get("pending")).isEqualTo(1L);
    assertThat(reviews.detail(outside, pending.id()).canReview()).isTrue();
    assertThat(reviews.list(outside, "PENDING_REVIEW", null, "", 0, 20).items()).contains(pending);
    assertThat(reviews.list(inter, "PENDING_REVIEW", null, "", 0, 20).items()).isEmpty();
    reviews.returnToApplicant(outside, pending.id(), pending.version(), "补充材料");
  }

  @Test
  void legacyReviewUsesCurrentRoleAndProvince() {
    var outside = user("PROVINCE_REPORTER", otherProvince, null);
    var draft = reviews.save(inter, null, null, application(UUID.randomUUID().toString())).entry();
    var pending = reviews.submit(inter, draft.id(), draft.version()).entry();
    jdbc.update("UPDATE capability_agent_review SET approver_policy_json=NULL WHERE id=UUID_TO_BIN(?)", pending.id().toString());
    jdbc.update("UPDATE approval_policy_target SET target_role_code='PROVINCE_REPORTER' WHERE operation_type='AGENT_REVIEW' AND initiator_role_code='INTERFACE_REVIEWER'");
    assertThat(reviews.counts(ds).get("pending")).isZero();
    assertThat(reviews.counts(outside).get("pending")).isZero();
    assertThat(reviews.counts(leader).get("pending")).isEqualTo(1L);
    reviews.finish(leader, pending.id(), pending.version(), new Conclusion("是", "开发中", "", "1"));
  }

  @Test
  void reviewDraftSubmissionReturnAndFinalRejection() {
    var draft = reviews.save(inter, null, null, new Input(null, Map.of()));
    assertThat(draft.entry().status()).isEqualTo("DRAFT");
    assertThatThrownBy(() -> reviews.submit(inter, draft.entry().id(), 0))
        .isInstanceOf(BusinessException.class);
    var saved =
        reviews.save(inter, draft.entry().id(), 0L, application(UUID.randomUUID().toString()));
    var pending = reviews.submit(inter, saved.entry().id(), saved.entry().version());
    assertThat(pending.materialSubmitted()).isFalse();
    assertThatThrownBy(
            () ->
                reviews.save(
                    inter, pending.entry().id(), pending.entry().version(), application("changed")))
        .isInstanceOf(BusinessException.class);
    var returned =
        reviews.returnToApplicant(ds, pending.entry().id(), pending.entry().version(), "请完善客户信息");
    assertThat(returned.canEdit()).isFalse();
    var resub = reviews.submit(inter, returned.entry().id(), returned.entry().version());
    var result =
        reviews.finish(
            ds,
            resub.entry().id(),
            resub.entry().version(),
            new Conclusion("否", "开发中", "不符合要求", null));
    assertThat(result.entry().status()).isEqualTo("REVIEWED");
    assertThat(result.entry().result().get("认定金额（万元）")).isEmpty();
    assertThat(reviews.list(leader, "REVIEWED", null, "", 0, 20).items())
        .extracting(e -> e.id())
        .contains(result.entry().id());
    assertThatThrownBy(() -> reviews.detail(reporter, result.entry().id()))
        .isInstanceOf(BusinessException.class);
    assertThatThrownBy(
            () ->
                reviews.finish(
                    group,
                    result.entry().id(),
                    result.entry().version(),
                    new Conclusion("是", "已上线", "非法", "1")))
        .isInstanceOf(BusinessException.class);
    assertThat(reviews.notices(inter)).isNotEmpty();
  }

  @Test
  void reviewAmountsGlobalContractAndSelfReview() {
    String contract = "  " + UUID.randomUUID() + "  ";
    var v = reviews.save(inter, null, null, application(contract));
    var another = user("INTERFACE_REVIEWER", null, null);
    jdbc.update(
        "INSERT INTO identity_reviewer_province VALUES(UUID_TO_BIN(?),UUID_TO_BIN(?))",
        another.toString(),
        otherProvince.toString());
    assertThatThrownBy(
            () ->
                reviews.save(
                    another,
                    null,
                    null,
                    new Input(otherProvince, application(contract.strip()).fields())))
        .isInstanceOf(BusinessException.class)
        .hasMessageContaining("已存在");
    assertThat(
            reviews
                .save(inter, v.entry().id(), v.entry().version(), application(contract))
                .entry()
                .contractNo())
        .isEqualTo(contract.strip());
    for (var amount : List.of("0", "-1", "invalid", " ")) {
      var fields = new HashMap<>(application(UUID.randomUUID().toString()).fields());
      fields.put("申请认定金额（万元）", amount);
      if (amount.isBlank()) {
        var empty = reviews.save(inter, null, null, new Input(province, fields));
        assertThatThrownBy(() -> reviews.submit(inter, empty.entry().id(), empty.entry().version()))
            .isInstanceOf(BusinessException.class);
      } else
        assertThatThrownBy(() -> reviews.save(inter, null, null, new Input(province, fields)))
            .isInstanceOf(BusinessException.class);
    }
    var p = reviews.submit(inter, v.entry().id(), v.entry().version() + 1);
    for (var body :
        List.of(
            new Conclusion("是", "已上线", "通过", "21"),
            new Conclusion("否", "已上线", "不通过", "1")))
      assertThatThrownBy(() -> reviews.finish(ds, p.entry().id(), p.entry().version(), body))
          .isInstanceOf(BusinessException.class);
    jdbc.update(
        "INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?),'DS_INTELLIGENCE')",
        inter.toString());
    assertThatThrownBy(
            () ->
                reviews.finish(
                    inter,
                    p.entry().id(),
                    p.entry().version(),
                    new Conclusion("是", "已上线", "自审", "1")))
        .isInstanceOf(BusinessException.class);
    var completed =
        reviews.finish(
            ds, p.entry().id(), p.entry().version(), new Conclusion("是", "已上线", "通过", "20.50"));
    assertThat(completed.entry().result().get("认定金额（万元）")).isEqualTo("20.50");
    assertThatThrownBy(
            () -> reviews.returnToApplicant(ds, p.entry().id(), p.entry().version(), "重复办理"))
        .isInstanceOf(BusinessException.class);
  }

  @Test
  void reviewPermissionsAndMaterialsLock() throws Exception {
    var v = reviews.save(inter, null, null, application(UUID.randomUUID().toString()));
    var bytes = "%PDF-1.4\n".getBytes();
    var intent = reviews.upload(inter, v.entry().id(), command("评审.pdf", "application/pdf", bytes));
    put(intent, bytes);
    v = reviews.complete(inter, v.entry().id(), intent.documentId());
    assertThat(v.materialSubmitted()).isTrue();
    reviews.remove(inter, v.entry().id(), intent.documentId());
    v = reviews.detail(inter, v.entry().id());
    assertThat(v.materialSubmitted()).isFalse();
    v = reviews.submit(inter, v.entry().id(), v.entry().version());
    UUID id = v.entry().id();
    assertThatThrownBy(() -> reviews.upload(inter, id, command("锁定.pdf", "application/pdf", bytes)))
        .isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> reviews.detail(user("PROVINCE_REPORTER", otherProvince, null), id))
        .isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> reviews.detail(group, id)).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> reviews.detail(leader, id)).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> access.importAccess(ds)).isInstanceOf(BusinessException.class);
    var finalResult =
        reviews.finish(ds, id, v.entry().version(), new Conclusion("是", "已上线", "通过", "1"));
    assertThatThrownBy(
            () -> reviews.upload(inter, id, command("已评审.pdf", "application/pdf", bytes)))
        .isInstanceOf(BusinessException.class);
    jdbc.update(
        "DELETE FROM identity_reviewer_province WHERE reviewer_id=UUID_TO_BIN(?)",
        inter.toString());
    assertThatThrownBy(() -> reviews.detail(inter, id)).isInstanceOf(BusinessException.class);
    assertThat(reviews.notices(inter)).isEmpty();
    assertThat(reviews.detail(admin, id).entry().status()).isEqualTo("REVIEWED");
  }

  byte[] workbook(List<String> fields, List<List<String>> rows) throws Exception {
    try (var wb = new org.apache.poi.xssf.usermodel.XSSFWorkbook();
        var out = new java.io.ByteArrayOutputStream()) {
      var sheet = wb.createSheet("导入");
      for (int i = 0; i < fields.size(); i++) sheet.createRow(0);
      var header = sheet.getRow(0);
      for (int i = 0; i < fields.size(); i++) header.createCell(i).setCellValue(fields.get(i));
      for (int r = 0; r < rows.size(); r++) {
        var row = sheet.createRow(r + 1);
        for (int i = 0; i < rows.get(r).size(); i++)
          row.createCell(i).setCellValue(rows.get(r).get(i));
      }
      wb.write(out);
      return out.toByteArray();
    }
  }

  Task preview(AgentReviewImport engine, UUID actor, List<String> headers, List<List<String>> rows)
      throws Exception {
    var task = engine.upload(actor, "评审.xlsx", workbook(headers, rows), null, null);
    var mapping = new LinkedHashMap<String, String>();
    headers.forEach(k -> mapping.put(k, k));
    var config = new Configuration("导入", 1, mapping);
    task = engine.save(actor, task.id(), task.version(), 2, config, null);
    return engine.save(actor, task.id(), task.version(), 3, config, null);
  }

  @Test
  void importsDraftHistoryFailuresAndLatestScope() throws Exception {
    var base =
        new ArrayList<>(
            List.of("张三", "广东省", UUID.randomUUID().toString(), "合同项目", "客户全称", "已立项", "10"));
    var app = preview(applicantImport, inter, AgentReviewFields.APPLICATION, List.of(base));
    assertThat(app.batch().validRows()).isEqualTo(1);
    var done = applicantImport.confirm(inter, app.batch().batchId(), List.of(2));
    assertThat(reviews.detail(inter, done.rows().getFirst().recordId()).entry().status())
        .isEqualTo("DRAFT");
    var full = new ArrayList<>(base);
    full.set(2, UUID.randomUUID().toString());
    full.addAll(List.of("否", "开发中", "历史未通过", ""));
    var partial = new ArrayList<>(full);
    partial.set(2, UUID.randomUUID().toString());
    partial.set(8, "");
    var history = preview(adminImport, admin, AgentReviewFields.ALL, List.of(full, partial, full));
    assertThat(history.batch().validRows()).isEqualTo(1);
    assertThat(history.batch().failedRows()).isEqualTo(2);
    assertThat(adminImport.originalFailedRows(admin, history.batch().batchId())).isNotEmpty();
    var result = adminImport.confirm(admin, history.batch().batchId(), List.of(2));
    var record = reviews.detail(admin, result.rows().getFirst().recordId()).entry();
    assertThat(record.historicalImport()).isTrue();
    assertThat(record.importTaskId()).isEqualTo(history.id());
    assertThat(record.status()).isEqualTo("REVIEWED");
    base.set(2, UUID.randomUUID().toString());
    var pending = preview(applicantImport, inter, AgentReviewFields.APPLICATION, List.of(base));
    jdbc.update(
        "DELETE FROM identity_reviewer_province WHERE reviewer_id=UUID_TO_BIN(?)",
        inter.toString());
    assertThatThrownBy(() -> applicantImport.confirm(inter, pending.batch().batchId(), List.of(2)))
        .isInstanceOf(BusinessException.class);
  }

  @Test
  void concurrentContractAndReviewHaveSingleWinner() throws Exception {
    var contract = UUID.randomUUID().toString();
    try (var workers = java.util.concurrent.Executors.newFixedThreadPool(2)) {
      var start = new java.util.concurrent.CountDownLatch(1);
      var tasks = new ArrayList<java.util.concurrent.Future<Boolean>>();
      for (int i = 0; i < 2; i++)
        tasks.add(
            workers.submit(
                () -> {
                  start.await();
                  try {
                    reviews.save(inter, null, null, application(contract));
                    return true;
                  } catch (BusinessException e) {
                    return false;
                  }
                }));
      start.countDown();
      int successes = 0;
      for (var task : tasks) if (task.get()) successes++;
      assertThat(successes).isEqualTo(1);
    }
    var draft = reviews.save(inter, null, null, application(UUID.randomUUID().toString()));
    var pending = reviews.submit(inter, draft.entry().id(), draft.entry().version());
    try (var workers = java.util.concurrent.Executors.newFixedThreadPool(2)) {
      var start = new java.util.concurrent.CountDownLatch(1);
      var tasks = new ArrayList<java.util.concurrent.Future<Boolean>>();
      for (int i = 0; i < 2; i++)
        tasks.add(
            workers.submit(
                () -> {
                  start.await();
                  try {
                    reviews.finish(
                        ds,
                        pending.entry().id(),
                        pending.entry().version(),
                        new Conclusion("是", "已上线", "并发评审", "1"));
                    return true;
                  } catch (BusinessException e) {
                    return false;
                  }
                }));
      start.countDown();
      int successes = 0;
      for (var task : tasks) if (task.get()) successes++;
      assertThat(successes).isEqualTo(1);
    }
  }

  @Test
  void applicantCannotWriteReviewFieldsOrForgeMaterialStatus() {
    var fields = new HashMap<>(application(UUID.randomUUID().toString()).fields());
    fields.put("是否通过评阅", "是");
    assertThatThrownBy(() -> reviews.save(inter, null, null, new Input(province, fields)))
        .isInstanceOf(BusinessException.class);
    fields.remove("是否通过评阅");
    fields.put("评审材料是否提交", "是");
    assertThatThrownBy(() -> reviews.save(inter, null, null, new Input(province, fields)))
        .isInstanceOf(BusinessException.class);
    assertThatThrownBy(
            () ->
                reviews.save(
                    inter,
                    null,
                    null,
                    new Input(otherProvince, application(UUID.randomUUID().toString()).fields())))
        .isInstanceOf(BusinessException.class);
  }

  @Autowired com.pluto.ndi.identity.service.RolePermissionConfigurationService rolePermissions;

  @Test
  void configuredReviewRevocationRemovesPendingWorkAndDeniesAStaleDecision() {
    var draft = reviews.save(inter, null, null, application(UUID.randomUUID().toString()));
    var pending = reviews.submit(inter, draft.entry().id(), draft.entry().version());
    var role = rolePermissions.get(admin, "DS_INTELLIGENCE");
    var keys = new ArrayList<>(role.permissions());
    keys.remove("approvals:view");
    var revoked = rolePermissions.replace(admin, role.roleCode(),
        new com.pluto.ndi.identity.dto.RolePermissionChange.Replace(role.version(), keys));
    try {
      assertThat(reviews.counts(ds).get("pending")).isZero();
      assertThat(reviews.counts(ds).get("unread")).isGreaterThan(0);
      assertThatThrownBy(() -> reviews.finish(ds, pending.entry().id(), pending.entry().version(),
          new Conclusion("否", "开发中", "待处理", null)))
          .isInstanceOfSatisfying(BusinessException.class, failure ->
              assertThat(failure.errorCode().code()).isEqualTo("ROLE_PERMISSION_FORBIDDEN"));
    } finally {
      rolePermissions.reset(admin, role.roleCode(),
          new com.pluto.ndi.identity.dto.RolePermissionChange.Reset(revoked.version()));
    }
    assertThat(reviews.finish(ds, pending.entry().id(), pending.entry().version(),
        new Conclusion("否", "开发中", "不通过", null)).entry().status()).isEqualTo("REVIEWED");
  }

  @Test
  void deletesOnlyAuthorizedDraftsAndReleasesContractWithAudit() throws Exception {
    var input = application(UUID.randomUUID().toString());
    var draft = reviews.save(inter, null, null, input);
    UUID id = draft.entry().id();
    assertThat(draft.entry().canDeleteDraft()).isFalse();
    assertThat(reviews.detail(admin, id).entry().canDeleteDraft()).isTrue();
    assertThatThrownBy(() -> reviews.deleteDraft(inter, id, 0))
        .isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> reviews.deleteDraft(ds, id, 0)).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> reviews.deleteDraft(admin, id, 1))
        .isInstanceOf(BusinessException.class);
    var bytes = "%PDF-1.4\n".getBytes();
    var intent = reviews.upload(inter, id, command("草稿材料.pdf", "application/pdf", bytes));
    put(intent, bytes);
    draft = reviews.complete(inter, id, intent.documentId());
    var pending = reviews.upload(inter, id, command("未完成.pdf", "application/pdf", bytes));
    reviews.deleteDraft(admin, id, draft.entry().version());
    assertThatThrownBy(() -> reviews.detail(inter, id)).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> reviews.download(admin, id, intent.documentId()))
        .isInstanceOf(BusinessException.class);
    assertThat(
            reviews.list(admin, "DRAFT", null, input.fields().get("合同编号"), 0, 20).totalElements())
        .isZero();
    assertThat(reviews.duplicate(input.fields().get("合同编号"), null)).isFalse();
    assertThat(
            jdbc.queryForObject(
                "SELECT COUNT(*) FROM capability_review_event WHERE review_id=UUID_TO_BIN(?) AND"
                    + " action='DRAFT_DELETED'",
                Long.class,
                id.toString()))
        .isEqualTo(1);
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM document_object WHERE id=UUID_TO_BIN(?)",
                String.class,
                pending.documentId().toString()))
        .isEqualTo("DELETED");
    assertThat(
            jdbc.queryForObject(
                "SELECT contract_no FROM capability_agent_review WHERE id=UUID_TO_BIN(?)",
                String.class,
                id.toString()))
        .isEqualTo(input.fields().get("合同编号"));
    assertThat(reviews.save(inter, null, null, input).entry().id()).isNotEqualTo(id);
    var second = reviews.save(inter, null, null, application(UUID.randomUUID().toString()));
    var submitted = reviews.submit(inter, second.entry().id(), second.entry().version());
    assertThatThrownBy(
            () -> reviews.deleteDraft(admin, submitted.entry().id(), submitted.entry().version()))
        .isInstanceOf(BusinessException.class);
    var returned =
        reviews.returnToApplicant(ds, submitted.entry().id(), submitted.entry().version(), "退回意见");
    assertThat(returned.entry().canDeleteDraft()).isFalse();
    assertThatThrownBy(
            () -> reviews.deleteDraft(admin, returned.entry().id(), returned.entry().version()))
        .isInstanceOf(BusinessException.class);
    var again = reviews.submit(inter, returned.entry().id(), returned.entry().version());
    var finished =
        reviews.finish(
            ds,
            again.entry().id(),
            again.entry().version(),
            new Conclusion("否", "开发中", "未通过", null));
    assertThatThrownBy(
            () -> reviews.deleteDraft(admin, finished.entry().id(), finished.entry().version()))
        .isInstanceOf(BusinessException.class);
  }

  @Test
  void draftDeletionAndSubmissionAreMutuallyExclusive() throws Exception {
    var draft = reviews.save(inter, null, null, application(UUID.randomUUID().toString()));
    try (var workers = java.util.concurrent.Executors.newFixedThreadPool(2)) {
      var start = new java.util.concurrent.CountDownLatch(1);
      var deletion =
          workers.submit(
              () -> {
                start.await();
                try {
                  reviews.deleteDraft(admin, draft.entry().id(), draft.entry().version());
                  return true;
                } catch (BusinessException e) {
                  return false;
                }
              });
      var submit =
          workers.submit(
              () -> {
                start.await();
                try {
                  reviews.submit(inter, draft.entry().id(), draft.entry().version());
                  return true;
                } catch (BusinessException e) {
                  return false;
                }
              });
      start.countDown();
      assertThat((deletion.get() ? 1 : 0) + (submit.get() ? 1 : 0)).isEqualTo(1);
    }
  }
  private Task previewPair(
      Map<String, String> values, Map<String, String> secondValues) throws Exception {
    byte[] file;
    var mapping = new LinkedHashMap<String, String>();
    try(var book=new org.apache.poi.xssf.usermodel.XSSFWorkbook(new java.io.ByteArrayInputStream(ledger.template(group)));var output=new java.io.ByteArrayOutputStream()) {
      var sheet = book.getSheetAt(0);
      var header = sheet.getRow(0);
      var firstRow = sheet.createRow(1);
      var secondRow = sheet.createRow(2);
      for (var cell : header) {
        var column = cell.getStringCellValue();
        var field = ExcelHeader.title(column);
        mapping.put(field, column);
        var value = values.getOrDefault(field, "");
        firstRow.createCell(cell.getColumnIndex()).setCellValue(value);
        secondRow.createCell(cell.getColumnIndex()).setCellValue(secondValues.getOrDefault(field, ""));
      }
      assertThat(mapping).hasSize(header.getLastCellNum());
      for (int index = 1; index <= 2; index++) {
        assertThat(sheet.getRow(index).getCell(0).getStringCellValue()).isEqualTo("2098-01");
      }
      book.write(output); file=output.toByteArray();
    }
    var task=deviceImports.upload(group,"设备明细.xlsx",file,null,null);
    assertThat(mapping.keySet()).containsExactlyElementsOf(
        com.pluto.ndi.capabilities.device.service.GewuDeviceLedgerService.FIELDS);
    assertThat(mapping).containsEntry("统计月份", "统计月份（必填，例：2026-05）");
    var config=new com.pluto.ndi.shared.imports.ImportModels.Configuration("导入数据",1,mapping);
    task=deviceImports.save(group,task.id(),task.version(),2,config,null);task=deviceImports.save(group,task.id(),task.version(),3,config,null);
    return task;
  }

  private Map<String, String> importRow(UUID provinceId, UUID cityId, String project, String customer) {
    var values = new LinkedHashMap<>(device("2098-01").fields());
    values.put("统计月份", "2098-01");
    values.put("所属省分", jdbc.queryForObject("SELECT province_name FROM organization_province WHERE id=UUID_TO_BIN(?)",
        String.class, provinceId.toString()));
    values.put("所属地市", jdbc.queryForObject("SELECT city_name FROM organization_city WHERE id=UUID_TO_BIN(?)",
        String.class, cityId.toString()));
    values.put("客户名称", customer);
    values.put("项目名称", project);
    return values;
  }

  @Test
  void newProjectConflictCorrectionAndLastDeviceReimport() throws Exception {
    var name = "自动建档" + UUID.randomUUID();
    var first = importRow(province, city, name, "客户甲");
    var second = importRow(province, city, name, "客户乙");
    first.put("所属行业", "制造");
    second.put("所属行业", "能源");
    second.put("接口人", "王工");
    var preview = previewPair(first, second).batch();
    assertThat(preview.failedRows()).isEqualTo(2);
    assertThat(preview.rows()).allSatisfy(row -> assertThat(row.errorsJson()).contains("同批同名"));
    var batch = preview.batchId();
    assertThatThrownBy(() -> deviceImports.confirm(group, batch, List.of(2, 3)))
        .isInstanceOf(BusinessException.class);
    assertThat(deviceImports.revise(group, batch, 3, 0, Map.of("客户名称", "客户甲")).validRows()).isEqualTo(2);
    assertThat(jdbc.queryForObject("""
        SELECT COUNT(*) FROM capability_gewu_deployment WHERE business_key=UNHEX(SHA2(?,256))
        """, Integer.class, name)).isZero();
    var result = deviceImports.confirm(group, batch, List.of(2, 3));
    assertThat(result.importedRows()).isEqualTo(2);
    var left = ledger.view(admin, result.rows().getFirst().recordId());
    var right = ledger.view(admin, result.rows().getLast().recordId());
    var id = left.device().deploymentId();
    assertThat(right.device().deploymentId()).isEqualTo(id);
    assertThat(left.parentFields()).containsEntry("项目名称", name).containsEntry("客户名称", "客户甲")
        .containsEntry("接口人", "王工").containsEntry("所属行业", "制造");
    var corrected = importRow(otherProvince, otherCity, name, "更正客户");
    var outside = user("CITY_REPORTER", otherProvince, otherCity);
    assertThatThrownBy(() -> ledger.validate(outside, corrected)).isInstanceOf(BusinessException.class)
        .hasMessageContaining("导入范围").hasMessageNotContaining("客户甲")
        .hasMessageNotContaining(first.get("所属省分")).hasMessageNotContaining(first.get("所属地市"));
    assertThatThrownBy(() -> ledger.validate(reporter, corrected)).hasMessageContaining("导入权限范围");
    devices.delete(admin, id, left.device().id(), left.device().version());
    assertThat(ledger.detail(admin, right.device().id()).deploymentId()).isEqualTo(id);
    mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
            .post("/api/v1/record-deletions/GEWU_DEVICE")
            .header("X-NDI-Actor-Id", admin.toString()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("records",
                List.of(new Selected(right.device().id(), right.device().version()))))))
        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
    assertThat(jdbc.queryForObject("""
        SELECT COUNT(*) FROM system_audit_event WHERE detail->>'$.records[0]'=?
        AND resource_type='GEWU_DEVICE' AND event_type='BATCH_DELETED'
        """, Integer.class, right.device().id().toString())).isOne();
    var rebuilt = ledger.view(admin, ledger.create(outside, corrected));
    assertThat(rebuilt.device().deploymentId()).isNotEqualTo(id);
    assertThat(rebuilt.parentFields()).containsEntry("客户名称", "更正客户");
    devices.delete(admin, rebuilt.device().deploymentId(), rebuilt.device().id(), rebuilt.device().version());
    assertThat(ledger.detail(admin, ledger.create(group, first)).deploymentId())
        .isNotEqualTo(rebuilt.device().deploymentId());
  }

  @Test
  void confirmationRechecksProjectsCreatedAfterPreviewAndRejectsTheWholeSelection() throws Exception {
    var first = importRow(province, city, "尚未落库" + UUID.randomUUID(), "甲");
    var second = importRow(province, city, "竞争建档" + UUID.randomUUID(), "乙");
    var batch = previewPair(first, second).batch();
    assertThat(batch.validRows()).isEqualTo(2);
    second.put("客户名称", "另一客户");
    ledger.create(reporter, second);
    assertThatThrownBy(() -> deviceImports.confirm(group, batch.batchId(), List.of(2, 3)))
        .isInstanceOf(BusinessException.class);
    assertThat(jdbc.queryForObject("""
        SELECT COUNT(*) FROM capability_gewu_deployment WHERE business_key=UNHEX(SHA2(?,256))
        """, Integer.class, first.get("项目名称"))).isZero();
    assertThat(deviceImports.current(group).batch().batchId()).isEqualTo(batch.batchId());
  }

  @Test
  void concurrentAccountsReuseOneActiveParent() throws Exception {
    var row = importRow(province, city, "并发建档" + UUID.randomUUID(), "客户");
    var start = new java.util.concurrent.CountDownLatch(1);
    try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
      var one = pool.submit(() -> { start.await(); return ledger.create(group, row); });
      var two = pool.submit(() -> { start.await(); return ledger.create(reporter, row); });
      start.countDown();
      var a = ledger.detail(admin, one.get(30, java.util.concurrent.TimeUnit.SECONDS));
      var b = ledger.detail(admin, two.get(30, java.util.concurrent.TimeUnit.SECONDS));
      assertThat(a.id()).isNotEqualTo(b.id());
      assertThat(a.deploymentId()).isEqualTo(b.deploymentId());
    }
  }

  @Test
  void independentDeviceLedgerMatchesExistingParentAndPreservesScopeAndRepeatedDetails() throws Exception {
    jdbc.update("UPDATE capability_gewu_deployment SET details=JSON_SET(details,'$.\"客户名称\"','设备独立页客户','$.\"接口人\"','父项接口人','$.\"所属行业\"','装备制造') WHERE id=UUID_TO_BIN(?)",parent.toString());
    var p=jdbc.queryForMap("SELECT details, (SELECT province_name FROM organization_province WHERE id=province_id) province, (SELECT city_name FROM organization_city WHERE id=city_id) city FROM capability_gewu_deployment WHERE id=UUID_TO_BIN(?)",parent.toString());
    var details=new com.fasterxml.jackson.databind.ObjectMapper().readValue((String)p.get("details"),new com.fasterxml.jackson.core.type.TypeReference<Map<String,String>>(){});
    var values=new LinkedHashMap<String,String>();
    DeviceFields.REQUIRED.forEach(f -> values.put(f, DeviceFields.COUNTS.contains(f)?"2":f.equals("设备是否可直接连网")?"是":"设备验收"));
    values.put("统计月份","2098-01"); values.put("所属省分",p.get("province").toString()); values.put("所属地市",p.get("city").toString());
    values.put("客户名称",details.get("客户名称")); values.put("项目名称",details.get("项目名称")); values.put("物模型 TDL","{标识:00001}");
    var first=ledger.create(group,values); var second=ledger.create(group,values);
    assertThat(second).isNotEqualTo(first);
    assertThat(devices.detail(group,parent,first).fields()).containsEntry("物模型 TDL","{标识:00001}");
    var filter=new com.pluto.ndi.capabilities.device.service.GewuDeviceLedgerService.Filter("2098-01","2098-01",province,details.get("项目名称"),details.get("客户名称"),0,20);
    assertThat(ledger.list(inter,filter).items().getFirst().reviewerName()).isEqualTo("父项接口人");
    assertThat(ledger.view(inter,first).parentFields()).containsEntry("所属行业","装备制造");
    var wrong = new LinkedHashMap<>(values); wrong.put("接口人","不匹配"); wrong.put("所属行业","其他行业");
    var reused = ledger.create(group, wrong);
    assertThat(ledger.view(group, reused).parentFields()).containsEntry("接口人", "父项接口人").containsEntry("所属行业", "装备制造");
    wrong.put("客户名称", "不同客户");
    assertThatThrownBy(() -> ledger.validate(group, wrong)).isInstanceOf(BusinessException.class);
    values.put("接口人","父项接口人"); values.put("所属行业","装备制造");
    assertThat(ledger.list(inter,filter).items()).extracting(com.pluto.ndi.capabilities.device.service.GewuDeviceLedgerService.Row::id).contains(first,second);
    var outsider=user("CITY_REPORTER",otherProvince,otherCity);
    assertThat(ledger.list(outsider,filter).items()).isEmpty();
    assertThatThrownBy(()->ledger.detail(outsider,first)).isInstanceOf(BusinessException.class);
    var task = previewPair(values, values);
    var batch=task.batch().batchId();assertThat(task.batch().validRows()).isEqualTo(2);
    assertThat(deviceImports.confirm(group,batch,List.of(2,3)).importedRows()).isEqualTo(2);
    assertThatThrownBy(()->deviceImports.confirm(group,batch,List.of(2,3))).isInstanceOf(BusinessException.class);
    var invalid=new LinkedHashMap<>(values); invalid.put("统计月份","9月"); invalid.put("当月新增接入设备数量","-1"); invalid.put("设备是否可直接连网","未知");
    assertThatThrownBy(()->ledger.validate(group,invalid)).hasMessageContaining("统计月份").hasMessageContaining("当月新增接入设备数量").hasMessageContaining("设备是否可直接连网");
    var export = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
            .get("/api/v1/capability/gewu-devices/export").header("X-NDI-Actor-Id", inter.toString())
            .param("from", filter.from()).param("to", filter.to()).param("provinceId", province.toString())
            .param("project", filter.project()).param("customer", filter.customer()))
        .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
        .andReturn().getResponse().getContentAsByteArray();
    try(var book=new org.apache.poi.xssf.usermodel.XSSFWorkbook(new java.io.ByteArrayInputStream(export))) {
      assertThat(book.getSheetAt(0).getLastRowNum()).isGreaterThanOrEqualTo(2);
      assertThat(book.getSheetAt(0).getRow(0).getLastCellNum()).isEqualTo((short)com.pluto.ndi.capabilities.device.service.GewuDeviceLedgerService.FIELDS.size());
    }
  }

  @Test
  void truncatesReviewPrecisionAndAllowsEmptyExplanationAndRejectedZero() {
    var input = new HashMap<>(application(UUID.randomUUID().toString()).fields());
    input.put("申请认定金额（万元）", "20.123456789");
    var saved = reviews.save(inter, null, null, new Input(province,input));
    assertThat(saved.entry().fields().get("申请认定金额（万元）")).isEqualTo("20.123456");
    var pending = reviews.submit(inter,saved.entry().id(),saved.entry().version());
    var result = reviews.finish(ds,pending.entry().id(),pending.entry().version(),new Conclusion("是","已上线","","20.123456999"));
    assertThat(result.entry().result().get("认定金额（万元）")).isEqualTo("20.123456");
    assertThat(result.entry().result().get("评审说明")).isEmpty();
    var rejected = reviews.validateResult(new Conclusion("否","待开发","","0"),input);
    assertThat(rejected.get("认定金额（万元）")).isEqualTo("0");
    assertThatThrownBy(() -> reviews.validateResult(new Conclusion("否","待开发","","1"),input)).isInstanceOf(BusinessException.class);
  }

  @Test
  void excelReviewKeepsSixDecimalsAndAllowsRejectedZeroWithoutExplanation() throws Exception {
    var rows = List.of(
      List.of("张三","广东",UUID.randomUUID().toString(),"高精度申请","客户","已立项","12.123456789","是","已上线","","11.123456789"),
      List.of("张三","广东",UUID.randomUUID().toString(),"未通过申请","客户","已立项","5.123456789","否","待开发","","0"));
    var task = preview(adminImport,admin,AgentReviewFields.ALL,rows);
    assertThat(task.batch().validRows()).isEqualTo(2);
    var imported = adminImport.confirm(admin,task.batch().batchId(),List.of(2,3));
    var first = reviews.detail(admin,imported.rows().get(0).recordId()).entry();
    var second = reviews.detail(admin,imported.rows().get(1).recordId()).entry();
    assertThat(first.fields().get("申请认定金额（万元）")).isEqualTo("12.123456");
    assertThat(first.result().get("认定金额（万元）")).isEqualTo("11.123456");
    assertThat(first.result().get("评审说明")).isEmpty();
    assertThat(second.result().get("认定金额（万元）")).isEqualTo("0");
  }

  @Test
  void archiveOwnershipGroupReadAdministratorDeleteAndTimestampDownload() throws Exception {
    var output = new java.io.ByteArrayOutputStream();
    try (var zip = new java.util.zip.ZipOutputStream(output)) {
      zip.putNextEntry(new java.util.zip.ZipEntry("待解密.txt"));
      zip.write("仅存储压缩包".getBytes(java.nio.charset.StandardCharsets.UTF_8));
      zip.closeEntry();
    }
    byte[] content = output.toByteArray();
    var hash = java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(content));
    var intent = archives.begin(reporter, new UploadCommand(null, "待解密.ZIP", "application/zip", content.length, hash));
    assertThat(archives.list(reporter, 0, 10).items()).isEmpty();
    assertThatThrownBy(() -> archives.complete(group, intent.documentId())).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> archives.download(leader, intent.documentId())).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> archives.delete(group, intent.documentId())).isInstanceOf(BusinessException.class);
    var client = HttpClient.newHttpClient();
    assertThat(client.send(HttpRequest.newBuilder(storageUri(intent.uploadUrl())).header("Content-Type", "application/octet-stream")
        .PUT(HttpRequest.BodyPublishers.ofByteArray(content)).build(), HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(200);
    var complete = archives.complete(reporter, intent.documentId());
    assertThat(archives.complete(reporter, intent.documentId()).id()).isEqualTo(complete.id());
    var owner = archives.list(reporter, 0, 10);
    assertThat(owner.items()).extracting(f -> f.id()).containsExactly(intent.documentId());
    assertThat(owner.items().getFirst().canDelete()).isTrue();
    assertThat(archives.list(leader, 0, 10).items()).isEmpty();
    assertThat(archives.list(group, 0, 100).items()).anySatisfy(f -> { assertThat(f.id()).isEqualTo(intent.documentId()); assertThat(f.canDelete()).isFalse(); });
    assertThat(archives.list(admin, 0, 100).items()).anySatisfy(f -> { assertThat(f.id()).isEqualTo(intent.documentId()); assertThat(f.canDelete()).isTrue(); });
    assertThatThrownBy(() -> archives.download(inter, intent.documentId())).isInstanceOf(BusinessException.class);
    var downloaded = archives.download(group, intent.documentId());
    var prefix = java.time.format.DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss_").withZone(java.time.ZoneId.of("Asia/Shanghai")).format(complete.completedAt());
    assertThat(downloaded.fileName()).isEqualTo(prefix + "待解密.ZIP");
    var response = client.send(HttpRequest.newBuilder(storageUri(downloaded.attachmentUrl())).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
    assertThat(response.body()).isEqualTo(content);
    assertThat(response.headers().firstValue("Content-Disposition").orElseThrow()).contains(prefix);
    assertThatThrownBy(() -> archives.delete(group, intent.documentId())).isInstanceOf(BusinessException.class);
    archives.delete(admin, intent.documentId());
    assertThatThrownBy(() -> archives.download(reporter, intent.documentId())).isInstanceOf(BusinessException.class);
    assertThat(archives.list(reporter, 0, 10).items()).isEmpty();
    assertThat(jdbc.queryForObject("SELECT status FROM document_object WHERE id=UUID_TO_BIN(?)", String.class, intent.documentId().toString())).isEqualTo("DELETED");
  }

  @Test
  void archivesRejectInvalidSizeTypeDisabledUserAndDisguisedContent() throws Exception {
    var invalid = new UploadCommand(null, "错误.xlsx", "application/octet-stream", 10, "a".repeat(64));
    assertThatThrownBy(() -> archives.begin(reporter, invalid)).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> archives.begin(reporter, new UploadCommand(null, "超大.zip", null, 100L*1024*1024+1, "a".repeat(64)))).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> archives.begin(reporter, new UploadCommand(null, "空.zip", null, 0, "a".repeat(64)))).isInstanceOf(BusinessException.class);
    var atLimit = archives.begin(reporter, new UploadCommand(null, "边界.7z", null, 100L*1024*1024, "a".repeat(64)));
    archives.delete(reporter, atLimit.documentId());
    byte[] content = "这不是压缩包".getBytes(java.nio.charset.StandardCharsets.UTF_8);
    var hash = java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(content));
    var intent = archives.begin(leader, new UploadCommand(null, "伪装.zip", null, content.length, hash));
    var client = HttpClient.newHttpClient();
    client.send(HttpRequest.newBuilder(storageUri(intent.uploadUrl())).header("Content-Type", "application/octet-stream")
        .PUT(HttpRequest.BodyPublishers.ofByteArray(content)).build(), HttpResponse.BodyHandlers.discarding());
    assertThatThrownBy(() -> archives.complete(leader, intent.documentId())).isInstanceOf(BusinessException.class);
    assertThat(archives.list(leader, 0, 10).items()).isEmpty();
    archives.delete(leader, intent.documentId());
    jdbc.update("UPDATE identity_user_account SET enabled=FALSE WHERE id=UUID_TO_BIN(?)", reporter.toString());
    assertThatThrownBy(() -> archives.list(reporter, 0, 10)).isInstanceOf(BusinessException.class);
  }

  @Test
  void gewuDeviceAndAgentReviewSupportWhitelistSortingAndSafeFallback() {
    jdbc.update("""
        UPDATE capability_gewu_deployment SET details=JSON_OBJECT('项目名称','格物设备排序项目','客户名称','排序客户')
        WHERE id=UUID_TO_BIN(?)
        """, parent.toString());
    devices.saveImported(admin, parent, new DeviceFields.Input("2026-06", Map.of(
        "接入设备名称", "设备A", "当月新增接入设备数量", "5", "设备厂商名称", "厂商A",
        "设备是否可直接连网", "是", "设备连网方式", "5G", "接入协议（平台侧）", "MQTT",
        "接入协议（设备侧）", "Modbus", "日均数据采集量（条）", "100", "使用物模型名称", "模型A")));
    devices.saveImported(admin, parent, new DeviceFields.Input("2026-06", Map.of(
        "接入设备名称", "设备B", "当月新增接入设备数量", "25", "设备厂商名称", "厂商B",
        "设备是否可直接连网", "是", "设备连网方式", "5G", "接入协议（平台侧）", "MQTT",
        "接入协议（设备侧）", "Modbus", "日均数据采集量（条）", "200", "使用物模型名称", "模型B")));

    jdbc.update("""
        INSERT INTO list_column_configuration(list_id, fixed_fields, sortable_fields)
        VALUES ('GEWU_DEVICE', JSON_ARRAY(), CAST('["当月新增接入设备数量","接入设备名称"]' AS JSON))
        ON DUPLICATE KEY UPDATE sortable_fields = CAST('["当月新增接入设备数量","接入设备名称"]' AS JSON)
        """);

    var devDesc = ledger.list(admin, new com.pluto.ndi.capabilities.device.service.GewuDeviceLedgerService.Filter(
        null, null, province, "格物设备排序项目", "", 0, 10, "当月新增接入设备数量", "DESC")).items();
    assertThat(devDesc).extracting(r -> r.fields().get("接入设备名称")).containsExactly("设备B", "设备A");
    // 不可排序列（物模型 TDL）与非法字段安全降级不抛异常
    assertThat(ledger.list(admin, new com.pluto.ndi.capabilities.device.service.GewuDeviceLedgerService.Filter(
        null, null, province, "格物设备排序项目", "", 0, 10, "物模型 TDL", "ASC")).items()).hasSize(2);

    var r1 = reviews.save(inter, null, null, new AgentReviewFields.Input(province, Map.of(
        "接口人", "李工", "合同编号", "AR-SORT-01", "智能体应用项目名称", "评审排序项目1",
        "最终客户名称", "客户1", "项目状态", "已立项", "申请认定金额（万元）", "30")));
    var r2 = reviews.save(inter, null, null, new AgentReviewFields.Input(province, Map.of(
        "接口人", "张工", "合同编号", "AR-SORT-02", "智能体应用项目名称", "评审排序项目2",
        "最终客户名称", "客户2", "项目状态", "已立项", "申请认定金额（万元）", "120")));

    jdbc.update("""
        INSERT INTO list_column_configuration(list_id, fixed_fields, sortable_fields)
        VALUES ('AGENT_REVIEWS', JSON_ARRAY(), CAST('["申请认定金额（万元）","合同编号"]' AS JSON))
        ON DUPLICATE KEY UPDATE sortable_fields = CAST('["申请认定金额（万元）","合同编号"]' AS JSON)
        """);

    var revDesc = reviews.list(admin, "DRAFT", province, "AR-SORT-", 0, 10, "申请认定金额（万元）", "DESC").items();
    assertThat(revDesc).extracting(e -> e.id()).containsExactly(r2.entry().id(), r1.entry().id());
    var revAsc = reviews.list(admin, "DRAFT", province, "AR-SORT-", 0, 10, "申请认定金额（万元）", "ASC").items();
    assertThat(revAsc).extracting(e -> e.id()).containsExactly(r1.entry().id(), r2.entry().id());
    // 不可排序列（评审说明）安全降级不抛异常
    assertThat(reviews.list(admin, "DRAFT", province, "AR-SORT-", 0, 10, "评审说明", "ASC").items()).hasSize(2);
  }

}
