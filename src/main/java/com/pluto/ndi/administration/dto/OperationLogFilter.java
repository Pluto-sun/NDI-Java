package com.pluto.ndi.administration.dto;

import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import java.time.*;
import java.util.Map;
import java.util.Set;

public record OperationLogFilter(Instant start, Instant end, String actor, String module, String actionType,
                                 String result, String keyword) {
    public static final ZoneId BEIJING = ZoneId.of("Asia/Shanghai");
    private static final Set<String> MODULES = Set.of("AUTH", "ACCOUNT", "OPPORTUNITY", "FORMAL", "PRODUCTION",
            "REVENUE", "BENCHMARK", "DIGITAL_MAPPING", "GEWU", "WANGWU", "AGENT", "APPROVAL", "NOTIFICATION",
            "ADMIN", "BACKUP", "FEEDBACK", "OTHER");
    private static final Set<String> ACTIONS = Set.of("LOGIN", "LOGOUT", "CREATE", "UPDATE", "DELETE", "IMPORT",
            "EXPORT", "SUBMIT", "APPROVE", "REJECT", "WITHDRAW", "CONVERT", "MERGE", "ROLLBACK", "CONFIGURE",
            "UPLOAD", "DOWNLOAD", "OTHER");

    public static OperationLogFilter parse(Map<String, String> params, Clock clock) {
        try {
            var from = params.containsKey("from") ? LocalDate.parse(params.get("from")) : null;
            var to = params.containsKey("to") ? LocalDate.parse(params.get("to")) : null;
            var all = choice(params.get("allTime"), Set.of("true", "false"));
            if ("true".equals(all)) {
                if (from != null || to != null) throw invalid();
            } else if (from == null && to == null) {
                to = LocalDate.now(clock.withZone(BEIJING));
                from = to.minusDays(29);
            }
            if (from != null && to != null && from.isAfter(to)) throw invalid();
            return new OperationLogFilter(from == null ? null : from.atStartOfDay(BEIJING).toInstant(),
                    to == null ? null : to.plusDays(1).atStartOfDay(BEIJING).toInstant(),
                    text(params.get("actor"), 128), choice(params.get("module"), MODULES),
                    choice(params.get("actionType"), ACTIONS), choice(params.get("result"), Set.of("SUCCESS", "FAILURE")),
                    text(params.get("keyword"), 256));
        } catch (DateTimeException e) {
            throw invalid();
        }
    }

    public static int number(String value, int min, int max) {
        try {
            int n = Integer.parseInt(value);
            if (n < min || n > max) throw invalid();
            return n;
        } catch (NumberFormatException e) {
            throw invalid();
        }
    }

    private static String choice(String value, Set<String> options) {
        if (value != null && !options.contains(value)) throw invalid();
        return value;
    }

    private static String text(String value, int max) {
        if (value == null || value.isBlank()) return null;
        if (value.codePointCount(0, value.length()) > max) throw invalid();
        return value.strip();
    }

    public static BusinessException invalid() {
        return new BusinessException(CommonErrorCode.VALIDATION_FAILED);
    }
}
