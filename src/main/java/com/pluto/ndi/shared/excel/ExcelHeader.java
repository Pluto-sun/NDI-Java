package com.pluto.ndi.shared.excel;

import java.util.regex.Pattern;

/** 只用于比较，检查结果和映射请求始终保留原列键。 */
public final class ExcelHeader {
    private static final Pattern COLUMN = Pattern.compile("(?:（[A-Z]+列）)+$");
    private static final Pattern NOTE = Pattern.compile(
            "（(?:必填|选填|条件必填，.+?)，例：.+）$", Pattern.DOTALL);

    private ExcelHeader() {}

    public static String required(String field, String example) {
        return field + "（必填，例：" + example + "）";
    }

    public static String optional(String field, String example) {
        return field + "（选填，例：" + example + "）";
    }

    public static String conditional(String field, String condition, String example) {
        return field + "（条件必填，" + condition + "，例：" + example + "）";
    }

    public static int width(String title) {
        int units = title.codePoints().map(c -> c < 128 ? 1 : 2).sum();
        return Math.min(255, Math.max(18, units + 5)) * 256;
    }

    public static String title(String key) {
        var name = COLUMN.matcher(key.strip()).replaceFirst("").stripTrailing();
        if (name.startsWith("*") || name.startsWith("＊")) name = name.substring(1).stripLeading();
        return NOTE.matcher(name).replaceFirst("").stripTrailing();
    }
}
