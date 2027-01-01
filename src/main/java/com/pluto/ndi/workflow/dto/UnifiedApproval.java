package com.pluto.ndi.workflow.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.pluto.ndi.identity.dto.ApprovalOperationType;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.*;

public record UnifiedApproval(UUID id, ApprovalOperationType sourceType, String subTypeLabel, String title,
        String summary, String provinceName, String applicantName, String assigneeSummary, Status status,
        Instant submittedAt, Instant decidedAt, String decidedByName, String opinion, boolean canDecide, boolean canWithdraw,
        View viewBucket, @JsonInclude(JsonInclude.Include.NON_NULL) String detailRoute, List<Field> detailFields,
        @JsonInclude(JsonInclude.Include.NON_NULL) MergePreview mergePreview) {

    public enum Status { PENDING, APPROVED, REJECTED, WITHDRAWN, CONFLICT }
    public enum View { inbox, submitted, processed }
    public enum Outcome { APPROVED, REJECTED }
    public record WithdrawRequest(@NotNull ApprovalOperationType sourceType) {
        // Jackson otherwise accepts numeric enum ordinals, which can dispatch to another domain.
        @com.fasterxml.jackson.annotation.JsonCreator
        public static WithdrawRequest from(@com.fasterxml.jackson.annotation.JsonProperty("sourceType") String name) {
            return new WithdrawRequest(name == null ? null : ApprovalOperationType.valueOf(name));
        }
    }

    public static boolean canWithdraw(UUID actor, UUID applicant, Status status) {
        return status == Status.PENDING && actor.equals(applicant);
    }

    public record DecisionRequest(@NotNull ApprovalOperationType sourceType, @NotNull Outcome decision,
                                  @Size(max = 2000) String opinion) {}
    public record Field(String label, String value) {
        public Field { value = Objects.requireNonNullElse(value, "—"); }
    }
    public record Difference(String field, String targetVal, String sourceVal, String mergedVal) {}
    public record MergePreview(UUID approvalId, String targetName, String targetRef, String sourceName,
            String sourceRef, String province, String mergeReason, String aliasRouteDesc, String contractRuleDesc,
            String revenueBefore, String revenueAfter, String statusTransition, int migratedOpportunityCount,
            int linkedRevenueCount, List<Difference> fieldDiffs) {}

    public boolean matches(ApprovalOperationType source, Status filter, String keyword) {
        if (source != null && source != sourceType || filter != null && filter != status) return false;
        var query = keyword.strip().toLowerCase(Locale.ROOT);
        return query.isEmpty() || java.util.stream.Stream.of(title, applicantName, provinceName, summary)
                .filter(Objects::nonNull).anyMatch(value -> value.toLowerCase(Locale.ROOT).contains(query));
    }
}
