package com.pluto.ndi.identity.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public final class RolePermissionChange {
    public static final long MAX_VERSION = 9_007_199_254_740_991L;

    private RolePermissionChange() {}

    public record Replace(@NotNull @Min(1) @Max(MAX_VERSION) Long version,
                          @NotNull List<String> permissions) {}

    public record Reset(@NotNull @Min(1) @Max(MAX_VERSION) Long version) {}
}
