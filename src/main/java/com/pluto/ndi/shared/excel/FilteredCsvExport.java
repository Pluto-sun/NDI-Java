package com.pluto.ndi.shared.excel;

import com.pluto.ndi.shared.audit.AuditWriter;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.function.IntFunction;
import org.springframework.http.*;
import org.springframework.stereotype.Service;

/** 各台账复用原列表查询分批导出，筛选与权限由原业务服务执行。 */
@Service
public class FilteredCsvExport {
  private final AuditWriter audit;
  public FilteredCsvExport(AuditWriter audit) { this.audit = audit; }

  @org.springframework.transaction.annotation.Transactional
  public ResponseEntity<byte[]> download(UUID actor, String module, List<String> fields,
      IntFunction<List<Map<String, String>>> page) {
    var rows = new ArrayList<Map<String, String>>();
    for (int index = 0;; index++) {
      var batch = page.apply(index);
      rows.addAll(batch);
      if (batch.size() < 100) break;
    }
    var bytes = write(fields, rows);
    audit.record(actor, module, null, "CSV_EXPORTED", Map.of("count", rows.size()));
    return ResponseEntity.ok().contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + module.toLowerCase(Locale.ROOT) + ".csv")
        .body(bytes);
  }

  public static byte[] write(List<String> fields, List<Map<String, String>> rows) {
    var csv = new StringBuilder("\uFEFF");
    append(csv, fields);
    for (var row : rows) append(csv, fields.stream().map(f -> row.getOrDefault(f, "")).toList());
    return csv.toString().getBytes(StandardCharsets.UTF_8);
  }

  private static void append(StringBuilder out, List<String> values) {
    var cells = values.stream().map(v -> {
      var value = Objects.toString(v, "");
      var clean = value.stripLeading();
      // 保留普通十进制负金额，其余可能触发公式的文本加保护前缀。
      if ((!clean.isEmpty() && "=+-@".indexOf(clean.charAt(0)) >= 0 && !clean.matches("-?[0-9]+(?:\\.[0-9]+)?"))
          || value.startsWith("\t") || value.startsWith("\r")) value = "'" + value;
      return "\"" + value.replace("\"", "\"\"") + "\"";
    }).toList();
    out.append(String.join(",", cells)).append("\r\n");
  }

  public static String text(Object value) {
    return value instanceof java.math.BigDecimal decimal ? decimal.toPlainString() : Objects.toString(value, "");
  }
}
