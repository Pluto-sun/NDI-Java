package com.pluto.ndi.identity.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;

public record ApprovalPolicySaveRequest(
        @NotNull @Min(1) @Max(RolePermissionChange.MAX_VERSION) Long version,
        @NotNull List<RuleInput> rules) {

    public record RuleInput(
            ApprovalOperationType operationType,
            String initiatorRoleCode,
            ApprovalMode mode,
            ApproverTargetType targetType,
            List<String> targetRoleCodes,
            List<UUID> targetAccountIds) {}
}
