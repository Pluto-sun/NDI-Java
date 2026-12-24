package com.pluto.ndi.identity.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.List;
import java.util.UUID;

/** 新提交审批单冻结的策略快照（序列化写入 approver_policy_json）。 */
public record ApproverPolicySnapshot(
        ApproverTargetType targetType,
        List<String> roleCodes,
        List<UUID> accountIds) {

    public ApproverPolicySnapshot {
        roleCodes = roleCodes == null ? List.of() : List.copyOf(roleCodes);
        accountIds = accountIds == null ? List.of() : List.copyOf(accountIds);
    }

    public static ApproverPolicySnapshot empty() {
        return new ApproverPolicySnapshot(null, List.of(), List.of());
    }

    @JsonIgnore
    public boolean isEmpty() {
        return roleCodes.isEmpty() && accountIds.isEmpty();
    }
}
