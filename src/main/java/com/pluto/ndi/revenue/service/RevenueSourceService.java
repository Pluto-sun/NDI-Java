package com.pluto.ndi.revenue.service;

import com.pluto.ndi.formal.service.FormalRevenueSyncService;

import static com.pluto.ndi.revenue.util.RevenueFields.invalid;
import com.pluto.ndi.revenue.domain.Revenue.*;
import com.pluto.ndi.revenue.domain.RevenueError;
import com.pluto.ndi.revenue.mapper.*;
import com.pluto.ndi.revenue.util.RevenueFields;
import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.identity.dto.ApproverPolicySnapshot;
import com.pluto.ndi.identity.dto.ApproverTargetType;
import com.pluto.ndi.identity.service.ApprovalPolicyService;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.*;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;

@Service
@Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
public class RevenueSourceService implements com.pluto.ndi.formal.service.FormalRevenueRepair {
  @Override
  @Transactional(readOnly=true)
  public void checkRepairAccess(UUID actor,UUID id) {
    if (!allowed(actor,find(actor,id,false))) throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
  }

  @Override
  public void lockForRepair(UUID actor, UUID id) {
    var entry=find(actor,id,true);
    if (!allowed(actor,entry)) throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if (entry.pendingRequestId()!=null || entry.recognition()==null) throw new BusinessException(CommonErrorCode.CONFLICT);
    targetScope(actor,RevenueService.sourceOf(entry));
  }

  @Override
  public void fillNumbers(UUID id,String contractNo,String businessNo) {
    try { sources.fillNumbers(id,contractNo,businessNo); }
    catch(DataIntegrityViolationException failure) { throw new BusinessException(CommonErrorCode.CONFLICT); }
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
  private final ApprovalPolicyService approvalPolicies;
  private final AuditWriter audit;
  private final Clock clock;
  private final FormalRevenueSyncService sync;
  public RevenueSourceService(RevenueMapper entries, RevenueSourceMapper sources, RevenueAccessService access,
      RevenueFields fields, IdentityDirectory identities, ApprovalPolicyService approvalPolicies,
      AuditWriter audit, Clock clock, FormalRevenueSyncService sync) {
    this.sync = sync;
    this.entries=entries;this.sources=sources;this.access=access;this.fields=fields;
    this.identities=identities;this.approvalPolicies=approvalPolicies;this.audit=audit;this.clock=clock;
  }
  private Entry find(UUID actor,UUID id,boolean lock) {
    return entries.find(id,access.require(actor),lock).orElseThrow(()->new BusinessException(RevenueError.notFound()));
  }
  @Transactional(readOnly = true)
  public Optional<UUID> assignedProvince(RevenueFields.Source source) {
    return sources.assignedProvince(source);
  }
  private boolean direct(UUID actor) { return approvalPolicies.isExempt(actor, ApprovalOperationType.REVENUE_RECOGNITION); }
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
    boolean approval=e.recognition()!=null && !direct(actor);
    var targetProvince = sources.assignedProvince(RevenueService.sourceOf(e)).orElse(null);
    var candidates = can && approval
        ? approvalPolicies.listCandidateApprovers(ApprovalOperationType.REVENUE_RECOGNITION, actor, targetProvince, null)
            .stream().map(user -> new RevenueService.Approver(user.id(), user.displayName())).toList()
        : List.<RevenueService.Approver>of();
    return new Permissions(can,approval,candidates);
  }
  public Entry update(UUID actor,UUID id,long version,Map<String,String> proposed,UUID approver) {
    var initial=find(actor,id,false);
    if(!allowed(actor,initial))throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    var source=fields.normalizeImport(proposed);
    sync.lockReferences(List.of(RevenueService.syncKey(entries.syncRef(id)),
        new FormalRevenueSyncService.SyncRefKey("CONTRACT",source.reference().candidate())));
    var e=find(actor,id,true);
    if(!allowed(actor,e))throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if(e.version()!=version || e.pendingRequestId()!=null)throw new BusinessException(CommonErrorCode.CONFLICT);
    targetScope(actor,source);
    if (e.recognition() != null) requireAttribution(source, e.recognition());
    if(sources.duplicate(id,source))throw invalid(RevenueError.DUPLICATE_BUSINESS_KEY);
    if(e.source().equals(source.fields()))return e;
    var at=clock.instant();
    if(e.recognition()!=null && !direct(actor)) {
      var snapshot = approvalPolicies.resolvePolicySnapshot(actor, ApprovalOperationType.REVENUE_RECOGNITION);
      var beforeProvince = sources.assignedProvince(RevenueService.sourceOf(e)).orElse(null);
      var afterProvince = sources.assignedProvince(source).orElse(null);
      var effectiveApprover = resolveApprover(actor, approver, snapshot, beforeProvince, afterProvince);
      var request=UUID.randomUUID();
      entries.submit(request,e,actor,effectiveApprover,e.recognition(),approvalPolicies.toJson(snapshot),at);
      sources.markRequest(request,e.source(),source);
      notifySubmitted(effectiveApprover, snapshot, id, request, at);
      audit.record(actor,"REVENUE_REQUEST",request,"REVENUE_SOURCE_SUBMITTED",Map.of("entryId",id,"before",e.source(),"after",source.fields(),"approverId",effectiveApprover));
    } else apply(actor,e,source,null);
    entries.bump(id,at);
    return find(actor,id,false);
  }

