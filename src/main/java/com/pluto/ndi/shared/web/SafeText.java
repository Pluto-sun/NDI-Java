package com.pluto.ndi.shared.web;

/** 辅助上下文按数据库字符数截断，保留完整的 Unicode 码点。 */
public final class SafeText {
    private SafeText() {}

    public static String truncate(String value, int limit) {
        if (value == null || value.length() <= limit) return value;
        if (limit <= 0) return "";
        int end = 0;
        for (int i = 0; i < limit && end < value.length(); i++)
            end += Character.charCount(value.codePointAt(end));
        return value.substring(0, end);
    }
}
