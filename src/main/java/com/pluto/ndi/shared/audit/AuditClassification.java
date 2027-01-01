package com.pluto.ndi.shared.audit;

import java.util.Locale;

/** 兼容未显式指定分类的旧埋点及历史事件。 */
public record AuditClassification(String module, String actionType, String result) {
    public static AuditClassification of(String resource, String event) {
        String type = resource.toUpperCase(Locale.ROOT);
        String code = event.toUpperCase(Locale.ROOT);
        return new AuditClassification(module(type, code), action(type, code),
                code.endsWith("_FAILED") || code.equals("FAILED") ? "FAILURE" : "SUCCESS");
    }

    private static String module(String type, String code) {
        if (code.equals("IDENTITY_LOGIN") || code.equals("IDENTITY_LOGIN_FAILED") || code.equals("IDENTITY_LOGOUT")) return "AUTH";
        if (code.equals("BENCHMARK") || type.contains("BENCHMARK")) return "BENCHMARK";
        if (type.contains("CONFIG") || type.equals("OPERATION_LOG")) return "ADMIN";
        if (type.contains("APPROVAL") || code.matches("(.*_)?(APPROVE[D]?|REJECT(ED)?|WITHDRAW(N)?|REVIEWED|RETURNED|SUBMITTED)")) return "APPROVAL";
        if (type.contains("NOTIFICATION") || type.contains("MESSAGE")) return "NOTIFICATION";
        if (type.contains("FEEDBACK")) return "FEEDBACK";
        if (type.contains("DIGITAL_MAPPING")) return "DIGITAL_MAPPING";
        return switch (type.split("_", 2)[0]) {
            case "IDENTITY", "ACCOUNT" -> "ACCOUNT";
            case "PROJECTS", "PROJECT", "OPPORTUNITY", "OPPORTUNITIES", "SNAPSHOT" -> "OPPORTUNITY";
            case "FORMAL" -> "FORMAL";
            case "PRODUCTION", "SCHEDULING" -> "PRODUCTION";
            case "REVENUE" -> "REVENUE";
            case "GEWU" -> "GEWU";
            case "WANGWU" -> "WANGWU";
            case "AGENT", "AGENTS", "MONTHLY" -> "AGENT";
            case "BACKUP", "RESTORE" -> "BACKUP";
            case "ADMIN", "SYSTEM" -> "ADMIN";
            default -> "OTHER";
        };
    }

    private static String action(String type, String code) {
        if (code.equals("IDENTITY_LOGIN") || code.equals("IDENTITY_LOGIN_FAILED")) return "LOGIN";
        if (code.equals("IDENTITY_LOGOUT")) return "LOGOUT";
        if (code.contains("EXPORT")) return "EXPORT";
        if (type.contains("CONFIG")) return "CONFIGURE";
        if (code.contains("IMPORT") || type.endsWith("_IMPORT")) return "IMPORT";
        if (code.contains("DOWNLOAD")) return "DOWNLOAD";
        if (code.contains("UPLOAD")) return "UPLOAD";
        if (code.contains("ROLLBACK")) return "ROLLBACK";
        if (code.contains("WITHDRAW")) return "WITHDRAW";
        if (code.equals("REVIEWED")) return "APPROVE";
        if (code.equals("RETURNED") || code.contains("REJECT")) return "REJECT";
        if (code.endsWith("APPROVE") || code.endsWith("APPROVED")) return "APPROVE";
        if (code.contains("SUBMIT")) return "SUBMIT";
        if (code.contains("DELETE") || code.endsWith("REMOVED")) return "DELETE";
        if (code.contains("MERGE") || type.endsWith("_MERGE")) return "MERGE";
        if (code.contains("CONVERT") || code.contains("PROMOTED")) return "CONVERT";
        if (code.contains("CREATE") || code.endsWith("BOOTSTRAPPED") || code.equals("BACKUP_REQUESTED")) return "CREATE";
        if (code.matches(".*(UPDATE|CHANGE|RESET|EDIT|BENCHMARK|HANDLED|RECOGNIZED|REASSIGNED|DIRECT|APPLY|RESOLVE|RECALCULATE|TOGGLE|ENABLE|DISABLE|TRIGGER|REMINDER|APPLIED|READ|ADVANCED|APPENDED|SAVED|FORWARD|RESTORED|BACKFILL|RESOLVED).*"))
            return "UPDATE";
        return "OTHER";
    }
}
