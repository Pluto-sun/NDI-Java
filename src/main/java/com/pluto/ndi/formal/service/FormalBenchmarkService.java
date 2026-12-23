package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.mapper.FormalMapper;
import com.pluto.ndi.shared.audit.AuditWriter;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import static com.pluto.ndi.formal.dto.FormalError.*;

@Service
@org.springframework.modulith.NamedInterface("benchmark")
@Transactional(propagation=Propagation.MANDATORY)
public class FormalBenchmarkService {
    private final FormalMapper rows;
    private final FormalService formal;
    private final AuditWriter audit;

    public FormalBenchmarkService(FormalMapper rows, FormalService formal, AuditWriter audit) {
        this.rows = rows;
        this.formal = formal;
        this.audit = audit;
    }

    public boolean assign(UUID actor, UUID id, long version, boolean value) {
        var scope = formal.scope(actor,"benchmarks:edit");
        var row = rows.detail(id,true);
        if (!scope.contains((UUID)row.get("provinceId"),(UUID)row.get("cityId"))) throw DENIED.error();
        if (!Objects.equals(row.get("version"),version) || Boolean.TRUE.equals(row.get("pendingApproval")))
            throw CONFLICT.error();
        boolean before = (boolean)row.get("benchmark");
        if (before == value) return false;
        rows.assignBenchmark(actor,id,version,value);
        audit.record(actor,"FORMAL_PROJECT",id,"BENCHMARK",Map.of("before",before,"after",value));
        return true;
    }
}
