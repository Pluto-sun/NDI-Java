package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.ApplicationMySqlIT;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pluto.ndi.capabilities.DevelopmentAgentController;
import com.pluto.ndi.capabilities.IntelligenceKind;
import com.pluto.ndi.capabilities.IntelligenceService;
import com.pluto.ndi.capabilities.LiveAgentController;
import com.pluto.ndi.capabilities.WangwuController;
import com.pluto.ndi.shared.excel.ExcelHeader;
import com.pluto.ndi.shared.imports.ImportControllerBase;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.imports.ImportModels.Configuration;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
abstract class GewuImportScenarios extends ApplicationMySqlIT {
    @Autowired IntelligenceService intelligence;
    @Autowired JdbcTemplate jdbc;
    @Autowired WangwuController wangwu;
    @Autowired LiveAgentController liveAgents;
    @Autowired DevelopmentAgentController developmentAgents;

    private UUID admin() {
        var actor = UUID.randomUUID();
        jdbc.update(
                """
                INSERT INTO identity_user_account(id, login_name, display_name, enabled)
                VALUES(UUID_TO_BIN(?), ?, '导入测试', TRUE)
                """,
                actor.toString(), "gewu-" + actor);
        jdbc.update(
                "INSERT INTO identity_user_role VALUES(UUID_TO_BIN(?), 'SYSTEM_ADMIN')",
                actor.toString());
        return actor;
    }

    @Test
    void allCapabilityTemplatesAndIntelligenceFailureExportsUseTheSharedWorkflow() throws Exception {
        var auth = new UsernamePasswordAuthenticationToken(new ActorPrincipal(admin()), null, List.of());
        var expected = Map.of(
                wangwu, List.of("省分", "部署进度"),
                liveAgents, List.of("省分", "环节", "是否为三方生态迁移"),
                developmentAgents, List.of("省分", "环节", "状态", "是否为三方生态迁移", "是否计收"));
        for (var item : expected.entrySet()) {
            var controller = item.getKey();
            var template = controller.template(auth).getBody();
            try (var book = new XSSFWorkbook(new ByteArrayInputStream(template));
                    var output = new ByteArrayOutputStream()) {
                var sheet = book.getSheetAt(0);
                var header = sheet.getRow(0);
                for (var cell : header) {
                    assertThat(cell.getStringCellValue()).matches(".+（(?:必填|选填)，例：.+）");
                }
                assertThat(sheet.getDataValidations()).extracting(rule ->
                        ExcelHeader.title(header.getCell(rule.getRegions().getCellRangeAddresses()[0].getFirstColumn())
                                .getStringCellValue())).containsExactlyInAnyOrderElementsOf(item.getValue());
                assertThat(book.isSheetHidden(1)).isTrue();
                if (controller == liveAgents) {
                    header.createCell(header.getLastCellNum()).setCellValue(ExcelHeader.required("是否计收", "已计收"));
                    header.createCell(header.getLastCellNum()).setCellValue("是否同步到计收表");
                }
                var row = sheet.createRow(1);
                row.createCell(1).setCellValue("无效省分");
                book.write(output);
                var upload = controller.upload(auth,
                        new MockMultipartFile("file", "测试.xlsx", null, output.toByteArray()),
                        null, null).data();
                var mapping = new java.util.LinkedHashMap<String, String>();
                for (var cell : header) {
                    var column = cell.getStringCellValue();
                    mapping.put(ExcelHeader.title(column), column);
                }
                assertThat(mapping).hasSize(header.getLastCellNum())
                        .containsEntry("省分", header.getCell(1).getStringCellValue());
                var config = new Configuration(sheet.getSheetName(), 1, mapping);
                var mapped = controller.save(auth,
                        new ImportControllerBase.Save(upload.id(), upload.version(), 2, config, null)).data();
                var preview = controller.save(auth,
                        new ImportControllerBase.Save(mapped.id(), mapped.version(), 3, config, null)).data();
                if (controller == liveAgents) {
                    assertThat(preview.configuration().fieldMapping()).doesNotContainKeys("是否计收", "是否同步到计收表");
                    assertThat(preview.batch().rows().getFirst().sourceCellsJson()).doesNotContain("是否计收", "是否同步到计收表");
                }
                assertThat(preview.batch().failedRows()).isEqualTo(1);
                var bytes = controller.originalFailedRows(auth, preview.batch().batchId()).getBody();
                try (var exported = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
                    assertThat(exported.getSheetAt(0).getRow(1).getCell(1).getStringCellValue())
                            .isEqualTo("无效省分");
                    var sheetOut = exported.getSheetAt(0);
                    if (controller == liveAgents) sheetOut.getRow(0).forEach(cell ->
                            assertThat(cell.toString()).doesNotContain("是否计收", "是否同步到计收表"));
                    var reason = sheetOut.getRow(1).getCell(sheetOut.getRow(0).getLastCellNum() - 1);
                    assertThat(String.join("；", new com.fasterxml.jackson.databind.ObjectMapper().readValue(preview.batch().rows().getFirst().errorsJson(), new com.fasterxml.jackson.core.type.TypeReference<java.util.List<String>>(){}))).isEqualTo(reason.getStringCellValue());
                }
            }
        }
    }

