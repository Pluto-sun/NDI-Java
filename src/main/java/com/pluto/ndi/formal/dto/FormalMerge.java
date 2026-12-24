package com.pluto.ndi.formal.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotNull;
import java.util.*;

public final class FormalMerge {
    private FormalMerge() {}

    public record Pair(@NotNull UUID targetId, @NotNull UUID sourceId, @NotNull Boolean adoptSourceName) {}
    public record AliasRoute(String refType, String refNo, UUID targetId) {}
    public record Opportunity(UUID opportunityId, String name, UUID projectId) {}
    public record ScopedOpportunity(Opportunity opportunity, UUID provinceId, UUID cityId) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Entry(UUID entryId, String feeMonth, String category, String contractNo, String businessNo,
                        UUID provinceId, String province, String recognizedAmountYuan) {}
    public record Preview(Map<String,Object> target, Map<String,Object> source, List<String> blockingErrors,
                          List<String> warnings, boolean canAdoptSourceName, Map<String,Object> mergedPreview,
                          List<Opportunity> migratedOpportunities, List<Entry> recalculatedRevenues) {}
}
