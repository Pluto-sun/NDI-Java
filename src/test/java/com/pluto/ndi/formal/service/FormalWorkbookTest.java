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
            assertTrue(rows.subList(1,4).stream().allMatch(r->!r.errors().isEmpty()));
            headers.createCell(headers.getLastCellNum()).setCellValue("是否标杆项目");
            out.reset();
            book.write(out);
            assertThrows(BusinessException.class,()->FormalWorkbook.read(out.toByteArray(),ref));
        }
    }
}
