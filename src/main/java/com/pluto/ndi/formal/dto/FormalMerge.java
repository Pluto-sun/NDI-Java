package com.pluto.ndi.formal.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.*;
import java.util.*;

public final class FormalMerge {
    private FormalMerge() {}

    public record Ref(String type, String number) {
        public static Ref of(Map<String,Object> project) {
            return new Ref((String)project.get("refType"),(String)project.get("refNo"));
        }
    }
    public record Submit(@NotNull UUID targetId, @NotNull UUID sourceId, @NotNull Boolean adoptSourceName,
                         @NotBlank @Size(max=500) String mergeReason) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Submitted(String status, String mergeNo, UUID approvalId) {}
    public record Payload(Submit request, long targetRevision, long sourceRevision, Preview preview,
                          List<ScopedOpportunity> links) {}
    public record Pair(@NotNull UUID targetId, @NotNull UUID sourceId, @NotNull Boolean adoptSourceName) {}
    public record AliasRoute(String refType, String refNo, UUID targetId) {}
    public record Opportunity(UUID opportunityId, String name, UUID projectId) {}
    public record ScopedOpportunity(Opportunity opportunity, UUID provinceId, UUID cityId) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Entry(UUID entryId, String feeMonth, String category, String contractNo, String businessNo,
                        UUID provinceId, String province, String recognizedAmountYuan) {}
    public record SnapshotEntry(@com.fasterxml.jackson.annotation.JsonUnwrapped Entry entry,
                                String refType, String refNo, String productName, String projectName,
                                java.time.Instant recognizedAt, java.time.Instant effectiveAt) {}
    public record Preview(Map<String,Object> target, Map<String,Object> source, List<String> blockingErrors,
                          List<String> warnings, boolean canAdoptSourceName, Map<String,Object> mergedPreview,
                          List<Opportunity> migratedOpportunities, List<Entry> recalculatedRevenues) {}
}
