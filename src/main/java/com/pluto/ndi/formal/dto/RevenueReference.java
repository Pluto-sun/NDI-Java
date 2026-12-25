package com.pluto.ndi.formal.dto;

import java.util.regex.Pattern;

/** 计收写入、治理及全量回算共用，与 V97 的 ICU 空白和 CHAR_LENGTH 对齐。 */
public record RevenueReference(String candidate, boolean fallback, String reasonCode) {
    private static final Pattern SPACE = Pattern.compile("(?U)^\\s+|\\s+$");

    public static String strip(String raw) {
        return raw == null ? "" : SPACE.matcher(raw).replaceAll("");
    }

    public static void validateNumber(String type, String number) {
        if (!"CONTRACT".equals(type) || number.isEmpty() || tooLong(number)) throw FormalError.INVALID.error();
    }

    public static String clean(String raw) {
        String value = strip(raw);
        return "--".equals(value) ? "" : value;
    }

    public static boolean tooLong(String value) {
        return value.codePointCount(0,value.length()) > 100;
    }

    public static RevenueReference of(String contract, String business) {
        String c = clean(contract), b = clean(business);
        if (tooLong(c) || tooLong(b)) return new RevenueReference(null,false,"REFERENCE_TOO_LONG");
        if (!c.isEmpty()) return new RevenueReference(c,false,null);
        if (!b.isEmpty()) return new RevenueReference(b,true,null);
        return new RevenueReference(null,false,"MISSING_REFERENCE");
    }
}
