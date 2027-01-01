package com.pluto.ndi.administration.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.UUID;

public record OperationLogRow(UUID id, Instant occurredAt, String actorName, String actorLogin, String actorRoles,
                              String module, String actionType, String targetLabel, String result, String summary,
                              String clientIp) {
    public record Detail(@JsonUnwrapped OperationLogRow row, String requestId, String eventType, String resourceType,
                         UUID resourceId, UUID actorId, JsonNode detail) {}
}
