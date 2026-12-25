package com.pluto.ndi.projects.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.*;

public final class Allocation {
    private Allocation() {}
    public enum Kind { FORMAL, OPPORTUNITY }
    public record Scope(boolean national, Set<UUID> provinces, UUID cityProvince, UUID city) {}
    public record Filter(Kind entityType, String keyword, UUID provinceId, Boolean benchmark) {}
    public record Target(@NotNull Kind entityType, @NotNull UUID id, @NotNull Long version) {}
    public record Assign(@NotEmpty List<@NotNull @Valid Target> targets, @NotNull Boolean benchmark) {}
    public record Row(Kind entityType, UUID id, long version, String name, String refOrStage,
                      String province, String customerName, boolean benchmark, Instant updatedAt) {
        public Row(Kind entityType, UUID id, long version, String name, String refOrStage,
                   String province, String customerName, boolean benchmark) {
            this(entityType, id, version, name, refOrStage, province, customerName, benchmark, null);
        }
    }
    public record BenchmarkProvince(UUID id, String name) {}
    public record BenchmarkPage(List<Row> items, int page, int size, long totalElements, int totalPages,
                                List<BenchmarkProvince> provinces) {}
    public record Audit(UUID id, Instant time, String actor, String target, String change) {}
    public record Result(String status, int affected, int skipped) {}
    public record MappingWrite(@NotBlank @Size(max=200) String productName,
            @NotNull @Pattern(regexp="格物工业互联网平台|工业大数据平台") String targetPlatform,
            @NotNull Boolean enabled, @Size(max=500) String remark, Long version) {
        public MappingWrite { if (productName != null) productName = productName.strip(); }
    }
    public record Toggle(@NotNull Long version, @NotNull Boolean enabled) {}
    public record Mapping(UUID id, long version, String productName, String targetPlatform,
                          boolean enabled, String remark, String updatedBy, Instant updatedAt) {}
}
