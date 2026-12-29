package com.pluto.ndi.formal.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.*;
import java.util.*;
import java.time.Instant;
import com.fasterxml.jackson.databind.JsonNode;

public final class FormalMerge {
    private FormalMerge() {}

    public record HistoryFilter(String keyword, UUID province, @Pattern(regexp="MERGED|ROLLED_BACK") String status,
                                Boolean rollbackable, Instant appliedFrom, Instant appliedTo) {}
    public record Rollback(@NotBlank String reason, @Null UUID sourceId, @Null List<UUID> sourceIds) {
        public Rollback(String reason) { this(reason,null,null); }
    }
    public record Restored(String status,Map<String,Object> target,List<Map<String,Object>> sources,int returnedEntryCount) {}
    public record Image(Map<String,Object> target,List<Map<String,Object>> sources,List<Opportunity> opportunities,
                        List<Entry> revenues) {}
    public record Snapshot(Image before,Image after) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record History(UUID id,String mergeNo,Map<String,Object> target,List<Map<String,Object>> sources,int sourceCount,String mergeReason,
                          String operator,String reviewer,Instant appliedAt,String status,Instant rolledBackAt,
                          String rolledBackBy,String rollbackReason,boolean aliasActive,int aliasRoutedEntryCount,int newAliasEntryCount,
                          boolean rollbackable,String rollbackBlockCode,String rollbackBlockReason,Snapshot snapshot) {}
    public record Location(UUID province,UUID city,FormalRegion source) {}
    public record Edge(UUID id,String mergeNo,UUID target,List<UUID> sources,String reason,String operator,String reviewer,
                       Instant applied,String status,Instant rolled,String by,String rollbackReason,
                       long original,long current,boolean later,List<Location> locations) {
        public boolean active() { return "MERGED".equals(status); }
    }
    public record Frozen(JsonNode before,JsonNode after) {}

    public record Ref(String type, String number) {
        public Ref {
            if ("BIZ".equals(type)) type="CONTRACT";
            number=com.pluto.ndi.formal.dto.RevenueReference.strip(number);
        }
        public static Ref of(Map<String,Object> project) {
            return new Ref((String)project.get("refType"),(String)project.get("refNo"));
        }
    }
    public record Submit(@NotNull UUID targetId, UUID sourceId, List<@NotNull UUID> sourceIds, @NotNull Boolean adoptSourceName,
                         @NotBlank @Size(max=500) String mergeReason) {
        public Submit(UUID targetId,UUID sourceId,Boolean adoptSourceName,String mergeReason) {
            this(targetId,sourceId,null,adoptSourceName,mergeReason);
        }
    }
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Submitted(String status, String mergeNo, UUID approvalId) {}
    public record Payload(Submit request, long targetRevision, long sourceRevision, Preview preview,
                          List<ScopedOpportunity> links, Map<UUID,Long> revisions,
                          List<Ownership> ownership, List<Alias> aliases) {}
    public record Ownership(UUID originId,UUID projectId,UUID opportunityId) {}
    public record Alias(String refNo,UUID targetId,UUID sourceId,UUID mergeId) {}
    public record Pair(@NotNull UUID targetId, UUID sourceId, List<@NotNull UUID> sourceIds, @NotNull Boolean adoptSourceName) {}
    public record AliasRoute(String refType, String refNo, UUID targetId) {}
    public record Opportunity(UUID opportunityId, String name, UUID projectId) {}
    public record ScopedOpportunity(Opportunity opportunity, UUID provinceId, UUID cityId) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Entry(UUID entryId, String feeMonth, String category, String contractNo, String businessNo,
                        UUID provinceId, String province, String recognizedAmountYuan) {}
    public record SnapshotEntry(@com.fasterxml.jackson.annotation.JsonUnwrapped Entry entry,
                                String refType, String refNo, String productName, String projectName,
                                java.time.Instant recognizedAt, java.time.Instant effectiveAt) {}
    public record Preview(Map<String,Object> target,
                          @com.fasterxml.jackson.annotation.JsonAlias("source")
                          @com.fasterxml.jackson.annotation.JsonFormat(with=com.fasterxml.jackson.annotation.JsonFormat.Feature.ACCEPT_SINGLE_VALUE_AS_ARRAY)
                          List<Map<String,Object>> sources, List<String> blockingErrors,
                          List<String> warnings, boolean canAdoptSourceName, Map<String,Object> mergedPreview,
                          List<Opportunity> migratedOpportunities, List<Entry> recalculatedRevenues) {}
}
