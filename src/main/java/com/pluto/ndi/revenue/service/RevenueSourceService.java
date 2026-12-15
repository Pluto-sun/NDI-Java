package com.pluto.ndi.revenue.service;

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
@Transactional
public class RevenueSourceService {
  private final RevenueMapper entries;
  private final RevenueSourceMapper sources;
  private final RevenueAccessService access;
  private final RevenueFields fields;
  private final IdentityDirectory identities;
  private final AuditWriter audit;
  private final Clock clock;
  public RevenueSourceService(RevenueMapper entries, RevenueSourceMapper sources, RevenueAccessService access,
      RevenueFields fields, IdentityDirectory identities, AuditWriter audit, Clock clock) {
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
    var candidates=can && approval?identities.findEnabledProjectUsers().stream()
        .filter(u->!u.id().equals(actor) && u.roleCodes().contains("GROUP_REVIEWER"))
        .map(u->new RevenueService.Approver(u.id(),u.displayName())).toList():List.<RevenueService.Approver>of();
    return new Permissions(can,approval,candidates);
  }
  public Entry update(UUID actor,UUID id,long version,Map<String,String> proposed,UUID approver) {
    var e=find(actor,id,true);
    if(!allowed(actor,e))throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if(e.version()!=version || e.pendingRequestId()!=null)throw new BusinessException(CommonErrorCode.CONFLICT);
    var source=fields.normalizeImport(proposed);targetScope(actor,source);
    if(sources.duplicate(id,source))throw invalid("费用账期、合同、条款、业务号码、自然客户和产品编码组合已存在");
    if(e.source().equals(source.fields()))return e;
    var at=clock.instant();
    if(e.recognition()!=null && !direct(access.require(actor))) {
      if(approver==null || permissions(actor,id).approvers().stream().noneMatch(u->u.id().equals(approver)))throw invalid("请选择已启用的集团审核人，且禁止自审");
      var request=UUID.randomUUID();
      entries.submit(request,e,actor,approver,e.recognition(),at);
      sources.markRequest(request,e.source(),source);
      entries.notify(approver,id,request,"SUBMITTED","计收来源信息修改待审核",at);
      audit.record(actor,"REVENUE_REQUEST",request,"REVENUE_SOURCE_SUBMITTED",Map.of("entryId",id,"before",e.source(),"after",source.fields(),"approverId",approver));
    } else apply(actor,e,source,null);
    entries.bump(id,at);
    return find(actor,id,false);
  }
  public void approve(UUID reviewer,Entry e,Request request) {
    if(!access.require(reviewer).groupApprover() || !reviewer.equals(request.approverId()) || reviewer.equals(request.initiatorId()))throw RevenueAccessService.forbidden();
    var original=find(request.initiatorId(),e.id(),false);
    if(!allowed(request.initiatorId(),original))throw RevenueAccessService.forbidden();
    var proposed=fields.normalizeImport(request.proposedSource());targetScope(request.initiatorId(),proposed);
    if(sources.duplicate(e.id(),proposed))throw invalid("修改后的六字段组合已存在，请撤销申请并修正");
    apply(reviewer,e,proposed,request.id());
  }
  private void apply(UUID actor,Entry before,RevenueFields.Source source,UUID request) {
    try { sources.update(before.id(),source,clock.instant()); }
    catch(DataIntegrityViolationException failure) { throw new BusinessException(CommonErrorCode.CONFLICT); }
    var detail=new LinkedHashMap<String,Object>();detail.put("before",before.source());detail.put("after",source.fields());if(request!=null)detail.put("requestId",request);
    audit.record(actor,"REVENUE_ENTRY",before.id(),"REVENUE_SOURCE_UPDATED",detail);
  }
}
