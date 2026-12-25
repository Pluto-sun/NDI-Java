package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.FormalData.Reference;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.*;
import java.io.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class FormalWorkbookTest {
    @Test void templateRoundTripAndInvalidRows() throws Exception {
        var p = new ProvinceOption(UUID.randomUUID(),"广东省",false);
        var city = new CityOption(UUID.randomUUID(),p.id(),"广州市");
        var ref = new Reference(List.of(p),List.of(city),Map.of("P01","制造"));
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(FormalWorkbook.template()))) {
            var sheet = book.getSheetAt(0);
            var headers = sheet.getRow(0);
            for (var cell:headers) assertFalse(cell.toString().matches(".*(标杆|行业版|累计).*"));
            for (int i=1;i<=4;i++) {
                var row=sheet.createRow(i);
                String[] values={"项目","001","","组织","广东省","广东省","广州市","","制造","","","","2026-01-03","10","","4"};
                for (int col=0;col<values.length;col++) row.createCell(col).setCellValue(values[col]);
            }
            sheet.getRow(2).getCell(2).setCellValue("双编号");
            sheet.getRow(3).getCell(6).setCellValue("济南市");
            sheet.getRow(4).getCell(15).setCellValue("0");
            var out=new ByteArrayOutputStream();
            book.write(out);
            var rows=FormalWorkbook.read(out.toByteArray(),ref);
            assertEquals(4,rows.size());
            var w=rows.getFirst().incoming();
            assertEquals("001",w.refNo());
            assertEquals(city.id(),w.cityId());
            assertEquals("P01",w.industryCode());
            assertEquals(4,w.products().total().intValueExact());
            assertEquals("001",rows.get(1).incoming().refNo());
            assertFalse(rows.get(1).incoming().bizNoFallback());
            assertTrue(rows.subList(2,4).stream().allMatch(r->!r.errors().isEmpty()));
            headers.createCell(headers.getLastCellNum()).setCellValue("是否标杆项目");
            out.reset();
            book.write(out);
            assertThrows(BusinessException.class,()->FormalWorkbook.read(out.toByteArray(),ref));
        }
    }

    @Test void skipsNoteRowAndSupportsCustomColumnOrderWithHiddenOptionalFields() throws Exception {
        var p = new ProvinceOption(UUID.randomUUID(), "广东省", false);
        var city = new CityOption(UUID.randomUUID(), p.id(), "广州市");
        var ref = new Reference(List.of(p), List.of(city), Map.of("P01", "制造"));
        var config = new com.pluto.ndi.shared.imports.ImportTemplateConfig(
                com.pluto.ndi.shared.imports.ImportTemplateKey.FORMAL_PROJECTS,
                "正式项目导入",
                "/projects/import",
                2L,
                List.of(
                        new com.pluto.ndi.shared.imports.ImportTemplateFieldConfig("客户名称", "客户名称", com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.REQUIRED, true, true, "客户全称"),
                        new com.pluto.ndi.shared.imports.ImportTemplateFieldConfig("统一项目名称", "统一项目名称", com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.REQUIRED, true, true, "项目全称"),
                        new com.pluto.ndi.shared.imports.ImportTemplateFieldConfig("合同编号", "合同编号", com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.CONDITIONAL, true, false, "合同号"),
                        new com.pluto.ndi.shared.imports.ImportTemplateFieldConfig("签约项目来源组织", "签约项目来源组织", com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.REQUIRED, true, true, "来源组织"),
                        new com.pluto.ndi.shared.imports.ImportTemplateFieldConfig("签约项目来源省分", "签约项目来源省分", com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.REQUIRED, true, true, "来源省"),
                        new com.pluto.ndi.shared.imports.ImportTemplateFieldConfig("签约计收归属省分", "签约计收归属省分", com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.REQUIRED, true, true, "归属省"),
                        new com.pluto.ndi.shared.imports.ImportTemplateFieldConfig("合同总额（万元）", "合同总额（万元）", com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.REQUIRED, true, true, "总额"),
                        new com.pluto.ndi.shared.imports.ImportTemplateFieldConfig("格物（万元）", "格物（万元）", com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.CONDITIONAL, true, false, "格物"),
                        new com.pluto.ndi.shared.imports.ImportTemplateFieldConfig("合同名称", "合同名称", com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement.OPTIONAL, false, false, "隐藏")));
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(FormalWorkbook.template(config)))) {
            var sheet = book.getSheet("正式项目");
            assertEquals("客户名称", sheet.getRow(0).getCell(0).getStringCellValue());
            assertEquals("【填写说明】客户全称", sheet.getRow(1).getCell(0).getStringCellValue());
            assertEquals(8, sheet.getRow(0).getLastCellNum());
            var data = sheet.createRow(2);
            String[] values = {"示例客户", "定制项目", "HT-001", "省分组织", "广东省", "广东省", "10", "10"};
            for (int i = 0; i < values.length; i++) data.createCell(i).setCellValue(values[i]);
            var out = new ByteArrayOutputStream();
            book.write(out);
            var rows = FormalWorkbook.read(out.toByteArray(), ref);
            assertEquals(1, rows.size());
            assertEquals(3, rows.getFirst().rowNo());
            assertEquals("定制项目", rows.getFirst().incoming().unifiedName());
            assertEquals("HT-001", rows.getFirst().incoming().refNo());
        }
    }
}
