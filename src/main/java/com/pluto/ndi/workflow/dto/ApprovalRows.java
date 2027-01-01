package com.pluto.ndi.workflow.dto;

import java.time.Instant;
import java.util.UUID;

public final class ApprovalRows {
    private ApprovalRows() {}

    public record Project(UUID id, UUID applicantId, UUID provinceId, UUID cityId, String province, String type, String level,
            String status, String title, String applicant, String approver, String policy, String reason,
            String stage, String target, String proposedName, String amount, Instant submitted, Instant decided,
            String decider, String opinion) {}

    public record Agent(UUID id, UUID applicantId, String title, String province, String applicant, String policy,
                        String status, String contract, String amount, Instant submitted, Instant decided,
                        String decider, String opinion) {}

    public record Metadata(UUID applicantId, String policy, String province, String ref, String decider, Instant decided, String opinion) {}
}
