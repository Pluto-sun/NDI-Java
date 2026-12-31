package com.pluto.ndi.shared.excel;

import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import org.springframework.http.*;
import org.springframework.util.MultiValueMap;

public enum ExportFormat {
    CSV("csv", "text/csv;charset=UTF-8"),
    XLSX("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

    private final String extension;
    private final MediaType mediaType;

    ExportFormat(String extension, String type) {
        this.extension = extension;
        this.mediaType = MediaType.parseMediaType(type);
    }

    public String extension() { return extension; }
    public MediaType mediaType() { return mediaType; }

    public static ExportFormat parse(String value) {
        for (var format : values()) if (format.extension.equals(value)) return format;
        throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
    }

    public static ExportFormat from(MultiValueMap<String, String> query, ExportFormat fallback) {
        if (query == null || !query.containsKey("format")) return fallback;
        var values = query.get("format");
        if (values == null || values.size() != 1) throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        return parse(values.getFirst());
    }

    public byte[] render(List<String> fields, List<Map<String, String>> rows) {
        if (this == CSV) return FilteredCsvExport.write(fields, rows);
        try {
            return TabularWorkbook.write(fields, rows);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public ResponseEntity<byte[]> attachment(String stem, byte[] bytes) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + stem + "." + extension)
                .body(bytes);
    }
}
