package com.pluto.ndi.projects.service;

import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.projects.dto.Allocation.*;
import com.pluto.ndi.projects.entity.DigitalMappingEntity;
import com.pluto.ndi.projects.repository.DigitalMappingRepository;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.PageResponse;
import java.time.Clock;
import java.util.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.pluto.ndi.projects.dto.AllocationError.*;

@Service
@Transactional(readOnly=true)
public class DigitalMappingService {
    private final IdentityDirectory identity;
    private final DigitalMappingRepository rows;
    private final AuditWriter audit;
    private final Clock clock;

    public DigitalMappingService(IdentityDirectory identity, DigitalMappingRepository rows, AuditWriter audit, Clock clock) {
        this.identity = identity;
        this.rows = rows;
        this.audit = audit;
        this.clock = clock;
    }

    private void require(UUID actor, String key) {
        if (!identity.hasPermission(actor,key)) throw DENIED.error();
    }

    private String name(UUID id) {
        return identity.findProjectUser(id).map(ProjectUser::displayName).orElse(id.toString());
    }

    public PageResponse<Mapping> list(UUID actor, String keyword, Boolean enabled, String platform, int page, int size) {
        require(actor,"digital_mappings:view");
        var names = new HashMap<UUID,String>();
        return PageResponse.from(rows.search(keyword,enabled,platform,PageRequest.of(page,size))
                .map(row -> row.response(names.computeIfAbsent(row.updatedBy(),this::name))));
    }

    private DigitalMappingEntity locked(UUID actor, String key, UUID id, Long version) {
        require(actor,key);
        if (version == null) throw INVALID.error();
        var row = rows.findLockedById(id).orElseThrow(MISSING::error);
        if (!version.equals(row.version())) throw CONFLICT.error();
        return row;
    }

    @Transactional
    public Mapping create(UUID actor, MappingWrite input) {
        require(actor,"digital_mappings:create");
        return save(actor,new DigitalMappingEntity(actor,clock.instant(),input),"CREATE",null);
    }

    @Transactional
    public Mapping edit(UUID actor, UUID id, MappingWrite input) {
        var row = locked(actor,"digital_mappings:edit",id,input.version());
        var before = row.response(name(row.updatedBy()));
        row.edit(actor,clock.instant(),input);
        return save(actor,row,"EDIT",before);
    }

    @Transactional
    public Mapping toggle(UUID actor, UUID id, Toggle input) {
        var row = locked(actor,"digital_mappings:edit",id,input.version());
        var before = row.response(name(row.updatedBy()));
        row.toggle(actor,clock.instant(),input.enabled());
        return save(actor,row,"TOGGLE",before);
    }

    private Mapping save(UUID actor, DigitalMappingEntity row, String event, Mapping before) {
        try {
            rows.saveAndFlush(row);
        } catch (DataIntegrityViolationException duplicate) {
            throw CONFLICT.error();
        }
        var after = row.response(name(actor));
        audit.record(actor,"DIGITAL_MAPPING",row.id(),event,before == null
                ? Map.of("after",after) : Map.of("before",before,"after",after));
        return after;
    }

    @Transactional
    public Result delete(UUID actor, UUID id, long version) {
        var row = locked(actor,"digital_mappings:delete",id,version);
        var before = row.response(name(row.updatedBy()));
        row.delete(actor,clock.instant());
        audit.record(actor,"DIGITAL_MAPPING",id,"DELETE",Map.of("before",before));
        return new Result("APPLIED",1,0);
    }
}
