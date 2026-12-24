package com.pluto.ndi.formal.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pluto.ndi.formal.dto.Products;
import com.pluto.ndi.shared.excel.ExportColumnSelector;
import com.pluto.ndi.shared.web.BusinessException;
import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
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
    }
}
