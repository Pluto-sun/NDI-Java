package com.pluto.ndi.formal.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.UUID;

public final class FormalDeletion {
    private FormalDeletion() {}

    public record Match(UUID id, String refNo, UUID provinceId, UUID cityId, long version,
                        String revenueStatus, boolean pending, boolean activeAlias) {}

    public record Result(int deleted) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Preview(int total, long completed, long pending, String token, Instant expiresAt) {}
}
