package com.pluto.ndi.administration.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public final class RegisterDeletion {
    private RegisterDeletion() {}

    public enum Register {
        PROJECTS, REVENUE, PRODUCTION, GEWU, GEWU_DEVICE, WANGWU, AGENTS_LIVE, AGENTS_DEVELOPMENT, AGENT_REVIEWS
    }

    public record Selected(@NotNull UUID id, @NotNull @Min(0) Long version) {}

    public record Batch(@NotEmpty @Size(max = 100) List<@Valid @NotNull Selected> records) {}

    public record FilteredBatch(@NotEmpty List<@Valid @NotNull Selected> records) {}

    public record Result(int deleted, int skippedPending) {}
}
