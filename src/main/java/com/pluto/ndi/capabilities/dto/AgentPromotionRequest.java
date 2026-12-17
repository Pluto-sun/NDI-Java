package com.pluto.ndi.capabilities.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import java.util.UUID;

public record AgentPromotionRequest(@NotNull @Min(0) Long version, @Valid @NotNull Target entry) {
    @JsonAnySetter
    public void rejectUnknown(String field, Object value) {
        throw new IllegalArgumentException("存在未声明的转化字段");
    }
    public record Target(@NotNull UUID provinceId, @NotNull Map<String, String> fields) {
        @JsonAnySetter
        public void rejectUnknown(String field, Object value) {
            throw new IllegalArgumentException("存在未声明的目标字段");
        }
    }
}