    @Test
    void intelligenceKeysRespectScopeAndCompletenessAndAreEnforcedInMysql() {
        var actor = admin();
        UUID guangdong = province("440000"), jiangxi = province("360000");
        var live = IntelligenceKind.AGENTS_LIVE;
        var development = IntelligenceKind.AGENTS_DEVELOPMENT;
        var liveFields = Map.of("接口人", "测试接口人", "省分智能化接口人", "测试接口人",
                "智能体功能简述", "测试功能", "是否为三方生态迁移", "否",
                "是否计收", "未计收", "是否同步到计收表", "否", "智能体名称", "重复检查智能体",
                "环节", "研发设计", "应用项目名称", "测试应用项目", "最终客户名称", "客户");
        var liveInput = new IntelligenceService.Input(guangdong, liveFields);
        var saved = intelligence.save(actor, live, null, null, liveInput);
        assertThatThrownBy(() -> intelligence.save(actor, live, null, null, liveInput))
                .hasMessageContaining("相同业务唯一键");
        assertThat(saved.fields()).doesNotContainKeys("是否计收", "是否同步到计收表");
        jdbc.update("""
                UPDATE intelligence_capability SET details=JSON_SET(details,
                    ?,?,?,?) WHERE id=UUID_TO_BIN(?)
                """, "$.\"是否计收\"", "历史值", "$.\"是否在子辉的计收表出现\"", "历史别名", saved.id().toString());
        assertThat(intelligence.detail(actor, live, saved.id(), false).fields())
                .doesNotContainKeys("是否计收", "是否在子辉的计收表出现", "是否在计收表中出现");
        var edited = intelligence.save(actor, live, saved.id(), saved.version(), liveInput);
        assertThat(edited.fields()).doesNotContainKeys("是否计收", "是否在子辉的计收表出现", "是否同步到计收表");
        assertThat(jdbc.queryForObject("SELECT details FROM intelligence_capability WHERE id=UUID_TO_BIN(?)",
                String.class, saved.id().toString())).contains("历史值", "历史别名").doesNotContain("是否同步到计收表");
        intelligence.save(actor, live, null, null, new IntelligenceService.Input(jiangxi, liveFields));
        var otherLiveFields = new java.util.HashMap<>(liveFields);
        otherLiveFields.put("应用项目名称", "另一个应用项目");
        var otherLive = intelligence.save(actor, live, null, null,
                new IntelligenceService.Input(guangdong, otherLiveFields));
        assertThatThrownBy(() -> intelligence.save(actor, live, otherLive.id(), otherLive.version(), liveInput))
                .hasMessageContaining("相同业务唯一键");
        assertThat(intelligence.matchTokenAgents(actor, "广东省", "重复检查智能体", "", "")).hasSize(2);
        assertThat(intelligence.matchTokenAgents(actor, "广东省", "重复检查智能体", "另一个应用项目", ""))
                .extracting(IntelligenceService.Entry::id).containsExactly(otherLive.id());
        otherLiveFields.remove("应用项目名称");
        assertThatThrownBy(() -> intelligence.save(actor, live, null, null,
                new IntelligenceService.Input(guangdong, otherLiveFields)))
                .hasMessageContaining("应用项目名称不能为空");
        for (int i = 0; i < 2; i++) {
            jdbc.update("""
                    INSERT INTO intelligence_capability(id,kind,province_id,details,updated_at)
                    VALUES(UUID_TO_BIN(?),'AGENTS_LIVE',UUID_TO_BIN(?),
                           JSON_OBJECT('智能体名称','旧同名记录'),NOW(6))
                    """, UUID.randomUUID().toString(), guangdong.toString());
        }

        var devFields = Map.of("智能体名称", "智能体", "应用项目名称", "关联项目");
        var devInput = new IntelligenceService.Input(guangdong, devFields);
        var dev = intelligence.save(actor, development, null, null, devInput);
        var other = intelligence.save(actor, development, null, null,
                new IntelligenceService.Input(guangdong, Map.of("智能体名称", "智能体", "应用项目名称", "其他项目")));
        assertThatThrownBy(() -> intelligence.save(actor, development, other.id(), other.version(), devInput))
                .hasMessageContaining("相同业务唯一键");
        assertThatThrownBy(() -> intelligence.save(actor, development, null, null,
                new IntelligenceService.Input(jiangxi, devFields))).hasMessageContaining("相同业务唯一键");
        for (int i = 0; i < 2; i++)
            intelligence.save(actor, development, null, null,
                    new IntelligenceService.Input(guangdong, Map.of("智能体名称", "智能体")));

        for (var record : List.of(saved, dev)) {
            assertThatThrownBy(() -> jdbc.update("""
                    INSERT INTO intelligence_capability(id,kind,province_id,city_id,details,updated_at)
                    SELECT UUID_TO_BIN(?),kind,province_id,city_id,details,updated_at
                    FROM intelligence_capability WHERE id=UUID_TO_BIN(?)
                    """, UUID.randomUUID().toString(), record.id().toString()))
                    .isInstanceOf(org.springframework.dao.DuplicateKeyException.class);
        }
    }

    private UUID province(String code) {
        return UUID.fromString(jdbc.queryForObject(
                "SELECT BIN_TO_UUID(id) FROM organization_province WHERE province_code=?",
                String.class, code));
    }
}
