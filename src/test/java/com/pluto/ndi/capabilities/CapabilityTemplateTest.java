package com.pluto.ndi.capabilities;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.pluto.ndi.capabilities.device.service.GewuDeviceLedgerService;
import com.pluto.ndi.capabilities.review.controller.AgentReviewController;
import com.pluto.ndi.capabilities.review.domain.AgentReviewFields;
import com.pluto.ndi.capabilities.review.service.*;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.excel.*;
import java.io.*;
import java.util.*;
import org.apache.poi.ss.util.CellReference;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class CapabilityTemplateTest {
    private final UUID actor = UUID.randomUUID();
    private final IdentityDirectory identities = mock(IdentityDirectory.class);
    private final OrganizationDirectory organizations = mock(OrganizationDirectory.class);

    private byte[] download(String module, boolean empty) throws Exception {
        var province = new ProvinceOption(UUID.randomUUID(), "负责省");
        var city = new CityOption(UUID.randomUUID(), province.id(), "负责市");
        when(organizations.findEnabledProvinces()).thenReturn(List.of(province,
                new ProvinceOption(UUID.randomUUID(), "外省")));
        when(organizations.findEnabledCities()).thenReturn(List.of(city,
                new CityOption(UUID.randomUUID(), province.id(), "邻市")));
        boolean regional = module.startsWith("gewu");
        var scope = new ProjectDataScope(regional ? ProjectDataScope.Level.CITY : ProjectDataScope.Level.PROVINCE,
                empty ? UUID.randomUUID() : regional ? city.id() : province.id());
        String key = "capability." + module.replace("_admin", "") + ":import";
        when(identities.findPermissionScope(actor, key)).thenReturn(Optional.of(scope));
        when(identities.hasPermission(actor, key)).thenReturn(true);
        var deployments = new GewuDeploymentService(identities, organizations, null, null, null, null);
        if (module.equals("gewu"))
            return new GewuDeploymentController(deployments, null, null, null, null).templateBytes(actor);
        if (regional)
            return new GewuDeviceLedgerService(null, identities, organizations, null, null, null).template(actor);
        if (module.startsWith("agent_reviews")) {
            var user = mock(ProjectUser.class);
            var principal = mock(ProjectActor.class);
            when(principal.enabled()).thenReturn(true);
            when(identities.findProjectActor(actor)).thenReturn(Optional.of(principal));
            when(identities.findProjectUser(actor)).thenReturn(Optional.of(user));
            when(user.roleCodes()).thenReturn(List.of(module.endsWith("_admin") ? "SYSTEM_ADMIN" : "PROVINCE_REPORTER"));
            var access = new AgentReviewAccess(identities, null, null);
            var reviews = new AgentReviewService(null, access, null, organizations, null, null, null);
            return new AgentReviewController(reviews, access, null, null, null, null) {
                byte[] download(UUID id) throws IOException { return templateBytes(id); }
            }.download(actor);
        }
        var service = new IntelligenceService(deployments, organizations, null, null, null, null, null);
        return new IntelligenceController(service, null, null,
                IntelligenceKind.valueOf(module.toUpperCase(Locale.ROOT)), null) {}.templateBytes(actor);
    }

    @ParameterizedTest
    @ValueSource(strings = {"gewu", "gewu_devices", "wangwu", "agents_live", "agents_development",
            "agent_reviews", "agent_reviews_admin"})
    void template(String module) throws Exception {
        var fields = switch (module) {
            case "gewu" -> GewuDeploymentService.FIELDS;
            case "gewu_devices" -> GewuDeviceLedgerService.FIELDS;
            case "agent_reviews" -> AgentReviewFields.APPLICATION;
            case "agent_reviews_admin" -> AgentReviewFields.ALL;
            default -> IntelligenceKind.valueOf(module.toUpperCase(Locale.ROOT)).fields;
        };
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(download(module, false)))) {
            var sheet = book.getSheet("导入数据");
            var header = sheet.getRow(0);
            assertThat((int) header.getLastCellNum()).isEqualTo(fields.size());
            var required = switch (module) {
                case "gewu" -> Set.copyOf(fields.subList(0, 10));
                case "gewu_devices" -> Set.of("统计月份", "所属省分", "所属地市", "客户名称", "项目名称",
                        "接入设备名称", "当月新增接入设备数量", "设备是否可直接连网", "设备连网方式",
                        "接入协议（平台侧）", "接入协议（设备侧）", "日均数据采集量（条）", "使用物模型名称");
                case "wangwu" -> Set.of("接口人", "省分", "部署地点", "具体名称", "部署进度");
                case "agents_live" -> Set.of("接口人", "省分", "省分智能化接口人", "环节", "智能体名称",
                        "应用项目名称", "最终客户名称", "智能体功能简述", "是否为三方生态迁移", "是否计收", "是否在计收表中出现");
                case "agents_development" -> Set.of("省分");
                default -> Set.copyOf(AgentReviewFields.APPLICATION);
            };
            var data = sheet.createRow(1);
            for (int i = 0; i < fields.size(); i++) {
                String title = header.getCell(i).getStringCellValue();
                assertThat(ExcelHeader.title(title)).isEqualTo(fields.get(i));
                String field = fields.get(i);
                var requirement = switch (field) {
                    case "是否通过评阅", "智能体状态" -> "条件必填，导入正式评审结果时必填";
                    case "认定金额（万元）" -> "条件必填，通过评阅时必填";
                    default -> required.contains(field) ? "必填" : "选填";
                };
                assertThat(title).startsWith(field + "（" + requirement + "，例：").matches(".+，例：.+）");
                assertThat(header.getCell(i).getCellStyle().getWrapText()).isTrue();
                assertThat(sheet.getColumnWidth(i)).isEqualTo(ExcelHeader.width(title));
                assertThat(sheet.getColumnStyle(i).getDataFormatString()).isEqualTo("General");
                var cell = data.createCell(i);
                assertThat(cell.getCellStyle().getDataFormatString()).isEqualTo("General");
                cell.setCellValue("值" + i);
            }
            var guide = book.getSheet("填写说明");
            var notes = new StringBuilder();
            guide.forEach(row -> notes.append(row.getCell(0)));
            assertThat(notes.toString()).contains("常规");
            if (module.equals("agents_live")) assertThat(notes.toString()).contains("Token量（万）", "截图");
            if (module.equals("agents_development")) assertThat(notes.toString()).contains("50%");
            if (module.startsWith("agent_reviews")) assertThat(notes.toString()).contains("单引号");
            checkOptions(book, fields, module, false);
            roundTrip(book, fields);
            for (String prefix : List.of("", "*")) {
                for (int i = 0; i < fields.size(); i++) header.getCell(i).setCellValue(prefix + fields.get(i));
                roundTrip(book, fields);
            }
        }
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(download(module, true)))) {
            checkOptions(book, fields, module, true);
            book.getSheetAt(0).getRow(0).forEach(cell ->
                    assertThat(cell.toString()).doesNotContain("负责省", "负责市", "邻市", "外省"));
        }
    }

    private void roundTrip(XSSFWorkbook book, List<String> fields) throws Exception {
        var out = new ByteArrayOutputStream();
        book.write(out);
        var bytes = out.toByteArray();
        var headers = ExcelWorkbook.inspect("模板.xlsx", bytes, fields).sheets().getFirst()
                .headerCandidates().getFirst().headers();
        var mapping = new LinkedHashMap<String, String>();
        headers.forEach(h -> mapping.put(ExcelHeader.title(h), h));
        assertThat(mapping.keySet()).containsExactlyElementsOf(fields);
        var cells = ExcelWorkbook.read(bytes, "导入数据", 1, mapping, fields).getFirst().cells();
        for (int i = 0; i < fields.size(); i++) assertThat(cells.get(fields.get(i))).isEqualTo("值" + i);
    }

    private void checkOptions(XSSFWorkbook book, List<String> fields, String module, boolean empty) {
        var dictionary = book.getSheet("导入选项");
        assertThat(book.isSheetHidden(book.getSheetIndex(dictionary))).isTrue();
        var expected = new HashMap<String, List<String>>();
        var province = module.equals("gewu") ? "省份" : module.equals("gewu_devices") ? "所属省分" : "省分";
        expected.put(province, empty ? List.of() : List.of("负责省"));
        switch (module) {
            case "gewu" -> {
                expected.put("上一周期是否已接设备", List.of("是", "否"));
                expected.put("是否最新工具包", List.of("是", "否", "不涉及"));
                expected.put("是否可升级工具包", List.of("是", "否", "不涉及"));
            }
            case "gewu_devices" -> expected.put("设备是否可直接连网", List.of("是", "否"));
            case "agent_reviews", "agent_reviews_admin" -> expected.putAll(AgentReviewFields.OPTIONS);
            default -> expected.putAll(IntelligenceKind.OPTIONS);
        }
        expected.keySet().retainAll(fields);
        var city = module.equals("gewu") ? "地市" : "所属地市";
        if (fields.contains(city)) expected.put(city, List.of());
        for (var validation : book.getSheetAt(0).getDataValidations()) {
            var region = validation.getRegions().getCellRangeAddress(0);
            assertThat(region.getFirstRow()).isEqualTo(2);
            assertThat(region.getLastRow()).isEqualTo(1048575);
            var field = fields.get(region.getFirstColumn());
            var formula = validation.getValidationConstraint().getFormula1();
            assertThat(expected).containsKey(field);
            var values = expected.remove(field);
            if (field.equals(city)) {
                assertThat(formula).startsWith("INDIRECT(IFERROR(VLOOKUP($"
                        + CellReference.convertNumToColString(fields.indexOf(province)) + "3,");
            } else {
                int column = Integer.parseInt(formula.substring("_ndi_options_".length()));
                assertThat(book.getName(formula)).isNotNull();
                assertThat(dictionary.getRow(0).getCell(column).toString()).isEqualTo(field);
                var actual = new ArrayList<String>();
                dictionary.forEach(row -> {
                    if (row.getRowNum() > 0 && row.getCell(column) != null) actual.add(row.getCell(column).toString());
                });
                assertThat(actual).isEqualTo(values);
            }
        }
        assertThat(expected).isEmpty();
        var all = new ArrayList<String>();
        dictionary.forEach(row -> row.forEach(cell -> all.add(cell.toString())));
        assertThat(all).doesNotContain("外省", "邻市");
        if (empty) assertThat(all).doesNotContain("负责省", "负责市");
        else if (fields.contains(city)) assertThat(all).contains("负责市");
    }
}
