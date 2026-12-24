package com.pluto.ndi.formal.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.FormalError;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.BackfillSkippedItem;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueBackfillReport;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueSyncSourceRow;
import com.pluto.ndi.formal.mapper.FormalRevenueBackfillMapper;
import com.pluto.ndi.formal.mapper.FormalRevenueSyncMapper;
import com.pluto.ndi.formal.service.FormalRevenueSyncService.SyncExecution;
import com.pluto.ndi.formal.service.FormalRevenueSyncService.SyncOutcome;
import com.pluto.ndi.formal.service.FormalRevenueSyncService.SyncRefKey;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/** 存量历史计收同步一次性幂等回填与 SYSTEM_ADMIN 手动重跑服务。 */
@Service
public class FormalRevenueBackfillService {

    public static final String STARTUP_RUN_KEY = "STARTUP_INITIAL_BACKFILL_V1";
    private static final String MANUAL_ACTIVE_RUN_KEY = "ACTIVE_MANUAL_BACKFILL";
    private static final String MODE_STARTUP = "STARTUP";
    private static final String MODE_MANUAL = "MANUAL";

    private static final Logger log = LoggerFactory.getLogger(FormalRevenueBackfillService.class);

    private final FormalRevenueBackfillMapper backfillMapper;
    private final FormalRevenueSyncMapper syncMapper;
    private final FormalRevenueSyncService syncService;
    private final IdentityDirectory identity;
    private final AuditWriter audit;
    private final ObjectMapper json;
    private final Clock clock;
    private final TransactionTemplate requiresNewTx;
    private final AtomicBoolean runningGuard = new AtomicBoolean(false);

