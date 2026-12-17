package com.pluto.ndi.shared.excel;

import java.util.regex.Pattern;

/** 只用于比较，检查结果和映射请求始终保留原列键。 */
public final class ExcelHeader {
    private static final Pattern COLUMN = Pattern.compile("(?:（[A-Z]+列）)+$");
    private static final Pattern NOTE = Pattern.compile(
            "（(?:必填|选填|条件必填，.+?)，例：.+）$", Pattern.DOTALL);

    private ExcelHeader() {}

    public static String title(String key) {
        var name = COLUMN.matcher(key.strip()).replaceFirst("").stripTrailing();
        if (name.startsWith("*") || name.startsWith("＊")) name = name.substring(1).stripLeading();
        return NOTE.matcher(name).replaceFirst("").stripTrailing();
    }
}
