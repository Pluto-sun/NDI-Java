package com.pluto.ndi.capabilities.review.util;

import com.pluto.ndi.capabilities.review.domain.AgentReviewFields;
import com.pluto.ndi.shared.excel.ExcelHeader;
import com.pluto.ndi.shared.excel.ExcelTemplateStyles;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.excel.ImportCellValues;
import com.pluto.ndi.shared.imports.ImportTemplateConfig;
import java.io.IOException;
import java.util.List;
import java.util.Set;

public final class AgentReviewTemplate {
  private AgentReviewTemplate() {}

  public static byte[] build(boolean admin, List<String> provinces) throws IOException {
    return build(admin, provinces, null);
  }

  public static byte[] build(boolean admin, List<String> provinces, ImportTemplateConfig config)
      throws IOException {
    var fields = admin ? AgentReviewFields.ALL : AgentReviewFields.APPLICATION;
    var columns = ExcelTemplateStyles.resolveColumns(fields, config, field -> title(field, provinces));
    var notes = List.of(
        "数据列为常规格式。申请字段均必填，省分、项目状态请从下拉列表选择。单次最多 2000 条数据行。",
        "申请认定金额单位为万元，须大于 0。金额小数超过 6 位自动截断。",
        "项目名称须由填报人核对与合同完全一致，系统不会核验外部合同。",
        "评审材料是否提交由实际有效附件自动计算，无需映射。Excel 不会创建材料附件。",
        admin
            ? "评审字段全空时导入草稿。导入历史正式结果时须选择是否通过评阅和智能体状态，评审说明选填。"
            : "仅支持负责省份内的申请字段，导入后为草稿，不自动提交评审。",
        admin
            ? "通过时认定金额（万元）须大于 0 且不得超过申请金额，未通过时留空或填 0。"
            : "请在导入后核对草稿。",
        ImportCellValues.IDENTIFIER_HINT,
        "合同编号去除首尾空白后全局判重，不覆盖既有记录。");
    return ExcelWorkbook.guidedTemplate(columns, Set.of(), notes, dropdowns -> {
      dropdowns.list("省分", provinces);
      AgentReviewFields.OPTIONS.forEach((field, options) -> {
        if (fields.contains(field)) dropdowns.list(field, options);
      });
    });
  }

  private static String title(String field, List<String> provinces) {
    return switch (field) {
      case "接口人" -> ExcelHeader.required(field, "张明");
      case "省分" -> ExcelHeader.required(field, provinces.isEmpty() ? "暂无可选省分" : provinces.getFirst());
      case "合同编号" -> ExcelHeader.required(field, "HT-2026-001");
      case "智能体应用项目名称" -> ExcelHeader.required(field, "冲压车间智能改造");
      case "最终客户名称" -> ExcelHeader.required(field, "示例汽车有限公司");
      case "项目状态" -> ExcelHeader.required(field, "已立项");
      case "申请认定金额（万元）" -> ExcelHeader.required(field, "12.5");
      case "是否通过评阅" -> ExcelHeader.conditional(field, "导入正式评审结果时必填", "是");
      case "智能体状态" -> ExcelHeader.conditional(field, "导入正式评审结果时必填", "已上线");
      case "评审说明" -> ExcelHeader.optional(field, "材料齐全");
      case "认定金额（万元）" -> ExcelHeader.conditional(field, "通过评阅时必填", "10");
      default -> throw new IllegalArgumentException("缺少评审导入示例：" + field);
    };
  }
}