  private UUID resolveApprover(UUID actor, UUID requested, ApproverPolicySnapshot snapshot,
      UUID beforeProvince, UUID afterProvince) {
    if (snapshot == null || snapshot.isEmpty()) {
      throw invalid("请选择覆盖来源范围且具备审批权限的账号");
    }
    if (requested != null) {
      boolean okBefore = approvalPolicies.canApprove(
          requested, ApprovalOperationType.REVENUE_RECOGNITION, snapshot, beforeProvince, null, actor);
      boolean okAfter = approvalPolicies.canApprove(
          requested, ApprovalOperationType.REVENUE_RECOGNITION, snapshot, afterProvince, null, actor);
      if (!okBefore || !okAfter) {
        throw invalid("请选择覆盖来源范围且具备审批权限的账号");
      }
      return requested;
    }
    if (snapshot.targetType() == ApproverTargetType.ACCOUNT && !snapshot.accountIds().isEmpty()) {
      return snapshot.accountIds().getFirst();
    }
    throw invalid("请选择覆盖来源范围且具备审批权限的账号");
  }

  private void notifySubmitted(UUID approver, ApproverPolicySnapshot snapshot, UUID entryId, UUID requestId, Instant at) {
    if (snapshot != null && snapshot.targetType() == ApproverTargetType.ACCOUNT && !snapshot.accountIds().isEmpty()) {
      for (UUID accountId : new LinkedHashSet<>(snapshot.accountIds())) {
        entries.notify(accountId, entryId, requestId, "SUBMITTED", "计收来源信息修改待审核", at);
      }
    } else {
      entries.notify(approver, entryId, requestId, "SUBMITTED", "计收来源信息修改待审核", at);
    }
  }

  public void approve(UUID reviewer,Entry e,Request request) {
    var original=find(request.initiatorId(),e.id(),false);
    if(!allowed(request.initiatorId(),original))throw RevenueAccessService.forbidden();
    var proposed=fields.normalizeImport(request.proposedSource());
    targetScope(request.initiatorId(),proposed);
    var snapshot = approvalPolicies.fromJson(entries.requestPolicyJson(request.id()));
    var beforeProvince = sources.assignedProvince(RevenueService.sourceOf(original)).orElse(null);
    var afterProvince = sources.assignedProvince(proposed).orElse(null);
    boolean canApprove;
    if (snapshot == null || snapshot.isEmpty()) {
      canApprove = reviewer.equals(request.approverId()) && identities.findProjectUser(reviewer).isPresent();
    } else if (snapshot.targetType() == ApproverTargetType.ACCOUNT) {
      canApprove = approvalPolicies.canApprove(
          reviewer, ApprovalOperationType.REVENUE_RECOGNITION, snapshot, afterProvince, null, request.initiatorId());
    } else {
      canApprove = reviewer.equals(request.approverId())
          && approvalPolicies.canApprove(
              reviewer, ApprovalOperationType.REVENUE_RECOGNITION, snapshot, beforeProvince, null, request.initiatorId())
          && approvalPolicies.canApprove(
              reviewer, ApprovalOperationType.REVENUE_RECOGNITION, snapshot, afterProvince, null, request.initiatorId());
    }
    if (!canApprove) throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    if(sources.duplicate(e.id(),proposed))throw invalid(approvalDuplicateMessage());
    apply(reviewer,e,proposed,request.id());
  }
  private static String approvalDuplicateMessage() {
    return RevenueError.DUPLICATE_BUSINESS_KEY + "，请撤销申请并修正";
  }
  private void apply(UUID actor,Entry before,RevenueFields.Source source,UUID request) {
    if (before.recognition() != null) requireAttribution(source, before.recognition());
    var oldRef = entries.syncRef(before.id());
    try { sources.update(before.id(),source,clock.instant()); }
    catch(DuplicateKeyException failure) {
      var conflict = CommonErrorCode.CONFLICT;
      throw new BusinessException(new RevenueError(conflict.status(), conflict.code(),
          request == null ? RevenueError.DUPLICATE_BUSINESS_KEY : approvalDuplicateMessage()));
    }
    catch(DataIntegrityViolationException failure) { throw new BusinessException(CommonErrorCode.CONFLICT); }
    if (before.recognition() != null) sync.syncByRefs(actor, List.of(RevenueService.syncKey(oldRef),
        RevenueService.syncKey(entries.syncRef(before.id()))));
    var detail=new LinkedHashMap<String,Object>();detail.put("before",before.source());detail.put("after",source.fields());if(request!=null)detail.put("requestId",request);
    audit.record(actor,"REVENUE_ENTRY",before.id(),"REVENUE_SOURCE_UPDATED",detail);
  }
}
