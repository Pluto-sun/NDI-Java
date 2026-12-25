package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalBatch.PreviewRow;
import com.pluto.ndi.formal.dto.FormalData.Reference;
import com.pluto.ndi.shared.excel.ExcelHeader;
import com.pluto.ndi.shared.excel.ExcelTemplateStyles;
import com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement;
import com.pluto.ndi.shared.imports.ImportTemplateConfig;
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
    private static final Set<String> REQUIRED_HEADERS = Set.of(
            "统一项目名称", "签约项目来源组织", "签约项目来源省分", "签约计收归属省分", "客户名称", "合同总额（万元）");
    private static final Set<String> CONDITIONAL_HEADERS = Set.of(
            "合同编号", "业务编号", "归属地市", "5G（万元）", "格物（万元）", "工业大数据（万元）", "万悟（万元）");

    static byte[] template() {
        return template(null);
    }

    static byte[] template(ImportTemplateConfig config) {
        try (var book=new XSSFWorkbook(); var out=new ByteArrayOutputStream()) {
            var sheet=book.createSheet("正式项目");
            var columns = config != null
                    ? ExcelTemplateStyles.resolveColumns(HEADERS, config, field -> field)
                    : HEADERS.stream().map(field -> new ExcelTemplateStyles.ColumnSpec(
                            field, field, defaultRequirement(field), "")).toList();
            ExcelTemplateStyles.writeHeaderAndNotes(book, sheet, columns, Set.of("合同编号", "业务编号"), 1);
            var guide = book.createSheet("填写说明");
            guide.createRow(0).createCell(0).setCellValue("Excel 文件最大 20 MB。请从“正式项目”工作表第 3 行开始填写（第 2 行为填写说明行）。");
            guide.createRow(1).createCell(0).setCellValue("合同编号与业务编号至少填写一项，同时填写优先合同编号，各最多100字符。示例 HT-001、000042。");
            ExcelTemplateStyles.appendColorLegend(book, guide);
            guide.setColumnWidth(0, 62 * 256);
            book.write(out);
            return out.toByteArray();
        } catch (IOException ex) { throw new UncheckedIOException(ex); }
    }

    private static ImportTemplateFieldRequirement defaultRequirement(String field) {
        if (REQUIRED_HEADERS.contains(field)) return ImportTemplateFieldRequirement.REQUIRED;
        if (CONDITIONAL_HEADERS.contains(field)) return ImportTemplateFieldRequirement.CONDITIONAL;
        return ImportTemplateFieldRequirement.OPTIONAL;
    }

    static List<PreviewRow> read(byte[] file, Reference ref) {
        try (var book=new XSSFWorkbook(new ByteArrayInputStream(file))) {
            if (book.isMacroEnabled()) throw INVALID.error();
            Sheet sheet = null;
            for (int idx = 0; idx < book.getNumberOfSheets(); idx++) {
                if (book.isSheetHidden(idx) || book.isSheetVeryHidden(idx)) continue;
                var candidate = book.getSheetAt(idx);
                if ("填写说明".equals(candidate.getSheetName())) continue;
                if (sheet != null) throw INVALID.error();
                sheet = candidate;
            }
            if (sheet == null) throw INVALID.error();
            var header=sheet.getRow(0);
            if (header==null || header.getLastCellNum()<=0 || header.getLastCellNum()>HEADERS.size()) throw INVALID.error();
            int headerWidth = header.getLastCellNum();
            var columnToCanonical = new LinkedHashMap<Integer, Integer>();
            var seenCanonical = new HashSet<Integer>();
            for (int i=0;i<headerWidth;i++) {
                var raw = text(header, i, false);
                if (raw == null) throw INVALID.error();
                int canonical = HEADERS.indexOf(ExcelHeader.title(raw));
                if (canonical < 0 || !seenCanonical.add(canonical)) throw INVALID.error();
                columnToCanonical.put(i, canonical);
            }
            var rows=new ArrayList<PreviewRow>();
            for (var row:sheet) {
                if (row.getRowNum()==0) continue;
                if (row.getRowNum()==1 && ExcelTemplateStyles.isNoteRow(row)) continue;
                int n=row.getRowNum()+1;
                try {
                    if (row.getLastCellNum()>headerWidth) throw INVALID.error();
                    var values=new String[HEADERS.size()];
                    for (var entry : columnToCanonical.entrySet()) {
                        int canonical = entry.getValue();
                        values[canonical] = text(row, entry.getKey(), canonical == 12);
                    }
                    if (Arrays.stream(values).allMatch(Objects::isNull)) continue;
                    rows.add(new PreviewRow(n,parse(values,ref),null,List.of()));
                } catch (BusinessException | IllegalArgumentException | java.time.DateTimeException ex) {
                    rows.add(new PreviewRow(n,null,null,List.of("请核对合同编号与业务编号（至少一项，各最多100字符）、省市、行业、签约日期及金额")));
                }
            }
            if (rows.isEmpty()) throw INVALID.error();
            return rows;
        } catch (IOException | RuntimeException ex) { throw INVALID.error(); }
    }

    private static String text(Row row,int i, boolean dateColumn) {
        var cell=row.getCell(i);
        if (cell==null || cell.getCellType()==CellType.BLANK) return null;
        if (cell.getCellType()==CellType.NUMERIC) {
            if (dateColumn && DateUtil.isCellDateFormatted(cell)) return cell.getLocalDateTimeCellValue().toLocalDate().toString();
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
        String contract=RevenueReference.strip(v[1]), business=RevenueReference.strip(v[2]);
        if (RevenueReference.tooLong(contract) || RevenueReference.tooLong(business)
                || contract.isEmpty() && business.isEmpty()) throw INVALID.error();
        var province=ref.provinces().stream().filter(p->p.name().equals(v[5])).findFirst().orElseThrow(INVALID::error);
        var city=v[6]==null?null:ref.cities().stream().filter(c->c.provinceId().equals(province.id())
                && c.name().equals(v[6])).findFirst().orElseThrow(INVALID::error).id();
        var industry=v[8]==null?null:ref.industries().entrySet().stream()
                .filter(e->e.getKey().equals(v[8]) || e.getValue().equals(v[8]))
                .findFirst().orElseThrow(INVALID::error).getKey();
        if (v[19]!=null && !Set.of("是","否").contains(v[19])) throw INVALID.error();
        return new FormalWrite("CONTRACT",contract.isEmpty()?business:contract,v[3],v[4],province.id(),city,v[0],
                "是".equals(v[19]),v[18],v[7],v[9],industry,v[10],v[11],v[12]==null?null:LocalDate.parse(v[12]),
                total,products,null,null,null,contract.isEmpty());
    }
}
