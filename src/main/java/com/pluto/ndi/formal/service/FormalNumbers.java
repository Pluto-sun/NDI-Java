package com.pluto.ndi.formal.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalData.*;
import com.pluto.ndi.formal.dto.FormalMerge.Ref;
import com.pluto.ndi.formal.mapper.FormalMapper;
import com.pluto.ndi.formal.mapper.FormalReferenceMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.*;
import static com.pluto.ndi.formal.dto.FormalError.*;

// 由正式项目、导入和转正的外层事务持锁。编号是否等价以数据库排序规则为准。
final class FormalNumbers {
    private final FormalMapper rows;
    private final FormalReferenceMapper refs;
    private final IdentityDirectory identity;
    private final ObjectMapper json;

    FormalNumbers(FormalMapper rows, FormalReferenceMapper refs, IdentityDirectory identity, ObjectMapper json) {
        this.rows=rows;
        this.refs=refs;
        this.identity=identity;
        this.json=json;
    }

    private boolean contains(ProjectDataScope scope,Map<String,Object> row) {
        return scope.contains((UUID)row.get("provinceId"),(UUID)row.get("cityId"));
    }

    BusinessException collision(UUID actor, Map<String,Object> item) {
        boolean visible=identity.findPermissionScope(actor,"projects:view").filter(s->FormalRegion.visible(s,item)).isPresent();
        Map<String,Object> fields=new LinkedHashMap<>();
        fields.put("inScope",visible);
        boolean editable=visible && identity.findPermissionScope(actor,"projects:edit").filter(s->contains(s,item)).isPresent();
        fields.put("canMerge",editable);
        if (visible) fields.put("target",Map.of("id",item.get("id"),"unifiedName",item.get("unifiedName"),
                "refNo",item.get("refNo")));
        return new BusinessException(NUMBER_EXISTS,fields);
    }

    void lockNumbers(UUID actor, Collection<Ref> numbers) {
        if (refs.lockStable(numbers)) return;
        for (var ref:numbers) {
            refs.rejectAlias(ref);
            refs.checkReservation(ref,null);
            var existing=rows.existing(ref.type(),ref.number());
            if (existing.isPresent()) throw collision(actor,rows.detail(existing.get(),false));
        }
        throw CONFLICT.error();
    }

    void checkNumber(UUID actor, Change c, UUID ticket) {
        if (c.before()!=null) refs.checkReservation(new Ref("CONTRACT",c.before().data().refNo()),ticket);
        if (c.after()==null) return;
        var d=c.after().data();
        RevenueReference.validateNumber(d.refType(),d.refNo());
        var ref=new Ref(d.refType(),d.refNo());
        refs.rejectAlias(ref);
        refs.checkReservation(ref,ticket);
        var existing=rows.existing(d.refType(),d.refNo());
        if (existing.isPresent() && !existing.get().equals(c.projectId()))
            throw collision(actor,rows.detail(existing.get(),false));
    }

    void authorize(UUID actor, Change change, String kind) {
        if (change.before()!=null && change.after()!=null) {
            var old=change.before().data();
            var next=change.after().data();
            if (!old.refNo().equals(next.refNo())) {
                if (!"EDIT".equals(kind) || Boolean.TRUE.equals(next.bizNoFallback())) throw INVALID.error();
                if (!Boolean.TRUE.equals(old.bizNoFallback()) && !identity.isSystemAdministrator(actor))
                    throw DENIED.error();
            }
        }
    }

    FormalWrite normalize(FormalWrite w, Map<String,Object> row) {
        RevenueReference.validateNumber(w.refType(),w.refNo());
        if (row!=null && rows.existing("CONTRACT",w.refNo()).filter(row.get("id")::equals).isPresent()) {
            return w.withNumber((String)row.get("refNo"),Boolean.TRUE.equals(row.get("bizNoFallback")));
        } else {
            return w.withNumber(w.refNo(),Boolean.TRUE.equals(w.bizNoFallback()));
        }
    }

    Change replay(Change c) {
        if (c.projectId()!=null) {
            var live=rows.detail(c.projectId(),true);
            if (!Objects.equals(live.get("version"),c.baseVersion()) || !Boolean.TRUE.equals(live.get("pendingApproval"))
                    || !Objects.equals(live.get("refNo"),c.before().data().refNo())) throw CONFLICT.error();
            var after=c.after();
            if (after!=null && after.data().refNo().equals(live.get("refNo")))
                after=new Snapshot(after.data().withNumber(after.data().refNo(),
                        Boolean.TRUE.equals(live.get("bizNoFallback"))),after.province(),after.city());
            c=new Change(c.projectId(),c.baseVersion(),FormalService.before(json,live),after);
        }
        return c;
    }
}
