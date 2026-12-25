package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalData.Change;
import com.pluto.ndi.formal.mapper.*;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.formal.dto.FormalMerge.Ref;
import java.time.LocalDate;
import java.util.*;
import org.springframework.dao.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
@org.springframework.modulith.NamedInterface("conversion")
@Transactional(propagation = Propagation.MANDATORY)
public class ConversionLedger {
    private final FormalService formal;
    private final FormalMapper rows;
    private final FormalReferenceMapper refs;
    private final FormalApprovalMapper locks;
    private final IdentityDirectory identity;
    private final AuditWriter audit;
    private final FormalRevenueSyncService revenueSync;

    public ConversionLedger(FormalService formal, FormalMapper rows, FormalApprovalMapper locks,
                            IdentityDirectory identity, AuditWriter audit,
                            FormalRevenueSyncService revenueSync, FormalReferenceMapper refs) {
        this.refs=refs;
        this.formal = formal;
        this.rows = rows;
        this.locks = locks;
        this.identity = identity;
        this.audit = audit;
        this.revenueSync = revenueSync;
    }

    public List<Map<String,Object>> linked(UUID actor, UUID opportunity) {
        var scope = identity.findPermissionScope(actor,"projects:view");
        if (scope.isEmpty()) return List.of();
        return rows.linked(opportunity).stream()
                .filter(row -> scope.get().contains((UUID)row.get("provinceId"), (UUID)row.get("cityId"))).toList();
    }

    private Change proposal(Conversion c, Conversion.Source source, LocalDate date, Map<String, Object> existingRow) {
        c.validateSigning();
        var write = new FormalWrite(c.refType(), c.refNo(), c.sourceOrg(), c.sourceProvince(),
                source.province(), source.city(), source.name(), false, null, source.customer(), null,
                source.industry(), source.scenario(), null, date, c.contractAmount(), c.products(), null, null, null,c.bizNoFallback());
        if (existingRow == null) {
            return new Change(null, null, null, formal.proposal(write, null));
        }
        return new Change((UUID) existingRow.get("id"), (Long) existingRow.get("version"),
                formal.before(existingRow), formal.proposal(write, existingRow));
    }

    public void lockForSubmission(UUID actor, Conversion c) {
        c.validateSigning();
        formal.numbers().lockNumbers(actor,List.of(new Ref(c.refType(),c.refNo())));
    }

    public void lockForDecision(UUID request) {
        refs.lockReservation(request);
    }

    public void reserve(UUID actor, UUID request, Conversion c, Conversion.Source source, LocalDate date) {
        proposal(c, source, date, null);
        try {
            var ref = new Ref(c.refType(),c.refNo());
            formal.numbers().lockNumbers(actor,List.of(ref));
            refs.rejectAlias(ref);
            refs.checkReservation(ref,null);
            locks.claim(request,c.refType(),c.refNo());
            var existingId = rows.existing(c.refType(),c.refNo());
            if (existingId.isPresent()) checkExisting(actor,rows.detail(existingId.get(),true));
        } catch (DuplicateKeyException | PessimisticLockingFailureException e) {
            throw FormalError.CONFLICT.error();
        }
    }

    private void checkExisting(UUID actor, Map<String,Object> row) {
        if (!FormalService.isMergeableAutoCreated(row) || Boolean.TRUE.equals(row.get("pendingApproval"))
                || !visible(actor,row))
            throw formal.numbers().collision(actor,row);
    }

    private boolean visible(UUID actor, Map<String,Object> row) {
        return identity.findPermissionScope(actor,"projects:view")
                .filter(s->s.contains((UUID)row.get("provinceId"),(UUID)row.get("cityId"))).isPresent();
    }

    public void release(UUID request) { locks.release(request); }

    public void apply(UUID actor, UUID applicant, UUID request, Conversion c, Conversion.Source source, LocalDate date) {
        try {
            var ref = new Ref(c.refType(),c.refNo());
            c.validateSigning();
            formal.numbers().lockNumbers(actor,List.of(ref));
            refs.checkReservation(ref,request);
            refs.rejectAlias(ref);
            var existingId = rows.existing(c.refType(),c.refNo());
            Map<String, Object> existingRow = null;
            if (existingId.isPresent()) {
                existingRow = rows.detail(existingId.get(), true);
                checkExisting(actor,existingRow);
                if (!actor.equals(applicant) && !visible(applicant,existingRow)) throw FormalError.DENIED.error();
            }
            var change = proposal(c, source, date, existingRow);
            var id = rows.apply(actor, change);
            rows.link(id, source);
            revenueSync.syncByRef(actor, c.refType(), c.refNo());
            audit.record(actor, "FORMAL_PROJECT", id, existingRow == null ? "CREATE" : "CONVERSION_MERGE",
                    Map.of("change", change, "conversionRequestId", request, "source", source));
        } catch (DuplicateKeyException | PessimisticLockingFailureException e) {
            throw FormalError.CONFLICT.error();
        }
    }
}
