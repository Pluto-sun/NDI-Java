package com.pluto.ndi.revenue.service;

import com.pluto.ndi.formal.service.FormalRevenueSyncService;

import static com.pluto.ndi.revenue.util.RevenueFields.invalid;
import com.pluto.ndi.revenue.domain.Revenue.*;
import com.pluto.ndi.revenue.domain.RevenueError;
import com.pluto.ndi.revenue.mapper.*;
import com.pluto.ndi.revenue.util.RevenueFields;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.*;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.dao.DataIntegrityViolationException;

@Service
@Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
public class RevenueSourceService implements com.pluto.ndi.formal.service.FormalRevenueRepair {
  @Override
  public void lockForRepair(UUID actor, UUID id) {
    var entry=find(actor,id,true);
    if (!allowed(actor,entry)) throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if (entry.pendingRequestId()!=null || entry.recognition()==null) throw new BusinessException(CommonErrorCode.CONFLICT);
    targetScope(actor,RevenueService.sourceOf(entry));
  }

  @Override
  public void fillBusinessNo(UUID id,String businessNo) {
    sources.fillBusinessNo(id,businessNo);
  }

  @Override
  public void fillProvince(UUID id,UUID province) {
    sources.fillProvince(id,province);
  }

  private final RevenueMapper entries;
  private final RevenueSourceMapper sources;
  private final RevenueAccessService access;
  private final RevenueFields fields;
  private final IdentityDirectory identities;
  private final AuditWriter audit;
  private final Clock clock;
  private final FormalRevenueSyncService sync;
  public RevenueSourceService(RevenueMapper entries, RevenueSourceMapper sources, RevenueAccessService access,
      RevenueFields fields, IdentityDirectory identities, AuditWriter audit, Clock clock, FormalRevenueSyncService sync) {
    this.sync = sync;
    this.entries=entries;this.sources=sources;this.access=access;this.fields=fields;this.identities=identities;this.audit=audit;this.clock=clock;
  }
  private Entry find(UUID actor,UUID id,boolean lock) {
    return entries.find(id,access.require(actor),lock).orElseThrow(()->new BusinessException(RevenueError.notFound()));
  }
  private boolean direct(RevenueAccessService.Access rights) { return rights.administrator() || rights.groupApprover(); }
  private boolean allowed(UUID actor, Entry entry) {
    var rights=access.optional(actor, "revenue:edit").orElse(null);
    if (rights == null) return false;
    if(rights.national())return true;
    if(rights.reviewer() && entries.canProcess(rights,entry.id()))return true;
    var source=new RevenueFields.Source(entry.source(),entry.month(),entry.provinceId(),entry.specificOrganization(),entry.contractNo(),entry.clauseNo(),entry.clauseAmount(),entry.sourceAmount());
    return rights.local() && (!source.organization() || rights.readsAssignedOrganizations())
        && sources.assignedProvince(source).filter(p->p.equals(rights.user().provinceId())).isPresent();
  }
  @Transactional(readOnly = true, noRollbackFor = BusinessException.class)
  public void requireAttribution(RevenueFields.Source source, Recognition recognition) {
    if (recognition.integratedProvinceId() == null && sources.assignedProvince(source).isEmpty())
      throw invalid("归属省分必填，请选择对应省分（集成）或先配置组织归属");
  }

