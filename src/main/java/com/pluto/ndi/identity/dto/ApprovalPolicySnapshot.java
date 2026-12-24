package com.pluto.ndi.identity.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ApprovalPolicySnapshot(
        long version,
        Instant updatedAt,
        String updatedBy,
        List<RoleOption> roles,
        List<AccountOption> accounts,
        List<Rule> rules) {

    public record RoleOption(
            String code,
            String label,
            String scope,
            boolean lockedAdmin) {}

    public record AccountOption(
            UUID id,
            String loginName,
            String displayName,
            String orgName,
            List<String> roleLabels,
            boolean enabled) {}

    public record Rule(
            ApprovalOperationType operationType,
            String initiatorRoleCode,
            ApprovalMode mode,
            ApproverTargetType targetType,
            List<String> targetRoleCodes,
            List<UUID> targetAccountIds) {}
}
