package com.pluto.ndi.documents.service;

import com.pluto.ndi.shared.excel.ExportFormat;

import java.io.InputStream;
import java.util.UUID;

/** 向业务模块提供服务端生成文件的对象存储接口。 */
public interface ExportFileDirectory {

    void storeExport(UUID exportId, ExportFormat format, byte[] content);

    InputStream openExport(UUID exportId, ExportFormat format);

    default void storeCsv(UUID exportId, byte[] content) {
        storeExport(exportId, ExportFormat.CSV, content);
    }

    default InputStream openCsv(UUID exportId) {
        return openExport(exportId, ExportFormat.CSV);
    }
}
