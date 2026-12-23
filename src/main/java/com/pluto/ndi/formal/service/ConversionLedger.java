package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalData.Change;
import com.pluto.ndi.formal.mapper.*;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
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
    private final FormalApprovalMapper locks;
    private final IdentityDirectory identity;
    private final AuditWriter audit;

    public ConversionLedger(FormalService formal, FormalMapper rows, FormalApprovalMapper locks,
                            IdentityDirectory identity, AuditWriter audit) {
        this.formal = formal;
        this.rows = rows;
        this.locks = locks;
        this.identity = identity;
        this.audit = audit;
    }

    public List<Map<String,Object>> linked(UUID actor, UUID opportunity) {
        var scope = identity.findPermissionScope(actor,"projects:view");
        if (scope.isEmpty()) return List.of();
        return rows.linked(opportunity).stream()
                .filter(row -> scope.get().contains((UUID)row.get("provinceId"), (UUID)row.get("cityId"))).toList();
    }

    private Change proposal(Conversion c, Conversion.Source source, LocalDate date) {
        c.validateSigning();
        var write = new FormalWrite(c.refType(), c.refNo(), c.sourceOrg(), c.sourceProvince(),
                source.province(), source.city(), source.name(), false, null, source.customer(), null,
                source.industry(), source.scenario(), null, date, c.contractAmount(), c.products(), null, null, null);
        return new Change(null,null,null,formal.proposal(write,null));
    }

    public void reserve(UUID request, Conversion c, Conversion.Source source, LocalDate date) {
        proposal(c, source, date);
        try {
            locks.claim(request,c.refType(),c.refNo());
            if (rows.existing(c.refType(),c.refNo()).isPresent()) throw FormalError.CONFLICT.error();
        } catch (DuplicateKeyException | PessimisticLockingFailureException e) {
            throw FormalError.CONFLICT.error();
        }
    }

    public void release(UUID request) { locks.release(request); }

    public void apply(UUID actor, UUID request, Conversion c, Conversion.Source source, LocalDate date) {
        var change = proposal(c,source,date);
        try {
            if (rows.existing(c.refType(),c.refNo()).isPresent()) throw FormalError.CONFLICT.error();
            var id = rows.apply(actor,change);
            rows.link(id,source);
            audit.record(actor,"FORMAL_PROJECT",id,"CREATE",
                    Map.of("change",change,"conversionRequestId",request,"source",source));
        } catch (DuplicateKeyException | PessimisticLockingFailureException e) {
            throw FormalError.CONFLICT.error();
        }
    }
}
