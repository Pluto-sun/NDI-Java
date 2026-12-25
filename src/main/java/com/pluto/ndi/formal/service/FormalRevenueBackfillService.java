package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.RevenueReference;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.FormalError;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.BackfillSkippedItem;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueBackfillReport;
import com.pluto.ndi.formal.mapper.FormalRevenueBackfillMapper;
import com.pluto.ndi.formal.mapper.FormalRevenueSyncMapper;
import com.pluto.ndi.formal.service.FormalRevenueSyncService.SyncExecution;
import com.pluto.ndi.formal.service.FormalRevenueSyncService.SyncOutcome;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/** 存量历史计收同步一次性幂等回填与 SYSTEM_ADMIN 手动重跑服务。 */
@Service
public class FormalRevenueBackfillService {

    public static final String STARTUP_RUN_KEY = "UNIFIED_CONTRACT_V97";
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

    public Optional<RevenueBackfillReport> runStartupIfNeeded() {
        if (backfillMapper.hasSucceededRunKey(STARTUP_RUN_KEY)) return Optional.empty();
        var result=run(null);
        // 另一实例正在执行时不能让当前实例提前开放写入。
        if (result.isEmpty() && !backfillMapper.hasSucceededRunKey(STARTUP_RUN_KEY))
            throw new IllegalStateException("统一合同编号回算尚未完成，请待当前实例成功后启动");
        return result;
    }

    public RevenueBackfillReport triggerManual(UUID actorId) {
        requireSystemAdmin(actorId);
        return run(actorId).orElseThrow(FormalError.CONFLICT::error);
    }

    private Optional<RevenueBackfillReport> run(UUID actor) {
        if (!runningGuard.compareAndSet(false,true)) return Optional.empty();
        try {
            return requiresNewTx.execute(guard -> {
                try {
                    backfillMapper.lockRun();
                } catch (org.springframework.dao.PessimisticLockingFailureException busy) {
                    return Optional.empty();
                }
                if (actor==null && backfillMapper.hasSucceededRunKey(STARTUP_RUN_KEY)) return Optional.empty();
                UUID id=UUID.randomUUID();
                String mode=actor==null ? MODE_STARTUP : MODE_MANUAL;
                requiresNewTx.executeWithoutResult(status -> {
                    backfillMapper.recoverInterrupted(STARTUP_RUN_KEY);
                    backfillMapper.insertRunning(id,actor==null ? STARTUP_RUN_KEY : MANUAL_ACTIVE_RUN_KEY,
                            mode,actor,Instant.now(clock));
                });
                return Optional.of(executeBackfill(id,mode,actor==null ? STARTUP_RUN_KEY : null,actor));
            });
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
            syncMapper.validateProjection();
            int scannedCount = backfillMapper.effectiveCount();
            List<BackfillSkippedItem> skippedItems = new ArrayList<>();
            for (var row : syncMapper.invalidEffectiveRevenue()) {
                var reason=RevenueReference.of(row.contractNo(),row.bizNo()).reasonCode();
                skippedItems.add(new BackfillSkippedItem(row.entryId(),row.feeMonth(),row.category(),
                        row.contractNo(),row.bizNo(),reason,"REFERENCE_TOO_LONG".equals(reason)
                            ? "合同或业务编号超过 100 字符" : "缺少合同及业务编号"));
            }
            var counts = new Counts();
            var mappings = syncMapper.findEnabledDigitalMappings();
            // 第一轮归集计收，第二轮清扫失去直接计收的项目（可能仍有别名计收）。
            for (boolean sweep : new boolean[]{false,true}) {
                String cursor="";
                while (true) {
                    var numbers=backfillMapper.numbersAfter(sweep,cursor);
                    if (numbers.isEmpty()) break;
                    for (String number : numbers) {
                        SyncExecution result=requiresNewTx.execute(batch ->
                                syncService.syncByRefWithMappings(actorId,"CONTRACT",number,mappings));
                        counts.accept(result);
                        if (result.outcome()==SyncOutcome.SKIPPED_MISSING_PROVINCE) {
                            for (var row : syncMapper.findEffectiveRevenueByRef("CONTRACT",number))
                                skippedItems.add(new BackfillSkippedItem(row.entryId(),row.feeMonth(),row.category(),
                                        row.contractNo(),row.bizNo(),"MISSING_ATTRIBUTION_PROVINCE",
                                        "关联有效计收全部缺失归属省分，已安全跳过自动建项"));
                        }
                    }
                    cursor=numbers.getLast();
                }
            }
            return requiresNewTx.execute(status -> {
                int syncedProjectCount=counts.projects.size();
                int createdProjectCount=counts.created;
                int updatedProjectCount=counts.updated;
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

    private static final class Counts {
        final java.util.Set<UUID> projects=new java.util.HashSet<>();
        int created;
        int updated;

        void accept(SyncExecution result) {
            if (result.projectId()==null || !projects.add(result.projectId())) return;
            if (result.outcome()==SyncOutcome.CREATED) created++;
            if (result.outcome()==SyncOutcome.UPDATED || result.outcome()==SyncOutcome.SOFT_DELETED) updated++;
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
