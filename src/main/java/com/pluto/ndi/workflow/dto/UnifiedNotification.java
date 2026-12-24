package com.pluto.ndi.workflow.dto;

import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.UUID;

public record UnifiedNotification(UUID id, Source sourceType, String title, String summary,
                                  String targetRoute, Instant readAt, Instant createdAt) {
    public enum Source { APPROVAL, INACTIVITY, REVENUE, AGENT_REVIEW }
    public record ReadRequest(@NotNull Source sourceType) {}
}
