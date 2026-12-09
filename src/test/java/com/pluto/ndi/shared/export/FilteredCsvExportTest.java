package com.pluto.ndi.shared.export;

import com.pluto.ndi.shared.excel.FilteredCsvExport;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.pluto.ndi.shared.audit.AuditWriter;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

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
}
