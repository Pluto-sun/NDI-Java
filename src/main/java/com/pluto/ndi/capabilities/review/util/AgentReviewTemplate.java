package com.pluto.ndi.capabilities.review.util;

import com.pluto.ndi.capabilities.review.domain.AgentReviewFields;
import com.pluto.ndi.shared.excel.ExcelWorkbook;
import com.pluto.ndi.shared.excel.ImportCellValues;
import java.io.*;
import java.util.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

/** 在公共模板上补充本流程说明，保留公共下拉范围和文本单元格策略。 */
public final class AgentReviewTemplate {
  private AgentReviewTemplate() {}

  public static byte[] build(boolean admin, List<String> provinces) throws IOException {
    var fields = admin ? AgentReviewFields.ALL : AgentReviewFields.APPLICATION;
    var bytes =
        ExcelWorkbook.template(
            fields,
            Set.of("合同编号"),
            dropdowns -> {
              dropdowns.list("省分", provinces);
              AgentReviewFields.OPTIONS.forEach(
                  (k, v) -> {
                    if (fields.contains(k)) dropdowns.list(k, v);
                  });
            });
    try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(bytes));
        var output = new ByteArrayOutputStream()) {
      var guide = workbook.getSheet("填写说明");
      var notes =
          List.of(
              "申请字段均必填；单次最多 2000 条数据行，文件最多 20 MB。",
              "申请认定金额与认定金额单位为万元，通过时大于 0、小数最多6位且超出自动截断，认定金额不得超过申请金额。",
              "项目名称须由填报人核对与合同完全一致，系统不会核验外部合同。",
              "评审材料是否提交由实际有效附件自动计算，无需映射；Excel 不会创建材料附件。",
              admin
                  ? "申请完整且评审字段全空时导入草稿；评审完整有效时导入历史正式结果；部分评审字段报错。未通过时认定金额可空或0，评审说明选填。"
                  : "仅支持负责省份内的申请字段，导入后为草稿，不自动提交评审。",
              ImportCellValues.IDENTIFIER_HINT,
              "合同编号去除首尾空白后全局判重，不覆盖既有记录。");
      int index = guide.getLastRowNum() + 2;
      for (var note : notes) {
        guide.createRow(index++).createCell(0).setCellValue(note);
      }
      guide.setColumnWidth(0, 100 * 256);
      workbook.write(output);
      return output.toByteArray();
    }
  }
}
