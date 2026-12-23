package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalBatch.PreviewRow;
import com.pluto.ndi.formal.dto.FormalData.Reference;
import com.pluto.ndi.shared.web.BusinessException;
import java.io.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import static com.pluto.ndi.formal.dto.FormalError.INVALID;

final class FormalWorkbook {
    private static final List<String> HEADERS=List.of("统一项目名称","合同编号","业务编号","签约项目来源组织",
            "签约项目来源省分","签约计收归属省分","归属地市","客户名称","客户所属行业","负责人","应用场景",
            "签约主体","签约日期","合同总额（万元）","5G（万元）","格物（万元）","工业大数据（万元）",
            "万悟（万元）","合同名称","确认修改统一项目名称（是/否）");

    static byte[] template() {
        try (var book=new XSSFWorkbook(); var out=new ByteArrayOutputStream()) {
            var sheet=book.createSheet("正式项目");
            sheet.createFreezePane(1,1);
            var header=sheet.createRow(0);
            var text=book.createCellStyle();
            text.setDataFormat(book.createDataFormat().getFormat("@"));
            for (int i=0;i<HEADERS.size();i++) {
                header.createCell(i).setCellValue(HEADERS.get(i));
                sheet.setColumnWidth(i,Math.max(20,HEADERS.get(i).length()*2+4)*256);
                if (i==1 || i==2) sheet.setDefaultColumnStyle(i,text);
            }
            book.write(out);
            return out.toByteArray();
        } catch (IOException ex) { throw new UncheckedIOException(ex); }
    }

    static List<PreviewRow> read(byte[] file, Reference ref) {
        try (var book=new XSSFWorkbook(new ByteArrayInputStream(file))) {
            if (book.getNumberOfSheets()!=1 || book.isMacroEnabled()) throw INVALID.error();
            var sheet=book.getSheetAt(0);
            var header=sheet.getRow(0);
            if (header==null || header.getLastCellNum()!=HEADERS.size()) throw INVALID.error();
            for (int i=0;i<HEADERS.size();i++)
                if (!HEADERS.get(i).equals(text(header,i))) throw INVALID.error();
            var rows=new ArrayList<PreviewRow>();
            for (var row:sheet) {
                if (row.getRowNum()==0) continue;
                int n=row.getRowNum()+1;
                try {
                    if (row.getLastCellNum()>HEADERS.size()) throw INVALID.error();
                    var values=new String[HEADERS.size()];
                    for (int i=0;i<values.length;i++) values[i]=text(row,i);
                    if (Arrays.stream(values).allMatch(Objects::isNull)) continue;
                    rows.add(new PreviewRow(n,parse(values,ref),null,List.of()));
                } catch (BusinessException | IllegalArgumentException | java.time.DateTimeException ex) {
                    rows.add(new PreviewRow(n,null,null,List.of("请核对编号类型、省市、行业、签约日期及金额")));
                }
            }
            if (rows.isEmpty()) throw INVALID.error();
            return rows;
        } catch (IOException | RuntimeException ex) { throw INVALID.error(); }
    }

    private static String text(Row row,int i) {
        var cell=row.getCell(i);
        if (cell==null || cell.getCellType()==CellType.BLANK) return null;
        if (cell.getCellType()==CellType.NUMERIC) {
            if (i==12 && DateUtil.isCellDateFormatted(cell)) return cell.getLocalDateTimeCellValue().toLocalDate().toString();
            return BigDecimal.valueOf(cell.getNumericCellValue()).stripTrailingZeros().toPlainString();
        }
        if (cell.getCellType()!=CellType.STRING) throw INVALID.error();
        var value=cell.getStringCellValue().strip();
        return value.isEmpty()?null:value;
    }

    private static BigDecimal amount(String value) {
        if (value==null) return BigDecimal.ZERO;
        if (!value.matches("[0-9]{1,16}(\\.[0-9]{1,2})?")) throw INVALID.error();
        return new BigDecimal(value);
    }

    private static FormalWrite parse(String[] v,Reference ref) {
        var products=new Products(amount(v[14]),amount(v[15]),amount(v[16]),amount(v[17]));
        var total=amount(v[13]);
        products.checkedTotal(total);
        boolean network=products.net5g().compareTo(products.total())==0;
        if ((v[1]==null)==(v[2]==null) || network!=(v[2]!=null)) throw INVALID.error();
        var province=ref.provinces().stream().filter(p->p.name().equals(v[5])).findFirst().orElseThrow(INVALID::error);
        var city=v[6]==null?null:ref.cities().stream().filter(c->c.provinceId().equals(province.id())
                && c.name().equals(v[6])).findFirst().orElseThrow(INVALID::error).id();
        var industry=v[8]==null?null:ref.industries().entrySet().stream()
                .filter(e->e.getKey().equals(v[8]) || e.getValue().equals(v[8]))
                .findFirst().orElseThrow(INVALID::error).getKey();
        if (v[19]!=null && !Set.of("是","否").contains(v[19])) throw INVALID.error();
        return new FormalWrite(network?"BIZ":"CONTRACT",network?v[2]:v[1],v[3],v[4],province.id(),city,v[0],
                "是".equals(v[19]),v[18],v[7],v[9],industry,v[10],v[11],v[12]==null?null:LocalDate.parse(v[12]),
                total,products,null,null,null);
    }
}
