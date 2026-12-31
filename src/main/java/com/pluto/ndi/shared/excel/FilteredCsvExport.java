package com.pluto.ndi.shared.excel;

import com.pluto.ndi.shared.audit.AuditWriter;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.function.IntFunction;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.util.MultiValueMap;

/** 各台账复用原列表查询分批导出，筛选与权限由原业务服务执行。 */
@Service
public class FilteredCsvExport {
  private final AuditWriter audit;
  private ListColumnHiddenProvider hiddenProvider;

  public FilteredCsvExport(AuditWriter audit) {
    this.audit = audit;
  }

  @Autowired(required = false)
  public void setHiddenProvider(ListColumnHiddenProvider hiddenProvider) {
    this.hiddenProvider = hiddenProvider;
  }

  @org.springframework.transaction.annotation.Transactional
  public ResponseEntity<byte[]> download(UUID actor, String module, List<String> fields,
      IntFunction<List<Map<String, String>>> page) {
    return downloadSelected(actor, module, fields, ExportFormat.CSV, module.toLowerCase(Locale.ROOT), page);
  }

  @org.springframework.transaction.annotation.Transactional
  public ResponseEntity<byte[]> download(
      UUID actor,
      String module,
      String listId,
      ExportColumnSelector.Spec spec,
      MultiValueMap<String, String> query,
      IntFunction<List<Map<String, String>>> page) {
    return download(actor, module, listId, spec, query, ExportFormat.CSV, module.toLowerCase(Locale.ROOT), page);
  }

  @org.springframework.transaction.annotation.Transactional
  public ResponseEntity<byte[]> download(UUID actor, String module, String listId,
      ExportColumnSelector.Spec spec, MultiValueMap<String, String> query, ExportFormat fallback,
      String stem, IntFunction<List<Map<String, String>>> page) {
    var format = ExportFormat.from(query, fallback);
    var requested = ExportColumnSelector.parseQueryFields(query);
    var hidden = hiddenProvider == null ? Set.<String>of() : hiddenProvider.hiddenFields(listId);
    var selectedFields = ExportColumnSelector.select(spec, requested, hidden);
    return downloadSelected(actor, module, selectedFields, format, stem, page);
  }

  private ResponseEntity<byte[]> downloadSelected(UUID actor, String module, List<String> fields,
      ExportFormat format, String stem,
      IntFunction<List<Map<String, String>>> page) {
    var rows = new ArrayList<Map<String, String>>();
    for (int index = 0;; index++) {
      var batch = page.apply(index);
      rows.addAll(batch);
      if (batch.size() < 100) break;
    }
    var bytes = format.render(fields, rows);
    audit.record(actor, module, null, format == ExportFormat.CSV ? "CSV_EXPORTED" : "EXPORTED",
        Map.of("format", format.extension(), "count", rows.size(), "fieldCount", fields.size()));
    return format.attachment(stem, bytes);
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
