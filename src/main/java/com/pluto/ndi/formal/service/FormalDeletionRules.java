package com.pluto.ndi.formal.service;

import static com.pluto.ndi.formal.dto.FormalError.*;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.FormalData.Filter;
import com.pluto.ndi.formal.dto.FormalData.NumberStatus;
import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.util.MultiValueMap;

final class FormalDeletionRules {
    private static final Set<String> STATUSES = Set.of("未计收", "部分计收", "计收完成", "已计收（无签约额）", "计收异常");

    private FormalDeletionRules() {}

    static String confirmation(ObjectMapper json, byte[] body) {
        if (body == null) throw INVALID_CONFIRMATION.error();
        try {
            var input = json.reader().with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                    .with(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
                    .readTree(body);
            if (input != null && "确认删除".equals(input.path("confirmation").textValue())) {
                var token = input.path("token").textValue();
                if (token != null && !token.isBlank()) return token;
            }
        } catch (IOException ignored) {
            // Reject malformed input after live authorization without logging credentials.
        }
        throw INVALID_CONFIRMATION.error();
    }

    static Filter filter(MultiValueMap<String, String> query) {
        var products = query.getOrDefault("products", List.of()).stream().filter(s -> !s.isBlank()).toList();
        var raw = new Filter(value(query, "keyword", Function.identity()),
                value(query, "revenueStatus", Function.identity()),
                value(query, "signYear", Integer::valueOf), value(query, "revenueYear", Integer::valueOf),
                value(query, "provinceId", FormalDeletionRules::province),
                value(query, "industryCode", Function.identity()),
                value(query, "benchmark", FormalDeletionRules::bool),
                value(query, "attributionConflict", FormalDeletionRules::bool),
                value(query, "numberStatus", NumberStatus::valueOf), products);
        if (raw.revenueStatus() != null && !STATUSES.contains(raw.revenueStatus())) throw INVALID_FILTER.error();
        var selected = raw.resolvedProducts().stream().map(Enum::name).sorted().toList();
        if (raw.keyword() == null && raw.revenueStatus() == null && raw.signYear() == null
                && raw.revenueYear() == null && raw.provinceId() == null && raw.industryCode() == null
                && raw.benchmark() == null && raw.attributionConflict() == null && raw.numberStatus() == null
                && selected.isEmpty()) throw EMPTY_FILTER.error();
        return new Filter(raw.keyword(), raw.revenueStatus(), raw.signYear(), raw.revenueYear(),
                raw.provinceId(), raw.industryCode(), raw.benchmark(), raw.attributionConflict(),
                raw.numberStatus(), selected);
    }

    private static <T> T value(MultiValueMap<String, String> query, String key, Function<String, T> parse) {
        var values = query.get(key);
        if (values == null) return null;
        if (values.size() != 1) throw INVALID_FILTER.error();
        var text = values.getFirst();
        try {
            return text == null || text.isBlank() ? null : parse.apply(text);
        } catch (IllegalArgumentException ex) {
            throw INVALID_FILTER.error();
        }
    }

    private static UUID province(String value) {
        var id = UUID.fromString(value);
        if (!id.toString().equalsIgnoreCase(value)) throw INVALID_FILTER.error();
        return id;
    }

    private static boolean bool(String value) {
        return switch (value) {
            case "true" -> true;
            case "false" -> false;
            default -> throw INVALID_FILTER.error();
        };
    }
}
