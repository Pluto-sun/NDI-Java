package com.pluto.ndi.formal.service;

import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalBatch.*;
import com.pluto.ndi.formal.dto.FormalData.*;
import com.pluto.ndi.formal.mapper.*;
import com.pluto.ndi.shared.imports.ImportTemplateKey;
import com.pluto.ndi.shared.imports.ImportTemplateProvider;
import jakarta.validation.Validator;
import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import static com.pluto.ndi.formal.dto.FormalError.*;

@Service
public class FormalBatchService {
    private final FormalService formal;
    private final FormalMapper rows;
    private final FormalReferenceMapper refs;
    private final FormalPreviewMapper previews;
    private final Validator validator;
    private ImportTemplateProvider templates;

    public FormalBatchService(FormalService formal,FormalMapper rows,FormalPreviewMapper previews,Validator validator, FormalReferenceMapper refs) {
        this.refs=refs;
        this.formal=formal;
        this.rows=rows;
        this.previews=previews;
        this.validator=validator;
    }

    @Autowired(required = false)
    void setTemplateProvider(ImportTemplateProvider templates) {
        this.templates = templates;
    }

    @Transactional(readOnly=true)
    public byte[] template(UUID actor) {
        formal.require(actor,"projects:import");
        var config = templates == null ? null : templates.activeTemplate(ImportTemplateKey.FORMAL_PROJECTS);
        return FormalWorkbook.template(config);
    }

    @Transactional
    public Preview preview(UUID actor,byte[] file) {
        var scope=formal.scope(actor,"projects:import");
        var view=formal.scope(actor,"projects:view");
        var ref=formal.reference(actor);
        var parsed=FormalWorkbook.read(file,ref);
        var duplicates=previews.duplicates(parsed);
        var result=new ArrayList<PreviewRow>();
        for (var row:parsed) {
            var w=row.incoming();
            if (w==null) { result.add(row); continue; }
            var errors=new ArrayList<String>();
            Map<String,Object> existing=null;
            if (!validator.validate(w).isEmpty() || ref.provinces().stream().noneMatch(p->p.name().equals(w.sourceProvince())))
                errors.add("请检查名称、来源组织、来源省分和字段长度");
            if (!scope.contains(w.provinceId(),w.cityId())) errors.add("归属超出导入范围");
            if (duplicates.contains(row.rowNo())) errors.add("文件内编号重复");
            var number=new FormalMerge.Ref(w.refType(),w.refNo());
            if (errors.isEmpty() && refs.isAlias(number)) errors.add(ALIAS_LOCKED.message());
            else if (errors.isEmpty() && refs.occupied(number)) errors.add(NUMBER_PENDING.message());
            if (errors.isEmpty()) {
                var match=rows.existing(w.refType(),w.refNo());
                if (match.isPresent()) {
                    var old=rows.detail(match.get(),false);
                    var province=(UUID)old.get("provinceId");
                    var city=(UUID)old.get("cityId");
                    if (!view.contains(province,city) || !scope.contains(province,city)) {
                        errors.add(NUMBER_EXISTS.message());
                    } else {
                        existing=old;
                    }
                }
            }
            result.add(new PreviewRow(row.rowNo(),w,existing,errors));
        }
        return previews.save(actor,result);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Result confirm(UUID actor,UUID id,Confirm request) {
        formal.require(actor,"projects:import");
        var draft=previews.lock(actor,id,request.version());
        if (draft.receipt()!=null) {
            if (!draft.receipt().request().equals(request)) throw CONFLICT.error();
            return draft.receipt().result();
        }
        Map<Integer,String> choices=new HashMap<>();
        for (var choice:request.decisions()) {
            if (!Set.of("SKIP","OVERWRITE").contains(choice.action())
                    || choices.put(choice.rowNo(),choice.action())!=null) throw INVALID.error();
        }
        var selected=new ArrayList<PreviewRow>();
        for (var row:draft.rows()) {
            if (!row.errors().isEmpty()) throw INVALID.error();
            if (row.existing()!=null) {
                String action=choices.remove(row.rowNo());
                if (action==null) {
                    if (!FormalService.isMergeableAutoCreated(row.existing())) throw INVALID.error();
                } else if ("SKIP".equals(action)) {
                    continue;
                }
            }
            selected.add(row);
        }
        if (!choices.isEmpty()) throw INVALID.error();
        for (var row:selected) {
            var w=row.incoming();
            if (w==null || !validator.validate(w).isEmpty()) throw INVALID.error();
            RevenueReference.validateNumber(w.refType(),w.refNo());
        }
        var numbers=selected.stream().map(PreviewRow::incoming)
                .map(w -> new FormalMerge.Ref(w.refType(),w.refNo())).toList();
        if (!previews.duplicates(selected).isEmpty()) throw INVALID.error();
        formal.numbers().lockNumbers(actor,numbers);
        numbers.forEach(refs::rejectAlias);
        var locked=new HashMap<UUID,Map<String,Object>>();
        selected.stream().filter(r->r.existing()!=null).sorted(Comparator.comparing(this::targetId))
                .forEach(r->locked.put(targetId(r),lock(targetId(r),((Number)r.existing().get("version")).longValue())));
        var changes=new ArrayList<Change>();
        for (var row:selected) {
            UUID target=row.existing()==null?null:targetId(row);
            var old=locked.get(target);
            if (old!=null && !formal.scope(actor,"projects:view").contains((UUID)old.get("provinceId"),(UUID)old.get("cityId")))
                throw DENIED.error();
            var w=row.incoming();
            if (target!=null && !rows.existing(w.refType(),w.refNo()).filter(target::equals).isPresent())
                throw CONFLICT.error();
            changes.add(new Change(target,old==null?null:(Long)old.get("version"),formal.before(old),formal.proposal(w,old)));
        }
        var result=formal.submitAll(actor,"IMPORT",changes,draft.rows().size()-selected.size());
        previews.complete(id,new Receipt(request,result));
        return result;
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Result delete(UUID actor,List<FormalWrite.Target> selection) {
        var scope=formal.scope(actor,"projects:delete");
        if (selection.isEmpty() || selection.stream().map(FormalWrite.Target::id).distinct().count()!=selection.size())
            throw INVALID.error();
        var changes=new ArrayList<Change>();
        refs.lock(selection.stream().map(t -> FormalMerge.Ref.of(rows.detail(t.id(),false))).toList());
        for (var target:selection.stream().sorted(Comparator.comparing(FormalWrite.Target::id)).toList()) {
            var old=lock(target.id(),target.version());
            if (!scope.contains((UUID)old.get("provinceId"),(UUID)old.get("cityId"))) throw DENIED.error();
            if ("计收完成".equals(old.get("revenueStatus"))) throw CONFLICT.error();
            changes.add(new Change(target.id(),target.version(),formal.before(old),null));
        }
        return formal.submitAll(actor,"DELETE",changes,0);
    }

    private UUID targetId(PreviewRow row) {
        return UUID.fromString(row.existing().get("id").toString());
    }

    private Map<String,Object> lock(UUID id,long version) {
        var old=rows.detail(id,true);
        if (!Objects.equals(old.get("version"),version) || Boolean.TRUE.equals(old.get("pendingApproval")))
            throw CONFLICT.error();
        return old;
    }
}
