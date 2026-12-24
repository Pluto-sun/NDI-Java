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
}
