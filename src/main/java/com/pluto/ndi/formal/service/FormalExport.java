package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.Products;
import com.pluto.ndi.shared.excel.ExportColumnSelector;
import com.pluto.ndi.shared.excel.ExportFormat;
import com.pluto.ndi.shared.excel.FilteredCsvExport;
import java.io.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;

public final class FormalExport {
    private static final DateTimeFormatter SHANGHAI_TIME =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneId.of("Asia/Shanghai"));

    static final List<String> DEFAULT_LABELS = List.of(
            "统一项目名称", "合同编号", "编号状态", "签约项目来源组织", "签约项目来源省分",
            "签约计收归属省分", "归属地市", "客户名称", "客户所属行业", "负责人", "应用场景", "签约主体", "签约日期",
            "合同总额（万元）", "5G（万元）", "格物（万元）", "工业大数据（万元）", "万悟（万元）",
            "累计计收（万元）", "计收状态", "是否标杆项目");

    public static final ExportColumnSelector.Spec SPEC = ExportColumnSelector.Spec.builder(DEFAULT_LABELS)
            .allowExtra("待计收额（万元）", "完成率", "归属冲突", "自动建项", "更新时间")
            .alias("unifiedName", "统一项目名称")
            .alias("contractNo", "合同编号")
            .alias("bizNoFallback", "编号状态")
            .alias("provinceCity", "签约计收归属省分", "归属地市")
            .alias("sourceOrg", "签约项目来源组织")
            .alias("sourceProvince", "签约项目来源省分")
            .alias("customerName", "客户名称")
            .alias("industry", "客户所属行业")
            .alias("owner", "负责人")
            .alias("scenario", "应用场景")
            .alias("signEntity", "签约主体")
            .alias("signDate", "签约日期")
            .alias("contractAmount", "合同总额（万元）")
            .alias("fourProducts", "5G（万元）", "格物（万元）", "工业大数据（万元）", "万悟（万元）")
            .alias("net5g", "5G（万元）")
            .alias("gewu", "格物（万元）")
            .alias("bigData", "工业大数据（万元）")
            .alias("wangwu", "万悟（万元）")
            .alias("revenueTotal", "累计计收（万元）")
            .alias("pendingRevenue", "待计收额（万元）")
            .alias("completionRate", "完成率")
            .alias("revenueStatus", "计收状态")
            .alias("benchmark", "是否标杆项目")
            .alias("attributionConflict", "归属冲突")
            .alias("autoCreated", "自动建项")
            .alias("updatedAt", "更新时间")
            .build();

    private FormalExport() {}

    static byte[] write(List<Map<String, Object>> items, List<String> labels, ExportFormat format) {
        if (format == ExportFormat.XLSX) return write(items, labels);
        return format.render(labels, items.stream().map(item -> {
            Map<String, String> row = new LinkedHashMap<>();
            for (var label : labels) row.put(label, FilteredCsvExport.text(resolveValue(item, label)));
            return row;
        }).toList());
    }

    static byte[] write(List<Map<String, Object>> items) {
        return write(items, DEFAULT_LABELS);
    }

    static byte[] write(List<Map<String, Object>> items, List<String> labels) {
        try (var book = new SXSSFWorkbook(); var out = new ByteArrayOutputStream()) {
            var sheet = book.createSheet("正式项目");
            var header = sheet.createRow(0);
            for (int i = 0; i < labels.size(); i++) {
                header.createCell(i).setCellValue(labels.get(i));
            }
            int n = 0;
            for (var m : items) {
                var r = sheet.createRow(++n);
                for (int i = 0; i < labels.size(); i++) {
                    var value = resolveValue(m, labels.get(i));
                    var cell = r.createCell(i);
                    // Excel 数值仅可靠保留 15 位有效数字，超出时按原始十进制文本导出。
                    if (value instanceof BigDecimal decimal && decimal.stripTrailingZeros().precision() > 15) {
                        cell.setCellValue(decimal.toPlainString());
                    } else if (value instanceof Number amount) {
                        cell.setCellValue(amount.doubleValue());
                    } else {
                        cell.setCellValue(Objects.toString(value, ""));
                    }
                }
            }
            book.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static Object resolveValue(Map<String, Object> m, String label) {
        var p = (Products) m.get("products");
        boolean biz = Boolean.TRUE.equals(m.get("bizNoFallback"));
        return switch (label) {
            case "统一项目名称" -> m.get("unifiedName");
            case "合同编号" -> m.get("refNo");
            case "编号状态" -> biz ? "业务编号兜底" : "正式合同号";
            case "签约项目来源组织" -> m.get("sourceOrg");
            case "签约项目来源省分" -> m.get("sourceProvince");
            case "签约计收归属省分" -> m.get("province");
            case "归属地市" -> m.get("city");
            case "客户名称" -> m.get("customerName");
            case "客户所属行业" -> m.get("industry");
            case "负责人" -> m.get("owner");
            case "应用场景" -> m.get("scenario");
            case "签约主体" -> m.get("signEntity");
            case "签约日期" -> m.get("signDate");
            case "合同总额（万元）" -> m.get("contractAmount");
            case "5G（万元）" -> p == null ? null : p.net5g();
            case "格物（万元）" -> p == null ? null : p.gewu();
            case "工业大数据（万元）" -> p == null ? null : p.bigData();
            case "万悟（万元）" -> p == null ? null : p.wangwu();
            case "累计计收（万元）" -> m.get("revenueTotal");
            case "待计收额（万元）" -> {
                var pending = m.get("pendingRevenue");
                if (pending != null) {
                    yield pending;
                }
                if (m.get("contractAmount") instanceof BigDecimal contract
                        && m.get("revenueTotal") instanceof BigDecimal revenue) {
                    yield contract.subtract(revenue);
                }
                yield null;
            }
            case "完成率" -> m.get("completionRate");
            case "计收状态" -> m.get("revenueStatus");
            case "是否标杆项目" -> Boolean.TRUE.equals(m.get("benchmark")) ? "是" : "否";
            case "归属冲突" -> Boolean.TRUE.equals(m.get("attributionConflict")) ? "是" : "否";
            case "自动建项" -> Boolean.TRUE.equals(m.get("autoCreated")) ? "是" : "否";
            case "更新时间" -> m.get("updatedAt") instanceof Instant instant
                    ? SHANGHAI_TIME.format(instant)
                    : Objects.toString(m.get("updatedAt"), "");
            default -> "";
        };
    }
}