  private void targetScope(UUID actor,RevenueFields.Source source) {
    var rights=access.action(actor, "revenue:edit");
    if(rights.national() || rights.reviewer() && entries.canCreateInScope(rights,source))return;
    if(rights.local() && (!source.organization() || rights.readsAssignedOrganizations())
        && sources.assignedProvince(source).filter(p->p.equals(rights.user().provinceId())).isPresent())return;
    throw RevenueAccessService.forbidden();
  }
  public record Permissions(boolean canEdit,boolean approvalRequired,List<RevenueService.Approver> approvers) {}
  @Transactional(readOnly=true)
  public Permissions permissions(UUID actor,UUID id) {
    var e=find(actor,id,false);boolean can=allowed(actor,e) && e.pendingRequestId()==null;
    boolean approval=e.recognition()!=null && !direct(access.require(actor));
    if (approval) can = can && access.optional(actor, RevenueService.INITIATE_RECOGNITION)
        .filter(rights -> entries.canWriteSource(rights, RevenueService.sourceOf(e))).isPresent();
    var candidates = can && approval ? identities.findEnabledProjectUsers().stream()
        .filter(user -> canApproveSource(user.id(), RevenueService.sourceOf(e)))
        .map(user -> new RevenueService.Approver(user.id(), user.displayName())).toList()
        : List.<RevenueService.Approver>of();
    return new Permissions(can,approval,candidates);
  }
  public Entry update(UUID actor,UUID id,long version,Map<String,String> proposed,UUID approver) {
    var e=find(actor,id,true);
    if(!allowed(actor,e))throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if(e.version()!=version || e.pendingRequestId()!=null)throw new BusinessException(CommonErrorCode.CONFLICT);
    var source=fields.normalizeImport(proposed);targetScope(actor,source);
    if (e.recognition() != null) requireAttribution(source, e.recognition());
    if(sources.duplicate(id,source))throw invalid("费用账期、合同、条款、业务号码、自然客户和产品编码组合已存在");
    if(e.source().equals(source.fields()))return e;
    var at=clock.instant();
    if(e.recognition()!=null && !direct(access.require(actor))) {
      var initiation = access.action(actor, RevenueService.INITIATE_RECOGNITION);
      if (!entries.canWriteSource(initiation, RevenueService.sourceOf(e)) || !entries.canWriteSource(initiation, source))
        throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
      if (approver == null || !canApproveSource(approver, RevenueService.sourceOf(e))
          || !canApproveSource(approver, source))
        throw invalid("请选择覆盖来源范围且具备审批权限的账号");
      var request=UUID.randomUUID();
      entries.submit(request,e,actor,approver,e.recognition(),at);
      sources.markRequest(request,e.source(),source);
      entries.notify(approver,id,request,"SUBMITTED","计收来源信息修改待审核",at);
      audit.record(actor,"REVENUE_REQUEST",request,"REVENUE_SOURCE_SUBMITTED",Map.of("entryId",id,"before",e.source(),"after",source.fields(),"approverId",approver));
    } else apply(actor,e,source,null);
    entries.bump(id,at);
    return find(actor,id,false);
  }
  private boolean canApproveSource(UUID actor, RevenueFields.Source source) {
    return access.optional(actor, RevenueService.APPROVE_RECOGNITION)
        .filter(rights -> entries.canWriteSource(rights, source)).isPresent();
  }

  public void approve(UUID reviewer,Entry e,Request request) {
    if (!reviewer.equals(request.approverId()))
      throw RevenueAccessService.forbidden();
    var original=find(request.initiatorId(),e.id(),false);
    if(!allowed(request.initiatorId(),original))throw RevenueAccessService.forbidden();
    var proposed=fields.normalizeImport(request.proposedSource());
    targetScope(request.initiatorId(),proposed);
    var initiation = access.action(request.initiatorId(), RevenueService.INITIATE_RECOGNITION);
    if (!entries.canWriteSource(initiation, RevenueService.sourceOf(original)) || !entries.canWriteSource(initiation, proposed)
        || !canApproveSource(reviewer, RevenueService.sourceOf(original)) || !canApproveSource(reviewer, proposed))
      throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if(sources.duplicate(e.id(),proposed))throw invalid("修改后的六字段组合已存在，请撤销申请并修正");
    apply(reviewer,e,proposed,request.id());
  }
  private void apply(UUID actor,Entry before,RevenueFields.Source source,UUID request) {
    if (before.recognition() != null) requireAttribution(source, before.recognition());
    var oldRef = entries.syncRef(before.id());
    try { sources.update(before.id(),source,clock.instant()); }
    catch(DataIntegrityViolationException failure) { throw new BusinessException(CommonErrorCode.CONFLICT); }
    if (before.recognition() != null) sync.syncByRefs(actor, List.of(RevenueService.syncKey(oldRef),
        RevenueService.syncKey(entries.syncRef(before.id()))));
    var detail=new LinkedHashMap<String,Object>();detail.put("before",before.source());detail.put("after",source.fields());if(request!=null)detail.put("requestId",request);
    audit.record(actor,"REVENUE_ENTRY",before.id(),"REVENUE_SOURCE_UPDATED",detail);
  }
}
