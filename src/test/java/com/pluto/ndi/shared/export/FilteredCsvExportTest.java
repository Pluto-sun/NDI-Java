package com.pluto.ndi.shared.export;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.excel.ExportColumnSelector;
import com.pluto.ndi.shared.excel.FilteredCsvExport;
import com.pluto.ndi.shared.web.BusinessException;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.util.LinkedMultiValueMap;

class FilteredCsvExportTest {
  @Test void exportsAllPagesAndProtectsTextWhileKeepingNegativeAmounts() {
    var audit=mock(AuditWriter.class); var service=new FilteredCsvExport(audit);
    var pages=new AtomicInteger();
    var result=service.download(UUID.randomUUID(),"TEST",List.of("名称","金额"),page -> {
      pages.incrementAndGet();
      if(page==0)return java.util.stream.IntStream.range(0,100).mapToObj(i -> Map.of("名称","项目"+i,"金额","-12.345678")).toList();
      return List.of(Map.of("名称","=HYPERLINK(\"https://example.invalid\")","金额","0"));
    });
    var text=new String(result.getBody(),StandardCharsets.UTF_8);
    assertThat(pages.get()).isEqualTo(2);
    assertThat(text).startsWith("\uFEFF").contains("\"-12.345678\"").contains("\"'=HYPERLINK(");
    assertThat(text.split("\r\n")).hasSize(102);
  }

  @Test void trimsAndReordersColumnsAndRejectsHiddenFields() {
    var audit = mock(AuditWriter.class);
    var service = new FilteredCsvExport(audit);
    service.setHiddenProvider(listId -> "REVENUE".equals(listId) ? Set.of("remark") : Set.of());
    var spec = ExportColumnSelector.Spec.builder(List.of("项目名称", "金额", "备注"))
        .alias("name", "项目名称")
        .alias("amount", "金额")
        .alias("remark", "备注")
        .build();

    var query = new LinkedMultiValueMap<String, String>();
    query.add("selectedFields", "amount,name");
    var response = service.download(UUID.randomUUID(), "REVENUE", "REVENUE", spec, query,
        page -> List.of(Map.of("项目名称", "A项目", "金额", "100", "备注", "机密")));
    var csv = new String(response.getBody(), StandardCharsets.UTF_8);
    assertThat(csv).isEqualTo("\uFEFF\"金额\",\"项目名称\"\r\n\"100\",\"A项目\"\r\n");

    var defaultResponse = service.download(UUID.randomUUID(), "REVENUE", "REVENUE", spec, new LinkedMultiValueMap<>(),
        page -> List.of(Map.of("项目名称", "A项目", "金额", "100", "备注", "机密")));
    var defaultCsv = new String(defaultResponse.getBody(), StandardCharsets.UTF_8);
    assertThat(defaultCsv).isEqualTo("\uFEFF\"项目名称\",\"金额\"\r\n\"A项目\",\"100\"\r\n");

    var hiddenQuery = new LinkedMultiValueMap<String, String>();
    hiddenQuery.add("fields", "name,remark");
    assertThatThrownBy(() -> service.download(UUID.randomUUID(), "REVENUE", "REVENUE", spec, hiddenQuery,
        page -> List.of())).isInstanceOf(BusinessException.class);
  }

  @Test void rejectsAllHiddenDefaultsBeforeLoadingRows() {
    var service = new FilteredCsvExport(mock(AuditWriter.class));
    service.setHiddenProvider(id -> Set.of("name"));
    assertThatThrownBy(() -> service.download(UUID.randomUUID(), "TEST", "TEST",
        ExportColumnSelector.Spec.of(List.of("name")), new LinkedMultiValueMap<>(), page -> List.of()))
        .isInstanceOf(BusinessException.class);
  }

  @Test void xlsxProjectsAllPagesAsTextAndAuditsOnce() throws Exception {
    var audit = mock(AuditWriter.class);
    var actor = UUID.randomUUID();
    var query = new LinkedMultiValueMap<String, String>();
    query.add("format", "xlsx");
    query.add("fields", "code,name");
    var result = new FilteredCsvExport(audit).download(actor, "TEST", "TEST",
        ExportColumnSelector.Spec.of(List.of("name", "code", "other")), query,
        page -> Collections.nCopies(page == 0 ? 100 : 1, Map.of("code", "001", "name", "=1+" + page)));
    assertThat(result.getHeaders().getCacheControl()).isEqualTo("no-store");
    assertThat(result.getHeaders().getContentDisposition().getFilename()).isEqualTo("test.xlsx");
    try (var book = new org.apache.poi.xssf.usermodel.XSSFWorkbook(new java.io.ByteArrayInputStream(result.getBody()))) {
      var sheet = book.getSheetAt(0);
      assertThat(sheet.getRow(0).getLastCellNum()).isEqualTo((short) 2);
      assertThat(sheet.getRow(0).getCell(0).getStringCellValue()).isEqualTo("code");
      assertThat(sheet.getRow(101).getCell(0).getStringCellValue()).isEqualTo("001");
      assertThat(sheet.getRow(101).getCell(1).getStringCellValue()).isEqualTo("=1+1");
    }
    verify(audit).record(actor, "TEST", null, "EXPORTED", Map.of("count", 101, "fieldCount", 2, "format", "xlsx"));
    verifyNoMoreInteractions(audit);
  }

  @Test void rejectsInvalidFormatsWithoutAudit() {
    var audit = mock(AuditWriter.class);
    for (var formats : List.of(List.of(""), List.of("CSV"), List.of("xls"), List.of("csv", "csv"))) {
      var query = new LinkedMultiValueMap<String, String>();
      query.put("format", formats);
      assertThatThrownBy(() -> new FilteredCsvExport(audit).download(UUID.randomUUID(), "TEST", "TEST",
          ExportColumnSelector.Spec.of(List.of("code")), query, page -> List.of()))
          .isInstanceOf(BusinessException.class);
    }
    verifyNoInteractions(audit);
  }
}
