package com.pluto.ndi.revenue.util;

import com.pluto.ndi.revenue.domain.Revenue;
import com.pluto.ndi.revenue.domain.RevenueImport;
import com.pluto.ndi.revenue.service.RevenueService.Reference;
import com.pluto.ndi.shared.excel.*;

import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.xssf.usermodel.XSSFCell;

import java.io.IOException;
import java.util.*;

/** 日期读取为日历日期，金额读取原始数值；文本标识沿用单元格格式保留前导零。 */
public final class RevenueExcel {
    private RevenueExcel() {}

    public static ExcelWorkbook.Inspection inspect(String fileName, byte[] bytes, List<String> fields)
            throws IOException {
        return ExcelWorkbook.inspect(fileName, bytes, fields, ExcelWorkbook.INCLUDE_ALL_HEADERS, true);
    }

    public static List<ExcelWorkbook.Line> read(
            byte[] bytes,
            String sheetName,
            Integer rowNo,
            Map<String, String> mapping,
            List<String> fields)
            throws IOException {
        return ExcelWorkbook.read(bytes, sheetName, rowNo, mapping, fields, RevenueExcel::formatNumericCell, true);
    }

    private static String formatNumericCell(String field, Cell cell) {
        return switch (field) {
            case "条款金额", RevenueFields.SOURCE_AMOUNT, "认定金额" ->
                    ((XSSFCell) cell).getRawValue();
            default -> null;
        };
    }

    public static byte[] template(Reference reference) throws IOException {
        return template(reference, null);
    }

    public static byte[] template(Reference reference, com.pluto.ndi.shared.imports.ImportTemplateConfig config) throws IOException {
        var columns = ExcelTemplateStyles.resolveColumns(
                RevenueImport.fields(), config, RevenueExcel::header);
        return ExcelWorkbook.guidedTemplate(columns, Set.of(), instructions(reference), dropdowns -> {
            var provinces = reference.provinces().stream().map(p -> p.name()).toList();
            var sources = new ArrayList<>(provinces);
            if (reference.specialSources()) sources.add("具体组织");
            sources.addAll(reference.fixedOrganizations().keySet());
            dropdowns.list("省份名称", sources);
            reference.fixedOrganizations().forEach((source, organization) ->
                    dropdowns.conditionalList("省份名称", source, "地市/组织名称", List.of(organization)));
            dropdowns.list(Revenue.CATEGORY_FIELD, Revenue.CATEGORIES.stream().sorted().toList());
            dropdowns.list(RevenueImport.STATUS, Revenue.PROJECT_STATUSES);
            var integrated = new ArrayList<>(provinces);
            integrated.addAll(reference.integratedOrganizations());
            dropdowns.list(RevenueImport.PROVINCE, integrated);
        });
    }

    private static String header(String field) {
        return switch (field) {
            case "地市/组织名称" -> ExcelHeader.conditional(field, "选择具体组织时必填全称", "示例制造有限公司");
            case "业务号码/项目编号" -> ExcelHeader.conditional(field, "合同编号为空时必填，最多100字符", "000042");
            case "合同编号" -> ExcelHeader.conditional(field, "与业务号码/项目编号至少填写一项，最多100字符", "HT-2026-001");
            case RevenueImport.AMOUNT -> ExcelHeader.conditional(field, "网络化时必填且非零", "12800.50");
            case RevenueImport.PROJECT, RevenueImport.STATUS -> ExcelHeader.conditional(field,
                    "数字化或智能化且认定金额非零时必填",
                    field.equals(RevenueImport.PROJECT) ? "智能工厂建设" : Revenue.PROJECT_STATUSES.getFirst());
            case RevenueImport.PROVINCE -> ExcelHeader.conditional(field, "认定金额非零时必填", "广东省");
            default -> RevenueImport.REQUIRED.contains(field)
                    ? ExcelHeader.required(field, example(field)) : ExcelHeader.optional(field, example(field));
        };
    }

    private static String example(String field) {
        return switch (field) {
            case "月账期", "费用账期" -> "2026-05";
            case "省份名称" -> "广东省";
            case "系统分类" -> "政企运营平台";
            case "业务号码/项目编号" -> "XM-2026-001";
            case "项目名称" -> "智能工厂建设";
            case "产品线" -> "PL01";
            case "产品线名称" -> "工业互联网";
            case "项目经理ID" -> "M1001";
            case "项目经理" -> "张明";
            case "条款编号" -> "2";
            case "合同名称" -> "智能工厂建设合同";
            case "审签日期" -> "2026-05-06";
            case "条款金额" -> "60000.00";
            case "客户名称", "自然客户名称" -> "示例制造有限公司";
            case "自然客户id" -> "C1001";
            case "产品编码" -> "P1001";
            case "产品名称" -> "设备联网服务";
            case Revenue.CATEGORY_FIELD -> "数字化";
            case "一级行业编码" -> "C";
            case "一级行业名称" -> "制造业";
            case "二级行业编码" -> "36";
            case "二级行业名称" -> "汽车制造业";
            case "三级行业编码" -> "361";
            case "三级行业名称" -> "汽车整车制造";
            case "四级行业编码" -> "3612";
            case "四级行业名称" -> "新能源车整车制造";
            case "是否工业" -> "是";
            case "税率" -> "6%";
            case RevenueFields.SOURCE_AMOUNT -> "12800.50";
            default -> throw new IllegalArgumentException(field);
        };
    }

    private static List<String> instructions(Reference reference) {
        var lines = new ArrayList<>(List.of(
                "省份名称、三化分类、项目状态、对应省分（集成）请从下拉选择。省份名称按当前导入权限显示。",
                "对应省分（集成）可选授权省分、数科或数智。标准省份的地市可留空或填--。",
                "三项金额均以元填写，允许负数，最多15位小数，超限报错。超过15位有效数字请用文本单元格，避免 Excel 改写。来源金额选填，允许明确填写0，不将空值改为0。",
                "必填：费用账期、省份名称、产品名称、三化分类；合同编号与业务号码/项目编号至少填写一项。",
                "月账期、费用账期支持年月、完整日期或 Excel 日期；审签日期选填，支持Excel日期、横线或斜线日期、日期时间以及--（无日期）。",
                "条款编号选填；留空或--统一为空，仅纯数字条款编号去除前导零（002与2均保存为2），混合编号保留。",
                "网络化不参与重复校验；数字化、智能化按费用账期＋合同编号＋条款编号＋业务号码/项目编号＋自然客户名称＋产品编码＋产品名称七字段组合唯一；条款编号、自然客户名称和产品编码留空或--时按空字符串参与判重。",
                "同时填写优先合同编号（示例 HT-001），否则使用业务号码/项目编号（示例 000042），各最多100字符，-- 视为空。空合同编号按空字符串参与判重。",
                "网络化须有该来源的直接认定权限，填写非零的认定金额及对应省分（集成）。",
                "数字化、智能化未填认定金额或为零时按未认定导入。非零时须填写通报项目名称、项目状态、对应省分（集成）。",
                "对该来源有直接认定权限时认定直接生效，否则须有发起认定权限并指定有权审核该来源的审核人。",
                ImportCellValues.IDENTIFIER_HINT));
        if (reference.specialSources()) lines.add("选择具体组织时，地市/组织名称须填写有权导入的组织全称。");
        reference.fixedOrganizations().forEach((source, organization) ->
                lines.add("省份名称选择" + source + "时，地市/组织名称仅允许" + organization + "，留空自动补齐。"));
        return lines;
    }
}
