package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.Products;
import java.io.*;
import java.math.BigDecimal;
import java.util.*;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;

final class FormalExport {
    static byte[] write(List<Map<String,Object>> items) {
        try (var book=new SXSSFWorkbook(); var out=new ByteArrayOutputStream()) {
            var sheet=book.createSheet("正式项目");
            var header=sheet.createRow(0);
            var labels=List.of("统一项目名称","合同编号","业务编号","签约项目来源组织","签约项目来源省分",
                    "签约计收归属省分","归属地市","客户名称","客户所属行业","负责人","应用场景","签约主体","签约日期",
                    "合同总额（万元）","5G（万元）","格物（万元）","工业大数据（万元）","万悟（万元）",
                    "累计计收（万元）","计收状态","是否标杆项目");
            for (int i=0;i<labels.size();i++) header.createCell(i).setCellValue(labels.get(i));
            int n=0;
            for (var m:items) {
                var r=sheet.createRow(++n);
                var p=(Products)m.get("products");
                boolean biz="BIZ".equals(m.get("refType"));
                var values=new Object[]{m.get("unifiedName"),biz?"":m.get("refNo"),biz?m.get("refNo"):"",
                    m.get("sourceOrg"),m.get("sourceProvince"),m.get("province"),m.get("city"),m.get("customerName"),
                    m.get("industry"),m.get("owner"),m.get("scenario"),m.get("signEntity"),m.get("signDate"),
                    m.get("contractAmount"),p==null?null:p.net5g(),p==null?null:p.gewu(),
                    p==null?null:p.bigData(),p==null?null:p.wangwu(),m.get("revenueTotal"),
                    m.get("revenueStatus"),Boolean.TRUE.equals(m.get("benchmark"))?"是":"否"};
                for (int i=0;i<values.length;i++) {
                    var cell=r.createCell(i);
                    // Excel 数值仅可靠保留 15 位有效数字，超出时按原始十进制文本导出。
                    if (values[i] instanceof BigDecimal decimal && decimal.stripTrailingZeros().precision() > 15)
                        cell.setCellValue(decimal.toPlainString());
                    else if (values[i] instanceof Number amount) cell.setCellValue(amount.doubleValue());
                    else cell.setCellValue(Objects.toString(values[i],""));
                }
            }
            book.write(out);
            return out.toByteArray();
        } catch (IOException e) { throw new UncheckedIOException(e); }
    }
}
