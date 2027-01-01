package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.RevenueReference;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.FormalProjectSyncRow;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueSyncSourceRow;
import com.pluto.ndi.formal.mapper.FormalRevenueSyncMapper;
import com.pluto.ndi.formal.service.FormalRevenueSyncCalculator.ContractAmounts;
import com.pluto.ndi.formal.service.FormalRevenueSyncCalculator.ExistingProjectState;
import com.pluto.ndi.formal.service.FormalRevenueSyncCalculator.RevenueItem;
import com.pluto.ndi.formal.service.FormalRevenueSyncCalculator.SyncResult;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.formal.dto.FormalMerge.Ref;
import com.pluto.ndi.formal.mapper.FormalReferenceMapper;
import org.springframework.transaction.annotation.Isolation;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.modulith.NamedInterface;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 正式项目计收同步公开服务（跨模块边界通过 @NamedInterface 暴露给 revenue 模块调用）。
 * 在当前事务内按 (sync_ref_type, sync_ref_no) 全量重算正式项目计收汇总、自动建项或自动软删，
 * 系统内联动不受操作人 projects:create/edit 权限限制，所有写操作均记录 system_audit_event。
 */
@Service
@NamedInterface("revenue-sync")
public class FormalRevenueSyncService {

    public static final UUID SYSTEM_ACTOR_ID = UUID.fromString("00000000-0000-0000-0000-000000000000");
    public static final int MAX_REF_NO_LENGTH = 100;
    private static final int MAX_UNIFIED_NAME_LENGTH = 200;
    private static final int MAX_SOURCE_ORG_LENGTH = 200;
    private static final int MAX_SOURCE_PROVINCE_LENGTH = 100;
    private static final String PLACEHOLDER = "--";

    private final FormalRevenueSyncMapper mapper;
    private final FormalReferenceMapper refs;
    private final AuditWriter audit;
    private final ObjectMapper json;

    public FormalRevenueSyncService(FormalRevenueSyncMapper mapper, AuditWriter audit, ObjectMapper json, FormalReferenceMapper refs) {
        this.refs = refs;
        this.mapper = mapper;
        this.audit = audit;
        this.json = json;
    }

    @NamedInterface("revenue-sync")
    public record SyncRefKey(String refType, String refNo) {}

    public enum SyncOutcome {
        CREATED,
        UPDATED,
        UNCHANGED,
        SOFT_DELETED,
        NOOP,
        SKIPPED_INVALID_REF,
        SKIPPED_REF_NO_TOO_LONG,
        SKIPPED_MISSING_PROVINCE
    }

    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void lockReferences(Collection<SyncRefKey> keys) {
        refs.lock(keys.stream().map(SyncRefKey::refNo).map(RevenueReference::clean)
                .filter(n -> !n.isEmpty() && !RevenueReference.tooLong(n))
                .map(n -> new Ref("CONTRACT",n)).toList());
    }

    public record SyncExecution(SyncOutcome outcome, UUID projectId) {}

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public SyncExecution syncByRef(UUID actorId, String refType, String refNo) {
        return syncByRefInternal(actorId, refType, refNo, mapper.findEnabledDigitalMappings());
    }

