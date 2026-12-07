package com.pluto.ndi.shared.excel;

/** 各工作簿导入入口共用的文件字节数上限。 */
public final class ExcelImportLimits {
    public static final int MAX_ROWS = 2000;
    public static final int MAX_BYTES = 20 * 1024 * 1024;
    private ExcelImportLimits() {}
}
