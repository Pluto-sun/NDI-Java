package com.pluto.ndi.workflow.service;

import com.pluto.ndi.capabilities.review.service.*;
import com.pluto.ndi.formal.dto.Decision;
import com.pluto.ndi.formal.dto.FormalData.Approval;
import com.pluto.ndi.formal.service.FormalService;
import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.projects.service.*;
import com.pluto.ndi.revenue.domain.Revenue.Request;
import com.pluto.ndi.revenue.service.RevenueService;
import com.pluto.ndi.shared.approval.ApprovalWorkflow;
import com.pluto.ndi.shared.web.PageResponse;
import com.pluto.ndi.workflow.dto.*;
import com.pluto.ndi.workflow.dto.UnifiedApproval.*;
import com.pluto.ndi.workflow.mapper.UnifiedApprovalMapper;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.pluto.ndi.identity.dto.ApprovalOperationType.*;

@Service
public class UnifiedApprovalService {
    private final IdentityDirectory identity;
    private final ApprovalPolicyService policies;
    private final ProjectApprovalInboxService inbox;
    private final ProjectApprovalService projects;
    private final RevenueService revenue;
    private final AgentReviewAccess access;
    private final AgentReviewService agents;
    private final FormalService formal;
    private final UnifiedApprovalMapper mapper;

