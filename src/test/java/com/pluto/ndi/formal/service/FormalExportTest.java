package com.pluto.ndi.formal.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pluto.ndi.formal.dto.Products;
import com.pluto.ndi.shared.excel.ExportColumnSelector;
import com.pluto.ndi.shared.web.BusinessException;
import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

class FormalExportTest {

    @Test
    void writesSelectedColumnsInRequestedOrderAndSupportsCatalogAliases() throws Exception {
        var row = new LinkedHashMap<String, Object>();
        row.put("unifiedName", "智造升级项目");
        row.put("refType", "CONTRACT");
        row.put("refNo", "HT-2026-001");
        row.put("province", "广东省");
        row.put("city", "广州市");
        row.put("customerName", "岭南制造");
        row.put("contractAmount", new BigDecimal("120.50"));
        row.put("products", new Products(new BigDecimal("20"), new BigDecimal("40"), new BigDecimal("30.50"), new BigDecimal("30")));
        row.put("revenueTotal", new BigDecimal("50.25"));
        row.put("pendingRevenue", new BigDecimal("70.25"));
        row.put("completionRate", new BigDecimal("41.70"));
        row.put("revenueStatus", "计收中");
        row.put("benchmark", true);

        var selected = ExportColumnSelector.select(
                FormalExport.SPEC,
                List.of("customerName", "provinceCity", "pendingRevenue", "fourProducts", "benchmark"),
                Set.of());
        var bytes = FormalExport.write(List.of(row), selected);

        try (var book = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            var sheet = book.getSheetAt(0);
            var header = sheet.getRow(0);
            var headers = new java.util.ArrayList<String>();
            for (int i = 0; i < header.getLastCellNum(); i++) {
                headers.add(header.getCell(i).getStringCellValue());
            }
            assertThat(headers).containsExactly(
                    "客户名称", "签约计收归属省分", "归属地市", "待计收额（万元）",
                    "5G（万元）", "格物（万元）", "工业大数据（万元）", "万悟（万元）", "是否标杆项目");
            var data = sheet.getRow(1);
            assertThat(data.getCell(0).getStringCellValue()).isEqualTo("岭南制造");
            assertThat(data.getCell(1).getStringCellValue()).isEqualTo("广东省");
            assertThat(data.getCell(2).getStringCellValue()).isEqualTo("广州市");
            assertThat(data.getCell(3).getNumericCellValue()).isEqualTo(70.25);
            assertThat(data.getCell(8).getStringCellValue()).isEqualTo("是");
        }
    }

    @Test
    void omitsHiddenColumnsByDefaultAndRejectsExplicitHiddenOrUnknownFields() {
        var defaults = ExportColumnSelector.select(FormalExport.SPEC, null, Set.of("benchmark", "provinceCity"));
        assertThat(defaults)
                .hasSize(FormalExport.DEFAULT_LABELS.size() - 3)
                .doesNotContain("是否标杆项目", "签约计收归属省分", "归属地市");

        assertThatThrownBy(() -> ExportColumnSelector.select(FormalExport.SPEC, List.of("unifiedName", "benchmark"), Set.of("benchmark")))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> ExportColumnSelector.select(FormalExport.SPEC, List.of("unifiedName", "badCol"), Set.of()))
                .isInstanceOf(BusinessException.class);

        // contractNo 与 bizNoFallback 独立映射，各自隐藏互不影响
        assertThat(ExportColumnSelector.select(FormalExport.SPEC, null, Set.of("bizNoFallback")))
                .contains("合同编号")
                .doesNotContain("编号状态");
        assertThat(ExportColumnSelector.select(FormalExport.SPEC, null, Set.of("contractNo")))
                .contains("编号状态")
                .doesNotContain("合同编号");
    }

    @Test
    void exportsNewlyAddedDefaultHiddenFieldsWithShanghaiTimezoneAndHighPrecisionDecimal() throws Exception {
        var row = new LinkedHashMap<String, Object>();
        row.put("unifiedName", "智能产线升级");
        row.put("refNo", "BIZ-2026-888");
        row.put("bizNoFallback", true);
        row.put("industry", "汽车制造");
        row.put("owner", "张工");
        row.put("scenario", "质量检测");
        row.put("signEntity", "省分签约");
        row.put("signDate", LocalDate.of(2026, 6, 15));
        row.put("products", new Products(
                new BigDecimal("12345678901234.5678"),
                new BigDecimal("10.50"),
                new BigDecimal("20.25"),
                new BigDecimal("30.00")));
        row.put("attributionConflict", true);
        row.put("autoCreated", false);
        row.put("updatedAt", Instant.parse("2026-06-15T01:02:03Z"));

        var selected = ExportColumnSelector.select(
                FormalExport.SPEC,
                List.of("bizNoFallback", "industry", "owner", "scenario", "signEntity", "signDate",
                        "net5g", "gewu", "bigData", "wangwu", "attributionConflict", "autoCreated", "updatedAt"),
                Set.of());
        var bytes = FormalExport.write(List.of(row), selected);

        try (var book = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            var sheet = book.getSheetAt(0);
            var data = sheet.getRow(1);
            assertThat(data.getCell(0).getStringCellValue()).isEqualTo("业务编号兜底");
            assertThat(data.getCell(1).getStringCellValue()).isEqualTo("汽车制造");
            assertThat(data.getCell(2).getStringCellValue()).isEqualTo("张工");
            assertThat(data.getCell(3).getStringCellValue()).isEqualTo("质量检测");
            assertThat(data.getCell(4).getStringCellValue()).isEqualTo("省分签约");
            assertThat(data.getCell(5).getStringCellValue()).isEqualTo("2026-06-15");
            // 超过 15 位有效数字按十进制文本导出，保留 BigDecimal 精度
            assertThat(data.getCell(6).getStringCellValue()).isEqualTo("12345678901234.5678");
            assertThat(data.getCell(7).getNumericCellValue()).isEqualTo(10.50);
            assertThat(data.getCell(10).getStringCellValue()).isEqualTo("是");
            assertThat(data.getCell(11).getStringCellValue()).isEqualTo("否");
            // Asia/Shanghai (+08:00)
            assertThat(data.getCell(12).getStringCellValue()).isEqualTo("2026-06-15 09:02:03");
        }
    }

    @Test
    void csvUsesTheSameProductProjectionAndProtectsFormulaText() {
        var row = new LinkedHashMap<String, Object>();
        row.put("unifiedName", "=1+1");
        row.put("products", new Products(BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, BigDecimal.ZERO));
        var bytes = FormalExport.write(List.of(row), List.of("格物（万元）", "统一项目名称"),
                com.pluto.ndi.shared.excel.ExportFormat.CSV);
        assertThat(new String(bytes, java.nio.charset.StandardCharsets.UTF_8))
                .isEqualTo("\uFEFF\"格物（万元）\",\"统一项目名称\"\r\n\"10\",\"'=1+1\"\r\n");
    }
}
