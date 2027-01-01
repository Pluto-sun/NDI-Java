package com.pluto.ndi.administration.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.pluto.ndi.administration.dto.OperationLogRow;
import com.pluto.ndi.administration.dto.OperationLogRow.Current;
import com.pluto.ndi.administration.dto.OperationLogRow.Detail;
import com.pluto.ndi.shared.audit.AuditReader;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.*;
import org.springframework.dao.EmptyResultDataAccessException;

/** 每次请求独立解析。仅认写入端已知的资源/事件组合，不把目标文本、业务编号或批次号当作主键。 */
final class OperationLogLookup {
    private static final Map<String, Set<String>> SINGLE = Map.ofEntries(
            Map.entry("PROJECT", Set.of("PROJECT_CREATED", "PROJECT_PROFILE_UPDATED", "PROJECT_PEOPLE_UPDATED",
                    "PROJECT_DELETED", "PROJECT_CONVERTED", "STAGE_ADVANCED", "PROGRESS_APPENDED", "BENCHMARK",
                    "MAJOR_CHANGE_APPLIED", "DOCUMENT_UPLOAD_STARTED", "DOCUMENT_UPLOADED", "DOCUMENT_DELETED",
                    "INACTIVITY_RESOLVED", "INACTIVITY_FORWARD", "INACTIVITY_MANUAL_TRIGGER",
                    "INACTIVITY_REMINDER_INTERFACE", "INACTIVITY_REMINDER_GROUP", "INACTIVITY_REMINDER_PROVINCE")),
            Map.entry("FORMAL_PROJECT", Set.of("CREATE", "EDIT", "DELETE", "BENCHMARK", "CONVERSION_MERGE",
                    "RESOLVE_ATTRIBUTION", "RECALCULATE_NEGATIVE_NET", "REVENUE_SYNC_SOFT_DELETE",
                    "REVENUE_SYNC_CREATE", "REVENUE_SYNC_UPDATE")),
            Map.entry("REVENUE_ENTRY", Set.of("REVENUE_CREATED", "REVENUE_ENTRY_DELETED", "REVENUE_RECOGNIZED",
                    "REVENUE_SOURCE_UPDATED", "FIX_BUSINESS_NO", "FIX_MISSING_PROVINCE")),
            Map.entry("PRODUCTION_PLAN", Set.of("PRODUCTION_PLAN_CREATED", "PRODUCTION_PLAN_UPDATED", "PRODUCTION_PLAN_DELETED")),
            Map.entry("GEWU_DEVICE", Set.of("CREATED", "UPDATED", "DELETED", "ATTACHMENT_UPLOAD_STARTED",
                    "ATTACHMENT_UPLOADED", "ATTACHMENT_REMOVED")),
            Map.entry("WANGWU", Set.of("CREATED", "UPDATED", "INTELLIGENCE_CAPABILITY_DELETED")),
            Map.entry("AGENTS_LIVE", Set.of("CREATED", "UPDATED", "INTELLIGENCE_CAPABILITY_DELETED")),
            Map.entry("AGENTS_DEVELOPMENT", Set.of("CREATED", "UPDATED", "INTELLIGENCE_CAPABILITY_DELETED",
                    "INTELLIGENCE_CAPABILITY_PROMOTED_LIVE")),
            Map.entry("AGENT_REVIEW", Set.of("DRAFT_CREATED", "DRAFT_DELETED", "APPLICATION_UPDATED", "HISTORICAL_IMPORTED",
                    "REVIEWED", "SUBMITTED", "WITHDRAWN", "APPROVED", "REJECTED", "RETURNED",
                    "MATERIAL_UPLOAD_STARTED", "MATERIAL_UPLOADED", "MATERIAL_REMOVED")),
            Map.entry("SYSTEM_FEEDBACK", Set.of("FEEDBACK_CREATED", "FEEDBACK_HANDLED", "FEEDBACK_DELETED",
                    "DRAFT_CREATED", "IMAGE_UPLOAD_STARTED", "IMAGE_UPLOADED", "IMAGE_DELETED")));