    public UnifiedApprovalService(IdentityDirectory identity, ApprovalPolicyService policies,
            ProjectApprovalInboxService inbox, ProjectApprovalService projects, RevenueService revenue,
            AgentReviewAccess access, AgentReviewService agents, FormalService formal, UnifiedApprovalMapper mapper) {
        this.identity = identity;
        this.policies = policies;
        this.inbox = inbox;
        this.projects = projects;
        this.revenue = revenue;
        this.access = access;
        this.agents = agents;
        this.formal = formal;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public WorkflowPage<UnifiedApproval> list(UUID actor, View view, ApprovalOperationType source, Status status,
            String keyword, int page, int size) {
        require(actor);
        var rows = new ArrayList<UnifiedApproval>();
        var names = new HashMap<UUID,String>();
        if (source == null || source == PROJECT_STAGE || source == PROJECT_CITY_CHANGE || source == PROJECT_PROVINCE_CHANGE)
            projectRows(actor, view, rows, names);
        if (source == null || source == REVENUE_RECOGNITION) revenueRows(actor, view, rows, names);
        if (source == null || source == AGENT_REVIEW) agentRows(actor, view, rows, names);
        if (source == null || source == FORMAL_PROJECT) formalRows(actor, view, rows, names);
        rows.removeIf(row -> !row.matches(source, status, keyword));
        rows.sort(Comparator.comparing(UnifiedApproval::submittedAt).reversed()
                .thenComparing(UnifiedApproval::sourceType).thenComparing(UnifiedApproval::id));
        var selected = WorkflowPage.of(rows,page,size);
        var items = selected.items().stream().map(row -> row.sourceType() == FORMAL_PROJECT
                ? detail(row, formal.approval(actor, row.id())) : row).toList();
        return new WorkflowPage<>(items, rows.size(), page, size);
    }

    private void projectRows(UUID actor, View view, List<UnifiedApproval> rows, Map<UUID,String> names) {
        var scope = identity.findPermissionScope(actor,"approvals:view");
        var pending = view == View.inbox ? WorkflowPage.loadAll(
                request -> PageResponse.from(inbox.findPending(actor, request)))
                .stream().map(ApprovalTaskSummary::requestId).toList() : List.<UUID>of();
        for (var p : mapper.projects(actor, view, pending)) {
            if (view != View.inbox && scope.filter(s -> s.contains(p.provinceId(),p.cityId())).isEmpty()) continue;
            var type = ProjectApprovalPermissions.operationType(p.type(),ProjectInitiatorLevel.valueOf(p.level()));
            String label = switch (type) {
                case PROJECT_CITY_CHANGE -> "地市级重大变更";
                case PROJECT_PROVINCE_CHANGE -> "省分级重大变更";
                default -> "CONVERSION".equals(p.type()) ? "转正式项目" : "商机阶段推进";
            };
            var fields = new ArrayList<Field>();
            fields.add(new Field("当前阶段", p.stage()));
            if (p.target() != null) fields.add(new Field("目标阶段",p.target()));
            if (p.proposedName() != null) fields.add(new Field("拟变更名称",p.proposedName()));
            if (p.amount() != null) fields.add(new Field("拟变更金额（万元）",p.amount()));
            rows.add(new UnifiedApproval(p.id(),type,label,p.title(),Objects.toString(p.reason(), label),
                    p.province(),p.applicant(),assignee(p.policy(),p.approver(),names),Status.valueOf(p.status()),
                    p.submitted(),p.decided(),p.decider(),p.opinion(),view == View.inbox,
                    UnifiedApproval.canWithdraw(actor,p.applicantId(),Status.valueOf(p.status())),view,
                    "/approvals/" + p.id(),fields,null));
        }
    }

    private void revenueRows(UUID actor, View view, List<UnifiedApproval> rows, Map<UUID,String> names) {
        var requests = new ArrayList<Request>();
        if (view == View.inbox) requests.addAll(revenue.pending(actor));
        else {
            int page = 0;
            while (true) {
                var result = revenue.requestPage(actor,view == View.submitted ? "mine" : "history",page++,100);
                requests.addAll(result.items());
                if (page >= result.totalPages()) break;
            }
        }
        var metadata = mapper.metadata(requests.stream().map(Request::id).toList(),false);
        for (var r : requests) {
            var m = metadata.get(r.id());
            var label = "SOURCE_CHANGE".equals(r.requestType()) ? "计收来源变更" : "计收认定";
            var proposal = r.proposed();
            var title = proposal == null ? null : proposal.reportedProjectName();
            var fields = new ArrayList<Field>();
            fields.add(new Field("合同编号",m.ref()));
            if (proposal != null && proposal.amount() != null)
                fields.add(new Field("认定金额（元）",proposal.amount().toPlainString()));
            rows.add(new UnifiedApproval(r.id(),REVENUE_RECOGNITION,label,
                    title == null || title.isBlank() ? label + " " + m.ref() : title,
                    label + " · " + m.ref(),Objects.toString(m.province(),"—"),r.initiatorName(),
                    assignee(m.policy(),r.approverName(),names),Status.valueOf(r.status()),r.createdAt(),r.decidedAt(),
                    r.decidedAt() == null ? null : m.decider(),r.opinion(),view == View.inbox,
                    UnifiedApproval.canWithdraw(actor,r.initiatorId(),Status.valueOf(r.status())),view,
                    "/revenue/" + r.entryId(),fields,null));
        }
    }

    private void agentRows(UUID actor, View view, List<UnifiedApproval> rows, Map<UUID,String> names) {
        var args = new ArrayList<Object>();
        String scope = "";
        var pending = List.<UUID>of();
        if (view == View.inbox) pending = access.workflowPending(actor);
        else {
            if (!access.hasAccess(actor)) return;
            scope = access.predicate(actor,args) + " AND " + access.provincePredicate(actor,"approvals:view",args);
        }
        for (var a : mapper.agents(actor,view,pending,scope,args)) {
            rows.add(new UnifiedApproval(a.id(),AGENT_REVIEW,"智能体评审",Objects.toString(a.title(),"智能体评审"),
                    "申请认定金额（万元）" + Objects.toString(a.amount(),"—"),Objects.toString(a.province(),"—"),
                    a.applicant(),assignee(a.policy(),null,names),Status.valueOf(a.status()),a.submitted(),a.decided(),
                    a.decider(),a.opinion(),view == View.inbox,
                    UnifiedApproval.canWithdraw(actor,a.applicantId(),Status.valueOf(a.status())),view,"/capability/agent-reviews/" + a.id(),
                    List.of(new Field("合同编号",a.contract()),new Field("申请认定金额（万元）",a.amount())),null));
        }
    }

    private void formalRows(UUID actor, View view, List<UnifiedApproval> rows, Map<UUID,String> names) {
        var formalView = view == View.processed ? "records" : view.name();
        var tickets = WorkflowPage.loadAll(request ->
                formal.tickets(actor, formalView, request.getPageNumber(), request.getPageSize()));
        var metadata = mapper.metadata(tickets.stream().map(Approval::id).toList(),true);
        for (var a : tickets) {
            var m = metadata.get(a.id());
            String label = switch (a.type()) {
                case "MERGE" -> "项目合并";
                case "IMPORT" -> "批量导入（批次单）";
                case "DELETE" -> "批量软删（批次单）";
                case "CREATE" -> "单条新增";
                default -> "单条编辑";
            };
            rows.add(new UnifiedApproval(a.id(),FORMAL_PROJECT,label,a.title(),a.summary(),a.province(),a.applicant(),
                    assignee(m.policy(),null,names),Status.valueOf(a.status()),a.submittedAt(),m.decided(),m.decider(),
                    m.opinion(),view == View.inbox && a.canDecide(),
                    UnifiedApproval.canWithdraw(actor,m.applicantId(),Status.valueOf(a.status())),view,null,List.of(),null));
        }
    }

    private UnifiedApproval detail(UnifiedApproval row, Approval approval) {
        var fields = new ArrayList<Field>();
        fields.add(new Field("编号",approval.refLabel()));
        approval.detailRows().forEach(d -> fields.add(new Field(d.field(),d.before() + " → " + d.after())));
        approval.batchItems().forEach(b -> fields.add(new Field(b.action(),b.ref() + " · " + b.name())));
        return new UnifiedApproval(row.id(),row.sourceType(),row.subTypeLabel(),row.title(),row.summary(),
                row.provinceName(),row.applicantName(),row.assigneeSummary(),row.status(),row.submittedAt(),
                row.decidedAt(),row.decidedByName(),row.opinion(),row.canDecide(),row.canWithdraw(),row.viewBucket(),row.detailRoute(),
                fields,FormalPreview.from(approval));
    }

    private String assignee(String raw, String fallback, Map<UUID,String> names) {
        var policy = policies.fromJson(raw);
        if (policy == null || policy.isEmpty()) return Objects.toString(fallback,"按审批规则分配");
        if (!policy.accountIds().isEmpty()) {
            return policy.accountIds().stream().map(id -> names.computeIfAbsent(id, key ->
                    identity.findProjectUser(key).map(ProjectUser::displayName).orElse("已停用账号")))
                    .collect(Collectors.joining("、")) + (policy.accountIds().size() > 1 ? "（或签）" : "");
        }
        return policy.roleCodes().stream().map(ApprovalPolicyService::roleLabel)
                .collect(Collectors.joining("、")) + "（角色）";
    }

    // Domain services own their transaction isolation, locks, version checks and callbacks.
    public void withdraw(UUID actor, UUID id, WithdrawRequest request) {
        require(actor);
        switch (request.sourceType()) {
            case PROJECT_STAGE, PROJECT_CITY_CHANGE, PROJECT_PROVINCE_CHANGE ->
                    projects.withdrawWorkflow(actor, id, request.sourceType());
            case REVENUE_RECOGNITION -> revenue.decideWorkflow(actor, id, "WITHDRAWN", null);
            case FORMAL_PROJECT -> formal.withdraw(actor, id);
            case AGENT_REVIEW -> agents.withdraw(actor, id);
        }
    }

    public void decide(UUID actor, UUID id, DecisionRequest request) {
        require(actor);
        var approved = request.decision() == Outcome.APPROVED;
        var opinion = Objects.toString(request.opinion(),"").strip();
        ApprovalWorkflow.requireOpinion(approved,opinion,IllegalArgumentException::new);
        switch (request.sourceType()) {
            case PROJECT_STAGE, PROJECT_CITY_CHANGE, PROJECT_PROVINCE_CHANGE ->
                    projects.decideWorkflow(actor,id,approved,opinion,request.sourceType());
            case REVENUE_RECOGNITION -> revenue.decideWorkflow(actor,id,request.decision().name(),opinion);
            case AGENT_REVIEW -> agents.decideWorkflow(actor,id,approved,opinion);
            case FORMAL_PROJECT -> formal.decide(actor,id,
                    new Decision(formal.approval(actor,id).version(),request.decision().name(),opinion));
        }
    }

    private void require(UUID actor) {
        if (!identity.hasPermission(actor,"approvals:view")) throw RolePermissionService.forbidden();
    }
}
