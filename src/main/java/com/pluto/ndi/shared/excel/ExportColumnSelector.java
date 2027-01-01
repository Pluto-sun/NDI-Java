package com.pluto.ndi.shared.excel;

import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import com.pluto.ndi.shared.web.ErrorCode;
import org.springframework.http.HttpStatus;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.util.MultiValueMap;

/** 统一导出列白名单校验、全局隐藏列联动与按请求顺序裁剪工具。 */
public final class ExportColumnSelector {
    private ExportColumnSelector() {}

    public static final class Spec {
        private final List<String> defaultColumns;
        private final Set<String> allowedColumns;
        private final Map<String, List<String>> aliases;
        private final Set<String> retired;

        private Spec(List<String> defaultColumns, Set<String> allowedColumns,
                Map<String, List<String>> aliases, Set<String> retired) {
            this.retired = Set.copyOf(retired);
            this.defaultColumns = List.copyOf(defaultColumns);
            this.allowedColumns = Set.copyOf(allowedColumns);
            var copiedAliases = new LinkedHashMap<String, List<String>>();
            aliases.forEach((key, value) -> copiedAliases.put(key, List.copyOf(value)));
            this.aliases = Map.copyOf(copiedAliases);
        }

        public Spec withDefaults(List<String> columns) {
            if (!allowedColumns.containsAll(columns)) throw invalid("默认导出字段无效");
            return new Spec(columns, allowedColumns, aliases, retired);
        }

        public List<String> defaultColumns() {
            return defaultColumns;
        }

        public Set<String> allowedColumns() {
            return allowedColumns;
        }

        public Map<String, List<String>> aliases() {
            return aliases;
        }

        public static Spec of(List<String> defaultColumns) {
            return builder(defaultColumns).build();
        }

        public static Builder builder(List<String> defaultColumns) {
            return new Builder(defaultColumns);
        }

        public static final class Builder {
            private final List<String> defaultColumns;
            private final Set<String> allowedColumns;
            private final Map<String, List<String>> aliases = new LinkedHashMap<>();

            private Set<String> retired = Set.of();

            public Builder ignoreRetired(Set<String> fields) {
                retired = Set.copyOf(fields);
                return this;
            }

            private Builder(List<String> defaultColumns) {
                this.defaultColumns = List.copyOf(defaultColumns);
                this.allowedColumns = new LinkedHashSet<>(this.defaultColumns);
            }

            public Builder allowExtra(String... columns) {
                for (var column : columns) {
                    allowedColumns.add(column);
                }
                return this;
            }

            public Builder alias(String key, String... columns) {
                var mapped = List.of(columns);
                allowedColumns.addAll(mapped);
                aliases.put(key, mapped);
                return this;
            }

            public Spec build() {
                return new Spec(defaultColumns, allowedColumns, aliases, retired);
            }
        }
    }

    /**
     * 从查询参数解析可选的导出字段列表（兼容 fields 与 selectedFields，支持逗号分隔或重复参数）。
     * 未携带参数时返回 null（向后兼容默认列导出）；显式携带空值时抛出 400。
     */
    public static List<String> parseQueryFields(MultiValueMap<String, String> query) {
        if (query == null) {
            return null;
        }
        List<String> rawValues;
        if (query.containsKey("fields")) {
            rawValues = query.get("fields");
        } else if (query.containsKey("selectedFields")) {
            rawValues = query.get("selectedFields");
        } else {
            return null;
        }
        return normalizeRawValues(rawValues);
    }

    private static List<String> normalizeRawValues(List<String> rawValues) {
        if (rawValues == null || rawValues.isEmpty()) {
            throw invalid("导出字段不能为空");
        }
        var parsed = new ArrayList<String>();
        for (var entry : rawValues) {
            if (entry == null || entry.isBlank()) {
                throw invalid("导出字段不能为空");
            }
            var parts = entry.split(",", -1);
            for (var part : parts) {
                var trimmed = part.strip();
                if (trimmed.isEmpty()) {
                    throw invalid("导出字段包含空值");
                }
                parsed.add(trimmed);
            }
        }
        if (parsed.isEmpty()) {
            throw invalid("导出字段不能为空");
        }
        return List.copyOf(parsed);
    }

    /**
     * 按白名单与全局隐藏列解析最终导出列顺序。
     *
     * @param spec 台账导出列定义
     * @param requested 请求字段列表；为 null 时返回默认列（自动剔除全局隐藏列）
     * @param hiddenFields 管理员全局隐藏字段集合（可为 null）
     */
    public static List<String> select(Spec spec, List<String> requested, Collection<String> hiddenFields) {
        var hiddenTokens = hiddenFields == null ? Set.<String>of() : Set.copyOf(hiddenFields);
        var hiddenColumns = resolveHiddenColumns(spec, hiddenTokens);

        // 旧选列全部停用时按未指定列处理，仍受全局隐藏规则约束。
        if (!spec.retired.isEmpty() && requested != null && !requested.isEmpty()) {
            requested = requested.stream().filter(token -> token == null || !spec.retired.contains(token.strip())).toList();
            if (requested.isEmpty()) requested = null;
        }
        if (requested == null) {
            var defaults = spec.defaultColumns().stream()
                    .filter(column -> !hiddenColumns.contains(column))
                    .toList();
            if (defaults.isEmpty()) throw invalid("无可导出字段");
            return defaults;
        }

        if (requested.isEmpty()) {
            throw invalid("导出字段不能为空");
        }

        var seenTokens = new HashSet<String>();
        var selected = new LinkedHashSet<String>();
        for (var raw : requested) {
            if (raw == null || raw.isBlank()) {
                throw invalid("导出字段包含空值");
            }
            var token = raw.strip();
            if (!seenTokens.add(token)) {
                throw invalid("导出字段存在重复: " + token);
            }
            if (hiddenTokens.contains(token)) {
                throw invalid("导出字段已被管理员隐藏: " + token);
            }
            List<String> resolved;
            if (spec.aliases().containsKey(token)) {
                resolved = spec.aliases().get(token);
            } else if (spec.allowedColumns().contains(token)) {
                resolved = List.of(token);
            } else {
                throw invalid("存在非法导出字段: " + token);
            }
            for (var column : resolved) {
                if (hiddenColumns.contains(column)) {
                    throw invalid("导出字段已被管理员隐藏: " + token);
                }
                selected.add(column);
            }
        }
        if (selected.isEmpty()) {
            throw invalid("导出字段不能为空");
        }
        return List.copyOf(selected);
    }

    public static Set<String> resolveHiddenColumns(Spec spec, Collection<String> hiddenFields) {
        if (hiddenFields == null || hiddenFields.isEmpty()) {
            return Set.of();
        }
        var hiddenColumns = new HashSet<String>();
        for (var hidden : hiddenFields) {
            if (hidden == null || hidden.isBlank()) {
                continue;
            }
            var mapped = spec.aliases().get(hidden);
            if (mapped != null) {
                hiddenColumns.addAll(mapped);
            }
            if (spec.allowedColumns().contains(hidden)) {
                hiddenColumns.add(hidden);
            }
        }
        return Set.copyOf(hiddenColumns);
    }

    private record InvalidExportFieldsError(String message) implements ErrorCode {
        @Override
        public HttpStatus status() {
            return HttpStatus.BAD_REQUEST;
        }

        @Override
        public String code() {
            return CommonErrorCode.INVALID_ARGUMENT.code();
        }

        @Override
        public String title() {
            return "导出字段无效";
        }
    }

    private static BusinessException invalid(String detail) {
        return new BusinessException(new InvalidExportFieldsError(detail));
    }
}