    public FormalRevenueBackfillService(
            FormalRevenueBackfillMapper backfillMapper,
            FormalRevenueSyncMapper syncMapper,
            FormalRevenueSyncService syncService,
            IdentityDirectory identity,
            AuditWriter audit,
            ObjectMapper json,
            Clock clock,
            PlatformTransactionManager transactionManager) {
        this.backfillMapper = backfillMapper;
        this.syncMapper = syncMapper;
        this.syncService = syncService;
        this.identity = identity;
        this.audit = audit;
        this.json = json;
        this.clock = clock;
        this.requiresNewTx = new TransactionTemplate(transactionManager);
        this.requiresNewTx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        this.requiresNewTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /** 启动一次性幂等回填：仅在尚未成功执行过 STARTUP_INITIAL_BACKFILL_V1 时执行一次。 */
    public Optional<RevenueBackfillReport> runStartupIfNeeded() {
        if (backfillMapper.hasSucceededRunKey(STARTUP_RUN_KEY)) {
            return Optional.empty();
        }
        if (!runningGuard.compareAndSet(false, true)) {
            return Optional.empty();
        }
        try {
            if (backfillMapper.hasSucceededRunKey(STARTUP_RUN_KEY) || backfillMapper.hasRunningRun()) {
                return Optional.empty();
            }
            UUID runId = UUID.randomUUID();
            Instant startedAt = Instant.now(clock);
            try {
                requiresNewTx.executeWithoutResult(status -> {
                    backfillMapper.clearFailedRunKey(STARTUP_RUN_KEY);
                    backfillMapper.insertRunning(runId, STARTUP_RUN_KEY, MODE_STARTUP, null, startedAt);
                });
            } catch (DuplicateKeyException alreadyClaimed) {
                log.info("Startup formal revenue backfill already claimed or succeeded, skipping.");
                return Optional.empty();
            }
            return Optional.of(executeBackfill(runId, MODE_STARTUP, STARTUP_RUN_KEY, null));
        } finally {
            runningGuard.set(false);
        }
    }

    /** SYSTEM_ADMIN 幂等手动触发历史计收回填。 */
    public RevenueBackfillReport triggerManual(UUID actorId) {
        requireSystemAdmin(actorId);
        if (!runningGuard.compareAndSet(false, true)) {
            throw FormalError.CONFLICT.error();
        }
        try {
            if (backfillMapper.hasRunningRun()) {
                throw FormalError.CONFLICT.error();
            }
            UUID runId = UUID.randomUUID();
            Instant startedAt = Instant.now(clock);
            try {
                requiresNewTx.executeWithoutResult(status ->
                        backfillMapper.insertRunning(runId, MANUAL_ACTIVE_RUN_KEY, MODE_MANUAL, actorId, startedAt));
            } catch (DuplicateKeyException concurrentRun) {
                throw FormalError.CONFLICT.error();
            }
            return executeBackfill(runId, MODE_MANUAL, null, actorId);
        } finally {
            runningGuard.set(false);
        }
    }

    @Transactional(readOnly = true)
    public RevenueBackfillReport getLatest(UUID actorId) {
        requireSystemAdmin(actorId);
        return backfillMapper.findLatest().orElse(null);
    }

    @Transactional(readOnly=true)
    public RevenueBackfillReport latestForGovernance(UUID actor) {
        var report=getLatest(actor);
        return visibleReport(actor,report);
    }

    @Transactional(readOnly=true)
    public RevenueBackfillReport visibleReport(UUID actor, RevenueBackfillReport report) {
        requireSystemAdmin(actor);
        if (report==null || identity.hasPermission(actor,"revenue:view")) return report;
        return new RevenueBackfillReport(report.runId(),report.triggerMode(),report.status(),report.startedAt(),
                report.finishedAt(),report.scannedCount(),report.syncedProjectCount(),report.createdProjectCount(),
                report.updatedProjectCount(),report.skippedCount(),List.of());
    }

    private void requireSystemAdmin(UUID actorId) {
        if (actorId == null || !identity.isSystemAdministrator(actorId)) {
            throw FormalError.DENIED.error();
        }
    }

    private RevenueBackfillReport executeBackfill(
            UUID runId, String triggerMode, String finalRunKey, UUID actorId) {
        try {
            return requiresNewTx.execute(status -> {
                List<RevenueSyncSourceRow> allEffective = syncMapper.findAllEffectiveRevenue();
                Map<String, String> mappings = syncMapper.findEnabledDigitalMappings();

                int scannedCount = allEffective.size();
                List<BackfillSkippedItem> skippedItems = new ArrayList<>();
                Map<SyncRefKey, List<RevenueSyncSourceRow>> groupedByRef = new LinkedHashMap<>();

                for (RevenueSyncSourceRow row : allEffective) {
                    if (row.syncRefType() == null || row.syncRefNo() == null || row.syncRefNo().isBlank()) {
                        String reasonMessage = FormalRevenueSyncCalculator.CATEGORY_NETWORK.equals(row.category())
                                ? "网络化计收缺少业务号码/项目编号，已安全跳过"
                                : "计收记录缺少有效同步匹配编号，已安全跳过";
                        skippedItems.add(new BackfillSkippedItem(
                                row.entryId(),
                                row.feeMonth(),
                                row.category(),
                                row.contractNo(),
                                row.bizNo(),
                                "EMPTY_NETWORK_BIZ_NO",
                                reasonMessage));
                        continue;
                    }
                    if (row.syncRefNo().length() > FormalRevenueSyncService.MAX_REF_NO_LENGTH) {
                        skippedItems.add(new BackfillSkippedItem(
                                row.entryId(),
                                row.feeMonth(),
                                row.category(),
                                row.contractNo(),
                                row.bizNo(),
                                "REF_NO_TOO_LONG",
                                "匹配编号长度超过 100 字符，无法写入正式项目"));
                        continue;
                    }
                    SyncRefKey key = new SyncRefKey(row.syncRefType(), row.syncRefNo());
                    groupedByRef.computeIfAbsent(key, ignored -> new ArrayList<>()).add(row);
                }

                var seenProjects = new java.util.HashSet<UUID>();
                int syncedProjectCount = 0;
                int createdProjectCount = 0;
                int updatedProjectCount = 0;

                for (Map.Entry<SyncRefKey, List<RevenueSyncSourceRow>> entry : groupedByRef.entrySet()) {
                    SyncRefKey key = entry.getKey();
                    SyncExecution execution = syncService.syncByRefWithMappings(
                            actorId, key.refType(), key.refNo(), mappings);
                    if (execution.projectId()!=null && !seenProjects.add(execution.projectId())) continue;
                    SyncOutcome outcome = execution.outcome();
                    if (outcome == SyncOutcome.CREATED) {
                        syncedProjectCount++;
                        createdProjectCount++;
                    } else if (outcome == SyncOutcome.UPDATED) {
                        syncedProjectCount++;
                        updatedProjectCount++;
                    } else if (outcome == SyncOutcome.UNCHANGED) {
                        syncedProjectCount++;
                    } else if (outcome == SyncOutcome.SKIPPED_MISSING_PROVINCE) {
                        for (RevenueSyncSourceRow skippedRow : entry.getValue()) {
                            skippedItems.add(new BackfillSkippedItem(
                                    skippedRow.entryId(),
                                    skippedRow.feeMonth(),
                                    skippedRow.category(),
                                    skippedRow.contractNo(),
                                    skippedRow.bizNo(),
                                    "MISSING_ATTRIBUTION_PROVINCE",
                                    "关联有效计收全部缺失归属省分，已安全跳过自动建项"));
                        }
                    }
                }

                Instant finishedAt = Instant.now(clock);
                String skipReportJson = serializeSkipped(skippedItems);
                backfillMapper.markSucceeded(
                        runId,
                        finalRunKey,
                        finishedAt,
                        scannedCount,
                        syncedProjectCount,
                        createdProjectCount,
                        updatedProjectCount,
                        skippedItems.size(),
                        skipReportJson);

                Map<String, Object> auditDetail = new LinkedHashMap<>();
                auditDetail.put("triggerMode", triggerMode);
                auditDetail.put("scannedCount", scannedCount);
                auditDetail.put("syncedProjectCount", syncedProjectCount);
                auditDetail.put("createdProjectCount", createdProjectCount);
                auditDetail.put("updatedProjectCount", updatedProjectCount);
                auditDetail.put("skippedCount", skippedItems.size());
                audit.record(actorId, "FORMAL_REVENUE_BACKFILL", runId, "BACKFILL_" + triggerMode, auditDetail);

                log.info("Formal revenue backfill completed: runId={}, mode={}, scanned={}, synced={}, created={}, updated={}, skipped={}",
                        runId, triggerMode, scannedCount, syncedProjectCount,
                        createdProjectCount, updatedProjectCount, skippedItems.size());

                return backfillMapper.findById(runId).orElseThrow();
            });
        } catch (RuntimeException ex) {
            Instant failedAt = Instant.now(clock);
            requiresNewTx.executeWithoutResult(status -> backfillMapper.markFailed(runId, failedAt, ex.getMessage()));
            log.error("Formal revenue backfill failed: runId={}, mode={}", runId, triggerMode, ex);
            throw ex;
        }
    }

    private String serializeSkipped(List<BackfillSkippedItem> skippedItems) {
        try {
            return json.writeValueAsString(skippedItems);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("无法序列化历史计收回填清查清单", e);
        }
    }
}
