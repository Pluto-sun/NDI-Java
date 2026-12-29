package com.pluto.ndi.identity.dto;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.pluto.ndi.shared.imports.ImportModels.Configuration;
import jakarta.validation.constraints.*;
import java.util.*;

public final class AccountImportRequest {
    private AccountImportRequest() {}

    public record Save(@NotNull UUID expectedTaskId, @NotNull @Min(0) Long expectedVersion,
            int step, @NotNull Configuration configuration, List<Integer> selectedRowNumbers) {}

    public record Revise(@NotNull @Min(0) Long expectedRevision, @NotNull Map<String,String> changes) {}

    public record Confirm(List<Integer> selectedRowNumbers,
            @JsonProperty(access = JsonProperty.Access.WRITE_ONLY) String initialPassword) {
        @Override public String toString() { return "Confirm[redacted]"; }

        @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
        public static Confirm from(JsonNode body) {
            var rows = body.path("selectedRowNumbers");
            var password = body.path("initialPassword");
            if (!body.isObject() || body.size() != 2 || !password.isTextual() || !rows.isArray())
                throw new IllegalArgumentException("确认参数无效");
            var selection = new ArrayList<Integer>();
            for (var row : rows) {
                if (!row.isIntegralNumber() || !row.canConvertToInt())
                    throw new IllegalArgumentException("行号须为整数");
                selection.add(row.intValue());
            }
            return new Confirm(List.copyOf(selection), password.textValue());
        }
    }
}