    /** 联动由外层命令负责审计，独立修复调用 syncByRef 仍保留原事件。 */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public SyncExecution syncLinked(UUID actorId, String refType, String refNo) {
        return AuditWriter.aggregate(() -> syncByRef(actorId, refType, refNo));
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public void syncByRefs(UUID actorId, Collection<SyncRefKey> targets) {
        if (targets == null || targets.isEmpty()) {
            return;
        }
        Map<String, String> mappings = mapper.findEnabledDigitalMappings();
        Set<SyncRefKey> distinct = new LinkedHashSet<>();
        for (SyncRefKey target : targets) {
            if (target == null) {
                continue;
            }
            String normalizedType = normalizeRefType(target.refType());
            String normalizedNo = normalizeRefNo(target.refNo());
            if (normalizedType != null && normalizedNo != null) {
                distinct.add(new SyncRefKey(normalizedType, normalizedNo));
            }
        }
        refs.lock(distinct.stream().filter(k -> !RevenueReference.tooLong(k.refNo()))
                .map(k -> new Ref(k.refType(),k.refNo())).toList());
        AuditWriter.aggregate(() -> {
            for (SyncRefKey target : distinct)
                syncByRefInternal(actorId, target.refType(), target.refNo(), mappings);
        });
    }

    SyncExecution syncByRefWithMappings(UUID actorId, String refType, String refNo, Map<String, String> mappings) {
        return AuditWriter.aggregate(() -> syncByRefInternal(actorId, refType, refNo, mappings));
    }

    private SyncExecution syncByRefInternal(
            UUID actorId, String rawRefType, String rawRefNo, Map<String, String> enabledDigitalMappings) {
        String refType = normalizeRefType(rawRefType);
        String refNo = normalizeRefNo(rawRefNo);
        if (refType == null || refNo == null) {
            return new SyncExecution(SyncOutcome.SKIPPED_INVALID_REF, null);
        }
        if (RevenueReference.tooLong(refNo)) {
            return new SyncExecution(SyncOutcome.SKIPPED_REF_NO_TOO_LONG, null);
        }

        var routed = refs.route(new Ref(refType,refNo));
        mapper.restoreDormantRoot(routed.number(),refNo);
        refType = routed.type();
        refNo = routed.number();
        Optional<FormalProjectSyncRow> existingOpt = mapper.findFormalProjectForUpdate(refType, refNo);
        List<RevenueSyncSourceRow> sourceRows = existingOpt.isPresent()
                ? mapper.findMergeRevenue(existingOpt.get().id(), existingOpt.get().id())
                : mapper.findEffectiveRevenueByRef(refType, refNo);
        List<RevenueItem> items = sourceRows.stream().map(FormalRevenueSyncService::toRevenueItem).toList();
        ExistingProjectState existingState = existingOpt.map(this::toExistingState).orElse(ExistingProjectState.absent());

        SyncResult result = FormalRevenueSyncCalculator.calculate(
                refNo, existingState, items, enabledDigitalMappings);

        UUID effectiveActor = actorId != null ? actorId : SYSTEM_ACTOR_ID;

        if (existingOpt.isEmpty()) {
            if (result.effectiveEntryCount() == 0) {
                return new SyncExecution(SyncOutcome.NOOP, null);
            }
            if (result.provinceId() == null) {
                return new SyncExecution(SyncOutcome.SKIPPED_MISSING_PROVINCE, null);
            }
            if (refs.occupied(routed)) throw com.pluto.ndi.formal.dto.FormalError.CONFLICT.error();
            return createOrRetryUpdate(actorId, effectiveActor, refType, refNo, sourceRows, result, enabledDigitalMappings);
        }

        FormalProjectSyncRow existing = existingOpt.get();
        if (result.shouldAutoSoftDelete() && !mapper.pendingMerge(existing.id())) {
            int deleted = mapper.autoSoftDelete(existing.id(), effectiveActor);
            if (deleted == 1) {
                audit.record(actorId, "FORMAL_PROJECT", existing.id(), "REVENUE_SYNC_SOFT_DELETE", Map.of(
                        "refType", refType,
                        "refNo", refNo,
                        "reason", "AUTO_CREATED_ZERO_EFFECTIVE_REVENUE"));
                return new SyncExecution(SyncOutcome.SOFT_DELETED, existing.id());
            }
            return new SyncExecution(SyncOutcome.UNCHANGED, existing.id());
        }

        return applyUpdateIfChanged(actorId, effectiveActor, existing, result, sourceRows);
    }

    private SyncExecution createOrRetryUpdate(
            UUID auditActorId,
            UUID effectiveActor,
            String refType,
            String refNo,
            List<RevenueSyncSourceRow> sourceRows,
            SyncResult result,
            Map<String, String> enabledDigitalMappings) {
        UUID newId = UUID.randomUUID();
        String unifiedName = truncate(firstNonBlank(result.unifiedName(), refNo), MAX_UNIFIED_NAME_LENGTH);
        String revenueName = truncate(result.revenueName(), MAX_UNIFIED_NAME_LENGTH);
        String sourceProvince = truncate(
                resolveSourceProvinceForAutoCreate(sourceRows, result.sourceProvince()),
                MAX_SOURCE_PROVINCE_LENGTH);
        String sourceOrg = truncate(
                resolveSourceOrgForAutoCreate(sourceRows, sourceProvince),
                MAX_SOURCE_ORG_LENGTH);
        String revenueYearsJson = toJsonArray(result.revenueYears());

        try {
            mapper.insertAutoCreatedProject(
                    newId,
                    effectiveActor,
                    refType,
                    refNo,
                    sourceRows.stream().allMatch(row -> RevenueReference.clean(row.contractNo()).isEmpty()),
                    sourceOrg,
                    sourceProvince,
                    result.provinceId(),
                    unifiedName,
                    revenueName,
                    result.revenueTotal(),
                    result.revenueNet5g(),
                    result.revenueGewu(),
                    result.revenueBigData(),
                    result.revenueWangwu(),
                    result.revenueStatus(),
                    revenueYearsJson,
                    result.attributionConflict(),
                    result.effectiveEntryCount());
            Map<String, Object> detail = new LinkedHashMap<>();
            detail.put("refType", refType);
            detail.put("refNo", refNo);
            detail.put("autoCreated", true);
            detail.put("provinceId", result.provinceId().toString());
            detail.put("revenueTotal", result.revenueTotal().toPlainString());
            detail.put("revenueStatus", result.revenueStatus());
            detail.put("revenueEntryCount", result.effectiveEntryCount());
            detail.put("attributionConflict", result.attributionConflict());
            audit.record(auditActorId, "FORMAL_PROJECT", newId, "REVENUE_SYNC_CREATE", detail);
            return new SyncExecution(SyncOutcome.CREATED, newId);
        } catch (DuplicateKeyException concurrentInsert) {
            FormalProjectSyncRow existing = mapper.findFormalProjectForUpdate(refType, refNo)
                    .orElseThrow(() -> concurrentInsert);
            List<RevenueItem> items = sourceRows.stream().map(FormalRevenueSyncService::toRevenueItem).toList();
            SyncResult recalculated = FormalRevenueSyncCalculator.calculate(
                    refNo, toExistingState(existing), items, enabledDigitalMappings);
            return applyUpdateIfChanged(auditActorId, effectiveActor, existing, recalculated, sourceRows);
        }
    }

    private SyncExecution applyUpdateIfChanged(
            UUID auditActorId, UUID effectiveActor, FormalProjectSyncRow existing, SyncResult result,
            List<RevenueSyncSourceRow> sourceRows) {
        boolean conflict = AttributionBaseline.conflict(mapper,existing.id(),existing.provinceId(),sourceRows,
                result.attributionConflict(),true);
        String unifiedName = truncate(firstNonBlank(result.unifiedName(), existing.unifiedName(), existing.refNo()),
                MAX_UNIFIED_NAME_LENGTH);
        String revenueName = truncate(result.revenueName(), MAX_UNIFIED_NAME_LENGTH);
        UUID provinceId = result.provinceId() != null ? result.provinceId() : existing.provinceId();
        String sourceProvince = truncate(
                firstNonBlank(result.sourceProvince(), existing.sourceProvince()),
                MAX_SOURCE_PROVINCE_LENGTH);
        String revenueYearsJson = toJsonArray(result.revenueYears());

        if (!hasSyncedDifference(existing, unifiedName, revenueName, provinceId, sourceProvince, result, revenueYearsJson, conflict)) {
            return new SyncExecution(SyncOutcome.UNCHANGED, existing.id());
        }

        mapper.updateSyncedFields(
                existing.id(),
                effectiveActor,
                unifiedName,
                revenueName,
                provinceId,
                sourceProvince,
                existing.sourceOrg(),
                result.revenueTotal(),
                result.revenueNet5g(),
                result.revenueGewu(),
                result.revenueBigData(),
                result.revenueWangwu(),
                result.revenueStatus(),
                revenueYearsJson,
                conflict,
                result.effectiveEntryCount());

        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("refType", existing.refType());
        detail.put("refNo", existing.refNo());
        detail.put("revenueTotal", result.revenueTotal().toPlainString());
        detail.put("revenueStatus", result.revenueStatus());
        detail.put("revenueEntryCount", result.effectiveEntryCount());
        detail.put("attributionConflict", conflict);
        detail.put("provinceId", provinceId.toString());
        audit.record(auditActorId, "FORMAL_PROJECT", existing.id(), "REVENUE_SYNC_UPDATE", detail);
        return new SyncExecution(SyncOutcome.UPDATED, existing.id());
    }

    private boolean hasSyncedDifference(
            FormalProjectSyncRow existing,
            String unifiedName,
            String revenueName,
            UUID provinceId,
            String sourceProvince,
            SyncResult result,
            String revenueYearsJson, boolean conflict) {
        return !Objects.equals(existing.unifiedName(), unifiedName)
                || !Objects.equals(existing.revenueName(), revenueName)
                || !Objects.equals(existing.provinceId(), provinceId)
                || !Objects.equals(existing.sourceProvince(), sourceProvince)
                || !decimalEquals(existing.revenueTotal(), result.revenueTotal())
                || !decimalEquals(existing.revenueNet5g(), result.revenueNet5g())
                || !decimalEquals(existing.revenueGewu(), result.revenueGewu())
                || !decimalEquals(existing.revenueBigData(), result.revenueBigData())
                || !decimalEquals(existing.revenueWangwu(), result.revenueWangwu())
                || !Objects.equals(existing.revenueStatus(), result.revenueStatus())
                || !Objects.equals(normalizeYearsJson(existing.revenueYearsJson()), revenueYearsJson)
                || existing.attributionConflict() != conflict
                || existing.revenueEntryCount() != result.effectiveEntryCount();
    }

    private String normalizeYearsJson(String raw) {
        if (raw == null || raw.isBlank()) {
            return "[]";
        }
        try {
            List<?> parsed = json.readValue(raw, List.class);
            return json.writeValueAsString(parsed);
        } catch (JsonProcessingException ignored) {
            return raw.replace(" ", "");
        }
    }

    private static boolean decimalEquals(BigDecimal left, BigDecimal right) {
        if (left == null && right == null) {
            return true;
        }
        if (left == null || right == null) {
            return false;
        }
        return left.compareTo(right) == 0;
    }

    private ExistingProjectState toExistingState(FormalProjectSyncRow row) {
        ContractAmounts contractAmounts = row.contractAmount() == null
                ? null
                : new ContractAmounts(row.contractAmount(), row.net5g(), row.gewu(), row.bigData(), row.wangwu());
        return new ExistingProjectState(
                true,
                row.autoCreated(),
                row.manuallyEdited(),
                row.nameLocked(),
                row.unifiedName(),
                row.contractName(),
                row.opportunityName(),
                row.revenueName(),
                row.provinceId(),
                row.sourceProvince(),
                contractAmounts);
    }

    static RevenueItem toRevenueItem(RevenueSyncSourceRow row) {
        return new RevenueItem(
                true,
                row.category(),
                row.contractNo(),
                row.bizNo(),
                row.productName(),
                row.projectName(),
                row.recognizedAmountYuan(),
                row.revenueYear(),
                row.attributionProvinceId(),
                row.attributionProvinceName(),
                row.effectiveAt());
    }

    private String resolveSourceProvinceForAutoCreate(List<RevenueSyncSourceRow> rows, String fallbackProvince) {
        for (int i = rows.size() - 1; i >= 0; i--) {
            String candidate = normalizeNonPlaceholder(rows.get(i).sourceProvinceField());
            if (candidate != null) {
                return candidate;
            }
        }
        return firstNonBlank(fallbackProvince, "未知省分");
    }

    private String resolveSourceOrgForAutoCreate(List<RevenueSyncSourceRow> rows, String fallbackSourceProvince) {
        for (int i = rows.size() - 1; i >= 0; i--) {
            String candidate = normalizeNonPlaceholder(rows.get(i).sourceOrgField());
            if (candidate != null) {
                return candidate;
            }
        }
        return firstNonBlank(fallbackSourceProvince, "计收自动同步");
    }

    private String toJsonArray(List<Integer> years) {
        try {
            return json.writeValueAsString(years == null ? List.of() : years);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("无法序列化计收年份数组", e);
        }
    }

    private static String normalizeRefType(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (FormalRevenueSyncCalculator.REF_TYPE_CONTRACT.equals(trimmed)
                || FormalRevenueSyncCalculator.REF_TYPE_BIZ.equals(trimmed)) {
            return "CONTRACT";
        }
        return null;
    }

    private static String normalizeRefNo(String raw) {
        String normalized = RevenueReference.clean(raw);
        return normalized.isEmpty() ? null : normalized;
    }

    private static String normalizeNonPlaceholder(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || PLACEHOLDER.equals(trimmed)) {
            return null;
        }
        return trimmed;
    }

    private static String firstNonBlank(String... candidates) {
        for (String candidate : candidates) {
            if (candidate != null && !candidate.trim().isEmpty()) {
                return candidate.trim();
            }
        }
        return null;
    }

    private static String truncate(String value, int maxLength) {
        if (value == null) {
            return null;
        }
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }
}