    private static final Map<String, String> IMPORTS = Map.of(
            "PROJECT_IMPORT", "PROJECT", "PRODUCTION_IMPORT", "PRODUCTION_PLAN", "REVENUE_IMPORT", "REVENUE_ENTRY",
            "GEWU_DEVICE_IMPORT", "GEWU_DEVICE", "AGENT_REVIEW_IMPORT", "AGENT_REVIEW", "WANGWU_IMPORT", "WANGWU",
            "AGENTS_LIVE_IMPORT", "AGENTS_LIVE", "AGENTS_DEVELOPMENT_IMPORT", "AGENTS_DEVELOPMENT");
    private static final Map<String, String> DELETIONS = Map.of(
            "PROJECTS", "PROJECT", "PRODUCTION", "PRODUCTION_PLAN", "REVENUE", "REVENUE_ENTRY",
            "GEWU_DEVICE", "GEWU_DEVICE", "AGENT_REVIEWS", "AGENT_REVIEW", "WANGWU", "WANGWU",
            "AGENTS_LIVE", "AGENTS_LIVE", "AGENTS_DEVELOPMENT", "AGENTS_DEVELOPMENT");

    private final UUID actor;
    private final Map<String, AuditReader> readers;
    private final List<Current> current = new ArrayList<>();
    private boolean failed;

    OperationLogLookup(UUID actor, Map<String, AuditReader> readers) {
        this.actor = actor;
        this.readers = readers;
    }

    Detail resolve(Detail log) {
        var row = log.row();
        ObjectNode history = log.detail().deepCopy();
        if (history.has("records")) {
            String type = batchType(row);
            // 正式项目 commandDetails.records 只存可复用的 refNo，不能转成 UUID。
            filter(history, "records", type, IMPORTS.containsKey(row.resourceType())
                    && !"PROJECT_IMPORT".equals(row.resourceType()));
        } else if (SINGLE.getOrDefault(row.resourceType(), Set.of()).contains(row.eventType())) {
            UUID id = row.resourceId();
            if (id == null && "PROJECT".equals(row.resourceType()) && "PROJECT_CREATED".equals(row.eventType())
                    && row.targetLabel() != null && row.targetLabel().matches("NDI-[0-9]{8}-[A-F0-9]{8}")
                    && row.targetLabel().equals(history.path("projectNo").textValue())) {
                var reader = readers.get(row.resourceType());
                if (reader != null) {
                    try {
                        id = reader.resolveNumber().apply(row.targetLabel(), row.occurredAt());
                    } catch (RuntimeException unexpected) {
                        failed = true;
                    }
                }
            }
            read(row.resourceType(), id);
        }
        if ("FORMAL_PROJECT_MERGE".equals(row.resourceType())
                || ("FORMAL_APPROVAL".equals(row.resourceType()) && "MERGE".equals(history.path("kind").asText()))) {
            if (!read("FORMAL_PROJECT", uuid(history.path("targetId")))) history.remove("targetId");
            filter(history, "sourceIds", "FORMAL_PROJECT", false);
            filter(history, "entryIds", "REVENUE_ENTRY", false);
        }
        return new Detail(row, log.requestId(), log.actorId(), history, List.copyOf(current), failed);
    }

    private static String batchType(OperationLogRow row) {
        String type = row.resourceType();
        if (row.eventType().equals(type + "_COMPLETED")) return IMPORTS.get(type);
        return switch (row.eventType()) {
            case "BATCH_DELETED" -> DELETIONS.get(type);
            case "MONTHLY_IMPORT_COMPLETED" -> "MONTHLY_USAGE".equals(type) ? "AGENTS_LIVE" : null;
            case "FORMAL_FILTERED_DELETED" -> "FORMAL_PROJECT".equals(type) ? type : null;
            case "REVENUE_FILTERED_DELETED" -> "REVENUE_ENTRY".equals(type) ? type : null;
            default -> null;
        };
    }

    private void filter(ObjectNode history, String field, String type, boolean tabular) {
        JsonNode rows = history.remove(field);
        if (type == null || rows == null || !rows.isArray()) return;
        var visible = history.arrayNode();
        for (var row : rows) {
            var id = uuid(tabular ? row.path("id") : row);
            if (read(type, id)) visible.add(row);
        }
        if (!visible.isEmpty()) history.set(field, visible);
    }

    private static UUID uuid(JsonNode node) {
        if (!node.isTextual()) return null;
        try {
            UUID id = UUID.fromString(node.textValue());
            return id.toString().equalsIgnoreCase(node.textValue()) ? id : null;
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    private boolean read(String type, UUID id) {
        var reader = readers.get(type);
        if (reader == null || id == null) return false;
        try {
            var data = reader.read().apply(actor, id);
            if (data == null) return false;
            current.add(new Current(type, id, data));
            return true;
        } catch (BusinessException unavailable) {
            failed |= unavailable.errorCode().status().is5xxServerError();
        } catch (EmptyResultDataAccessException unavailable) {
            // 业务详情与日志独立，缺失和无权对外表现一致。
        } catch (RuntimeException unexpected) {
            failed = true;
        }
        return false;
    }
}
