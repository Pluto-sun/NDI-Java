package com.pluto.ndi.administration.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.pluto.ndi.shared.audit.AuditLabels;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.UUID;
import java.util.List;

public record OperationLogRow(UUID id, Instant occurredAt, String actorName, String actorLogin, String actorRoles,
                              String module, String actionType, String targetLabel, String result, String summary,
                              String clientIp, String resourceType, UUID resourceId, String eventType) {
    @JsonProperty public String resourceLabel() { return AuditLabels.resource(resourceType); }
    @JsonProperty public String displaySummary() { return AuditLabels.summary(eventType, summary); }

    public record Current(String resourceType, UUID resourceId, Object data) {}

    public record Detail(@JsonUnwrapped OperationLogRow row, String requestId, UUID actorId, JsonNode detail,
                         List<Current> currentRecords, boolean lookupFailed) {
        public Detail(OperationLogRow row, String requestId, UUID actorId, JsonNode detail) {
            this(row, requestId, actorId, detail, List.of(), false);
        }
    }
}
