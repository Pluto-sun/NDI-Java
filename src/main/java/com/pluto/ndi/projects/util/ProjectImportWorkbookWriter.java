package com.pluto.ndi.projects.util;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.projects.domain.entity.ProjectImportRowEntity;
import com.pluto.ndi.projects.service.ProjectReferenceData;
import com.pluto.ndi.shared.excel.ExcelDropdowns;
import com.pluto.ndi.shared.excel.ExcelTemplateStyles;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.excel.ExcelHeader;
import com.pluto.ndi.shared.excel.ImportCellValues;
import com.pluto.ndi.shared.imports.ImportTemplateConfig;

import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

/** 生成与预检表头同源的空模板和批次失败行核对表。 */
@Component
public class ProjectImportWorkbookWriter {
    private final ObjectMapper json;

    public ProjectImportWorkbookWriter(ObjectMapper json) {
        this.json = json;
    }

    private static String templateHeader(String field) {
        if (ProjectImportAmounts.fields().contains(field))
            return ExcelHeader.conditional(field, "四类预计金额至少填一项", "25");
        return switch (field) {
            case "省分" -> ExcelHeader.required(field, "广东省");
            case "地市" -> ExcelHeader.conditional(field, "仅有地市权限时必填", "广州市");
            case "项目名称" -> ExcelHeader.required(field, "智能工厂专网建设");
            case "项目负责人" -> ExcelHeader.required(field, "张三；李四");
            case "客户需求" -> ExcelHeader.required(field, "建设厂区专网");
            case "项目阶段" -> ExcelHeader.required(field, "方案交流");
            case "项目总金额（万）" -> ExcelHeader.required(field, "100");
            case "首条项目进展" -> ExcelHeader.optional(field, "已完成交付");
            case "下一步动作" -> ExcelHeader.optional(field, "跟进计收");
            case "行业版产品" -> ExcelHeader.optional(field, "能源版");
            case "客户名称" -> ExcelHeader.optional(field, "示例制造有限公司");
            case "客户所属行业" -> ExcelHeader.optional(field, "装备");
            case "协作省份" -> ExcelHeader.optional(field, "浙江省");
            case "签约主体" -> ExcelHeader.optional(field, "省分签约");
            case "拟招标月份" -> ExcelHeader.optional(field, "2026-05");
            case "应用场景" -> ExcelHeader.optional(field, "设备监控运维，质量精准追溯");
            case "备注" -> ExcelHeader.optional(field, "补充说明");
            default -> throw new IllegalArgumentException("未配置模板字段：" + field);
        };
    }

    public byte[] template(ProjectReferenceData reference) {
        return template(reference, null);
    }

    public byte[] template(ProjectReferenceData reference, ImportTemplateConfig config) {
        var columns = ExcelTemplateStyles.resolveColumns(
                ProjectExcelReader.mappableHeaders(), config, ProjectImportWorkbookWriter::templateHeader);
        var headers = columns.stream().map(ExcelTemplateStyles.ColumnSpec::header).toList();
        try (var book = new XSSFWorkbook()) {
            var sheet = book.createSheet("导入数据");
            ExcelTemplateStyles.writeHeaderAndNotes(book, sheet, columns, java.util.Set.of(), 0);
            var dropdowns = new ExcelDropdowns(book, sheet, headers, 2);
            var regions = new java.util.LinkedHashMap<String, List<String>>();
            for (var province : reference.provinces()) {
                regions.put(province.name(), reference.cities().stream()
                        .filter(city -> city.provinceId().equals(province.id()) && !city.legacyMunicipalityCity())
                        .map(city -> city.name()).toList());
            }
            dropdowns.dependent("省分", "地市", regions);
            dropdowns.list("协作省份", List.copyOf(regions.keySet()));
            dropdowns.list("行业版产品", com.pluto.ndi.projects.domain.IndustryProduct.VALUES);
            dropdowns.list("客户所属行业", reference.industries().stream()
                    .map(ProjectReferenceData.CodeLabel::label).toList());
            dropdowns.list("项目阶段", List.of("方案交流", "招投标", "已终止"));
            dropdowns.list("签约主体", List.of("省分签约", "数科签约"));
            var instructions = book.createSheet("填写说明");
            var font = book.createFont();
            font.setFontName("Arial");
            var style = book.createCellStyle();
            style.setFont(font);
            List<String> notes =
                    List.of(
                            "请勿修改“导入数据”工作表名称和表头；文件不超过 20 MB。",
                            "必填：省分、项目名称、项目负责人、客户需求、项目阶段、项目总金额。",
                            "三化类别根据四类预计金额自动识别：有值（含0）代表包含该类别，空值代表不包含；至少填写一项，合计不得超过项目总金额，单位为万元。",
                            "项目阶段支持方案交流、招投标和已终止。",
                            ImportCellValues.IDENTIFIER_HINT,
                            "首条项目进展与下一步动作均选填，各不超过10000字；任一项有值时按导入时点保存，均为空时不生成空进展；额外历史进展仍可使用“项目进展（YYYY年M月D日）”日期列。",
                            "项目负责人至少一人，多人以中英文分号分隔，允许“角色：姓名”并只保留姓名，导入后在项目详情配置职责并按需绑定账号。",
                            "负责人不必为系统账号，职责和账号绑定不授予项目权限；重复项目仅保留同地市同名的第一条。",
                            "拟招标月份选填；日期单元格按实际日期识别，文本支持 YYYY-MM、YYYY-MM-DD 及相应斜杠格式，系统按月份保存；应用场景可选填多个，用逗号分隔。",
                            "备注选填；项目负责人必须使用统一字段，不再接受旧人员列。",
                            "省分、地市、协作省份、客户所属行业、项目阶段、签约主体、行业版产品提供下拉，从第2行开始；地市按同一行省分联动，修改省分后须重新选择地市。直辖市的省分填写市名，地市选择区县简称，例如北京市、昌平；预检也接受区县全称。",
                            "行业版产品选填。行业留空默认其他。省市按当前导入权限提供，仅有地市权限时请填写授权地市。",
                            "选项来自下载时系统启用的字典，字典更新后请重新下载模板；粘贴可能绕过Excel校验，最终以系统预检结果为准。",
                            "应用场景仍支持多选，按系统场景名称用逗号分隔；拟招标月份可填写日期单元格或合法日期文本，不作为固定字典下拉。");
            for (int index = 0; index < notes.size(); index++) {
                var row = instructions.createRow(index);
                var cell = row.createCell(0);
                cell.setCellValue(notes.get(index));
                cell.setCellStyle(style);
            }
            ExcelTemplateStyles.appendColorLegend(book, instructions);
            instructions.setColumnWidth(0, notes.stream().mapToInt(ExcelHeader::width).max().orElse(110 * 256));
            return bytes(book);
        } catch (IOException exception) {
            throw new IllegalStateException("生成项目导入模板失败", exception);
        }
    }

