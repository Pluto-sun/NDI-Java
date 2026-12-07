package com.pluto.ndi.shared.excel;

import java.io.*;
import java.util.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

/** 列表导出统一写普通文本，不执行用户内容中的公式。 */
public final class TabularWorkbook {
  private TabularWorkbook() {}

  public static byte[] write(List<String> fields, List<Map<String, String>> rows)
      throws IOException {
    try (var book = new XSSFWorkbook();
        var bytes = new ByteArrayOutputStream()) {
      var sheet = book.createSheet("导出数据");
      var header = sheet.createRow(0);
      for (int i = 0; i < fields.size(); i++) {
        header.createCell(i).setCellValue(fields.get(i));
        sheet.setColumnWidth(i, 24 * 256);
      }
      var style = book.createCellStyle();
      style.setWrapText(true);
      for (var values : rows) {
        var row = sheet.createRow(sheet.getLastRowNum() + 1);
        for (int i = 0; i < fields.size(); i++) {
          var cell = row.createCell(i);
          cell.setCellValue(Objects.toString(values.get(fields.get(i)), ""));
          cell.setCellStyle(style);
        }
      }
      sheet.createFreezePane(0, 1);
      book.write(bytes);
      return bytes.toByteArray();
    }
  }
}