    /** 从上传文件复制表头和指定行，保留列位置、单元格值和数字格式。 */
    public byte[] originalRows(byte[] source, String sheetName, int headerRowNumber, Map<Integer, List<String>> failures) {
        try {
            return ExcelWorkbook.originalRows(source, sheetName, headerRowNumber, failures);
        } catch (IOException exception) {
            throw new IllegalStateException("生成原始预检失败行工作簿失败", exception);
        }
    }

    public byte[] failedRows(List<ProjectImportRowEntity> rows) {
        try (var book = new XSSFWorkbook()) {
            var sheet = book.createSheet("预检未通过");
            var data = new ArrayList<Map<String, String>>();
            var headers = new LinkedHashSet<>(ProjectExcelReader.mappableHeaders());
            var extraHeaders = new TreeSet<String>();
            for (var row : rows) {
                if (!"FAILED".equals(row.status())) continue;
                Map<String, String> cells = row.sourcePayload() == null ? Map.of()
                        : json.readValue(row.sourcePayload(), new TypeReference<>() { });
                data.add(cells);
                extraHeaders.addAll(cells.keySet());
            }
            headers.addAll(extraHeaders);
            var columns = new ArrayList<String>();
            columns.add("Excel行号");
            columns.add("错误原因");
            columns.addAll(headers);
            writeHeader(book, sheet, columns, false);
            int index = 0;
            for (var row : rows) {
                if (!"FAILED".equals(row.status())) continue;
                var cells = data.get(index++);
                var target = sheet.createRow(index);
                target.createCell(0).setCellValue(row.rowNumber());
                target.createCell(1).setCellValue(String.join("；",
                        json.readValue(row.errors(), new TypeReference<List<String>>() { })));
                for (int column = 2; column < columns.size(); column++) {
                    target.createCell(column)
                            .setCellValue(cells.getOrDefault(columns.get(column), ""));
                }
            }
            return bytes(book);
        } catch (IOException exception) {
            throw new IllegalStateException("生成项目导入失败行报告失败", exception);
        }
    }

    private void writeHeader(XSSFWorkbook book, org.apache.poi.ss.usermodel.Sheet sheet, List<String> headers, boolean template) {
        var font = book.createFont();
        font.setFontName("Arial");
        font.setBold(true);
        var style = book.createCellStyle();
        style.setFont(font);
        style.setWrapText(template);
        style.setFillForegroundColor(IndexedColors.PALE_BLUE.getIndex());
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        var row = sheet.createRow(0);
        for (int index = 0; index < headers.size(); index++) {
            var cell = row.createCell(index);
            cell.setCellValue(headers.get(index));
            cell.setCellStyle(style);
            sheet.setColumnWidth(index, template ? ExcelHeader.width(headers.get(index)) : Math.min(38, Math.max(18, headers.get(index).length() * 2)) * 256);
        }
        sheet.createFreezePane(0, 1);
    }

    private byte[] bytes(XSSFWorkbook book) throws IOException {
        try (var output = new ByteArrayOutputStream()) {
            book.write(output);
            return output.toByteArray();
        }
    }
}
