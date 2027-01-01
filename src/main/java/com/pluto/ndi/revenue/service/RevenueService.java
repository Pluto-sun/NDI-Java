package com.pluto.ndi.revenue.service;

import com.pluto.ndi.formal.service.FormalRevenueSyncService;
import com.pluto.ndi.formal.service.FormalRevenueVisibility;
import com.pluto.ndi.revenue.dto.RevenueSyncRef;

import com.pluto.ndi.shared.reporting.DashboardSummary;
import com.pluto.ndi.revenue.RevenueRecordDeletion;

import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.identity.dto.ApproverPolicySnapshot;
import com.pluto.ndi.identity.dto.ApproverTargetType;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.organization.service.*;
import java.math.BigDecimal;
import com.pluto.ndi.revenue.domain.*;
import com.pluto.ndi.revenue.domain.Revenue.*;
import com.pluto.ndi.revenue.mapper.RevenueMapper;
import com.pluto.ndi.revenue.util.RevenueFields;
import com.pluto.ndi.revenue.util.RevenueSourceOptions;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

import java.time.*;
import java.util.*;

@Service
@Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
public class RevenueService implements RevenueRecordDeletion, FormalRevenueVisibility {
    private static final String EDIT_PERMISSION = "revenue:edit";
    private final RevenueMapper mapper;
    private final RevenueAccessService access;
    private final RevenueFields fields;
    private final OrganizationDirectory organizations;
    private final IdentityDirectory identities;
    private final ApprovalPolicyService approvalPolicies;
    private final AuditWriter audit;
    private final Clock clock;
    private final FormalRevenueSyncService sync;
    private final RevenueSourceService sourceChanges;

    @Override
    @Transactional(readOnly = true)
    public Set<UUID> readableEntryIds(UUID actor, Set<UUID> ids) {
        return access.optional(actor, "revenue:view").map(rights -> mapper.readableIds(rights, ids)).orElse(Set.of());
    }

    public RevenueService(
            RevenueMapper mapper,
            RevenueAccessService access,
            RevenueFields fields,
            OrganizationDirectory organizations,
            IdentityDirectory identities,
            ApprovalPolicyService approvalPolicies,
            AuditWriter audit,
            Clock clock, RevenueSourceService sourceChanges, FormalRevenueSyncService sync) {
        this.sync = sync;
        this.mapper = mapper;
        this.access = access;
        this.fields = fields;
        this.organizations = organizations;
        this.identities = identities;
        this.approvalPolicies = approvalPolicies;
        this.audit = audit;
        this.clock = clock;
        this.sourceChanges=sourceChanges;
    }

    @Transactional(readOnly = true)
    public DashboardSummary dashboard(UUID actor, String from, String to) {
        return mapper.dashboard(access.action(actor, "cockpit.revenue:view"), DashboardSummary.MonthRange.parse(from, to));
    }

    public record Reference(
            List<ProvinceOption> provinces,
            List<CityOption> cities,
            List<String> fields,
            List<String> required,
            boolean canCreate,
            Map<String, String> fixedOrganizations,
            List<ProvinceOption> filterProvinces,
            boolean specialSources, boolean directRecognition) {
        public Reference(List<ProvinceOption> provinces, List<CityOption> cities,
                List<String> fields, List<String> required, boolean canCreate, Map<String, String> fixedOrganizations) {
            this(provinces, cities, fields, required, canCreate, fixedOrganizations, provinces, true, true);
        }
        @com.fasterxml.jackson.annotation.JsonProperty
        public List<String> integratedOrganizations() {
            return Revenue.INTEGRATED_ORGANIZATIONS;
        }
    }

    @Transactional(readOnly = true)
    public Reference reference(UUID actor) {
        var rights = access.require(actor);
        var provinces = organizations.findEnabledProvinces();
        var filterProvinces = rights.national() ? provinces : provinces.stream().filter(province ->
                rights.reviewer() && rights.user().reviewerProvinceIds().contains(province.id())
                || (rights.provinceScoped() || rights.cityScoped()) && province.id().equals(rights.user().provinceId())).toList();
        return reference(actor, provinces, organizations.findEnabledCities(), filterProvinces,
                rights.national() || rights.reviewer(), RevenueSourceOptions.FIXED_ORGANIZATIONS);
    }

    @Transactional(readOnly = true)
    public Reference importReference(UUID actor) {
        var rights = access.importAccess(actor);
        var user = rights.user();
        var locations = ImportLocations.enabled(organizations, (province, city) ->
                rights.national() || rights.reviewer() && user.reviewerProvinceIds().contains(province)
                || rights.provinceScoped() && province.equals(user.provinceId())
                || rights.cityScoped() && province.equals(user.provinceId()) && city != null && city.equals(user.cityId()));
        // 省级角色只能写入映射到本省的具体组织，固定数科来源仅限全国或接口人。
        boolean fixed = rights.national() || rights.reviewer();
        return reference(actor, locations.provinces(), locations.cities(), locations.provinces(),
                fixed || rights.readsAssignedOrganizations(), fixed ? RevenueSourceOptions.FIXED_ORGANIZATIONS : Map.of());
    }

    private Reference reference(UUID actor, List<ProvinceOption> provinces, List<CityOption> cities,
            List<ProvinceOption> filterProvinces, boolean special, Map<String, String> fixed) {
        return new Reference(provinces, cities, RevenueFields.FIELDS,
                RevenueFields.FIELDS.stream().filter(RevenueFields.REQUIRED::contains).toList(),
                identities.hasPermission(actor, "revenue:create"),
                fixed, filterProvinces, special, directRecognition(actor));
    }

    @Transactional(readOnly = true)
    public RevenueMapper.Listing list(UUID actor, RevenueMapper.Filter f) {
        return list(access.require(actor), access.optional(actor, EDIT_PERMISSION).orElse(null), f);
    }

    @Transactional(readOnly = true)
    public List<ProvinceOption> exportProvinces(UUID actor) {
        access.action(actor, "revenue:export");
        return organizations.findEnabledProvinces();
    }

    @Transactional(readOnly = true)
    public RevenueMapper.Listing exportRows(UUID actor, RevenueMapper.Filter f) {
        return list(access.action(actor, "revenue:export"), null, f);
    }

    private RevenueMapper.Listing list(RevenueAccessService.Access rights, RevenueAccessService.Access recognition, RevenueMapper.Filter f) {
        if (f.page() < 0
                || f.page() > 100000
                || f.size() < 1
                || f.size() > 100
                || f.search() != null && f.search().length() > 300
                || f.organization() != null && f.organization().length() > 300) throw invalid("查询条件无效");
        return mapper.list(rights, recognition, f);
    }

    @Transactional(readOnly = true)
    public Entry detail(UUID actor, UUID id) {
        return require(actor, id, false);
    }

    private Entry require(UUID actor, UUID id, boolean lock) {
        var a = access.require(actor);
        var e =
                mapper.find(id, a, access.optional(actor, EDIT_PERMISSION).orElse(null), lock)
                        .orElseThrow(() -> new BusinessException(RevenueError.notFound()));
        return e;
    }

    @Transactional(readOnly = true, noRollbackFor = BusinessException.class)
    public RevenueFields.Source validate(UUID actor, Map<String, String> values) {
        var rights = access.create(actor);
        var source = mapper.applyCityFallback(rights, fields.normalize(values));
        requireSourceScope(rights, source);
        return source;
    }

    public Set<RevenueFields.Source> existingDuplicates(List<RevenueFields.Source> sources) {
        return mapper.existingDuplicates(sources);
    }

    public boolean duplicate(RevenueFields.Source source) {
        return !existingDuplicates(List.of(source)).isEmpty();
    }

    public Entry create(UUID actor, Map<String, String> values) {
        return create(actor, values, null, null);
    }

    public record ValidatedImport(RevenueFields.Source source, Recognition recognition) {}

    // 预检会将业务异常记录为行错误，不能让该异常将整批事务标记为回滚。
    @Transactional(readOnly = true, noRollbackFor = BusinessException.class)
    public ValidatedImport validateImport(UUID actor, Map<String, String> values) {
        var sourceValues = new LinkedHashMap<>(values);
        sourceValues.keySet().removeAll(List.of(RevenueImport.AMOUNT, RevenueImport.PROJECT, RevenueImport.STATUS, RevenueImport.PROVINCE));
        var rights = access.importAccess(actor);
        var errors = new com.pluto.ndi.shared.imports.ValidationErrors();
        var normalized = errors.get("来源字段", () -> fields.normalizeImport(sourceValues));
        var source = normalized == null ? null : mapper.applyCityFallback(rights, normalized);
        if (source != null && !mapper.canWriteSource(rights, source)) {
            errors.add("导入权限", importScopeErrorMessage(rights, source));
        }
        var network = Revenue.NETWORK.equals(Objects.toString(values.get(Revenue.CATEGORY_FIELD), "").strip());
        if (network && source != null && !directRecognition(actor, source))
            errors.add("导入权限", "网络化条目仅允许系统管理员或集团导入");
        var recognition = errors.get("认定信息", () -> importRecognition(values, network));
        if (source != null && recognition != null)
            errors.get("归属省分", () -> { sourceChanges.requireAttribution(source, recognition); return true; });
        if (network && recognition == null)
            errors.add("认定信息", "网络化条目须填写有效的非零认定金额和对应省分（集成）");
        errors.throwIfAny(RevenueFields::invalid);
        return new ValidatedImport(source, recognition);
    }

    public Entry importEntry(UUID actor, Map<String, String> values) {
        return importEntry(actor, values, null);
    }

    public Entry importEntry(UUID actor, Map<String, String> values, UUID approver) {
        var validated = validateImport(actor, values);
        return createWithRecognition(actor, validated.source(), validated.recognition(), approver, true);
    }

    // 判重补查会被预检捕获；格式错误应保留为行级失败，不能把外层任务事务标为回滚。
    @Transactional(readOnly = true, noRollbackFor = BusinessException.class)
    public RevenueFields.Source duplicateCandidate(Map<String,String> input) {
        String fee = Objects.toString(input.get("费用账期"), "").strip();
        if (fee.isBlank()) return null;
        var values = new LinkedHashMap<String,String>();
        for (var field : RevenueFields.FIELDS) { String value = Objects.toString(input.get(field), "").strip(); values.put(field, value.matches("[-–—－]+") || value.equalsIgnoreCase("N/A") ? "" : value); }
        values.put("费用账期", RevenueFields.month(fee));
        values.put("条款编号", com.pluto.ndi.revenue.util.RevenueSourceNormalizer.clauseNumber(values.get("条款编号")));
        return new RevenueFields.Source(values,null,null,false,values.get("合同编号"),values.get("条款编号"),null,null);
    }

    public boolean directRecognition(UUID actor) {
        return approvalPolicies.isExempt(actor, ApprovalOperationType.REVENUE_RECOGNITION);
    }

    private boolean directRecognition(UUID actor, RevenueFields.Source source) {
        return approvalPolicies.isExempt(actor, ApprovalOperationType.REVENUE_RECOGNITION);
    }

    private void requireSourceScope(RevenueAccessService.Access rights, RevenueFields.Source source) {
        if (!mapper.canWriteSource(rights, source))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    }

    static String importScopeErrorMessage(RevenueAccessService.Access rights, RevenueFields.Source source) {
        boolean cityRoleOnly = !rights.national() && !rights.provinceScoped()
                && rights.user().roleCodes().contains("CITY_REPORTER");
        if (cityRoleOnly) {
            if (!rights.cityScoped()) {
                return "当前地市账号未配置完整的省市归属，无法导入计收记录";
            }
            if (source.organization()) {
                return "地市账号仅可导入本省本市来源记录，不支持具体组织或数科记录";
            }
            if (!rights.user().provinceId().equals(source.provinceId())) {
                return "地市账号仅可导入本省本市来源记录，请将省份名称修改为本省";
            }
            if (source.cityId() != null && !rights.user().cityId().equals(source.cityId())) {
                return "地市/组织名称匹配到本省其他地市，请修正为本市名称或留空";
            }
        }
        return "当前账号无权导入该省份或组织来源的计收记录，请修正省份名称或地市/组织名称";
    }

    public List<Approver> creationApprovers(UUID actor) {
        if (access.optional(actor, "revenue:create").isEmpty()) access.importAccess(actor);
        access.action(actor, EDIT_PERMISSION);
        return candidates(actor, null);
    }

    List<Approver> candidates(UUID actor, RevenueFields.Source source) {
        UUID targetProvince = source == null ? null : sourceChanges.assignedProvince(source).orElse(null);
        return approvalPolicies.listCandidateApprovers(
                        ApprovalOperationType.REVENUE_RECOGNITION, actor, targetProvince, null)
                .stream()
                .map(user -> new Approver(user.id(), user.displayName()))
                .toList();
    }

    private UUID resolveApprover(
            UUID actor, UUID approver, ApproverPolicySnapshot snapshot, RevenueFields.Source source) {
        if (snapshot == null || snapshot.isEmpty()) {
            throw invalid("请选择覆盖来源范围且具备审批权限的账号");
        }
        UUID targetProvince = source == null ? null : sourceChanges.assignedProvince(source).orElse(null);
        if (approver != null) {
            if (!approvalPolicies.canApprove(
                    approver, ApprovalOperationType.REVENUE_RECOGNITION, snapshot, targetProvince, null, actor)) {
                throw invalid("请选择覆盖来源范围且具备审批权限的账号");
            }
            return approver;
        }
        if (snapshot.targetType() == ApproverTargetType.ACCOUNT && !snapshot.accountIds().isEmpty()) {
            return snapshot.accountIds().getFirst();
        }
        throw invalid("请选择覆盖来源范围且具备审批权限的账号");
    }

    private void notifySubmitted(
            UUID approver, ApproverPolicySnapshot snapshot, UUID entryId, UUID requestId, Instant at) {
        if (snapshot != null && snapshot.targetType() == ApproverTargetType.ACCOUNT && !snapshot.accountIds().isEmpty()) {
            for (UUID accountId : new LinkedHashSet<>(snapshot.accountIds())) {
                mapper.notify(accountId, entryId, requestId, "SUBMITTED", "计收认定申请待审核", at);
            }
        } else {
            mapper.notify(approver, entryId, requestId, "SUBMITTED", "计收认定申请待审核", at);
        }
    }

    private void requireRecognitionInitiator(UUID actor, RevenueFields.Source source) {
        var rights = access.action(actor, EDIT_PERMISSION);
        if (!(rights.national() || rights.reviewer()) || !mapper.canWriteSource(rights, source))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
    }

    static FormalRevenueSyncService.SyncRefKey syncKey(RevenueSyncRef ref) {
        return new FormalRevenueSyncService.SyncRefKey(ref.type(), ref.number());
    }

    static RevenueFields.Source sourceOf(Entry entry) {
        return new RevenueFields.Source(entry.source(), entry.month(), entry.provinceId(), entry.cityId(),
                entry.specificOrganization(), entry.contractNo(), entry.clauseNo(), entry.clauseAmount(), entry.sourceAmount());
    }

    public Entry create(UUID actor, Map<String, String> values, Recognition recognition, UUID approver) {
        var source = validate(actor, values);
        boolean network = Revenue.NETWORK.equals(source.fields().get(Revenue.CATEGORY_FIELD));
        if (network && !directRecognition(actor, source)) throw RevenueAccessService.forbidden();
        if (duplicate(source)) throw conflict();
        var normalized = recognition == null || recognition.amount() == null ? null : fields.recognition(recognition);
        if (network && normalized == null) throw invalid("网络化条目须填写认定金额和对应省分（集成）");
        if (normalized != null && !network && normalized.projectStatus().isBlank()) throw invalid("项目状态必填");
        return createWithRecognition(actor, source, normalized, approver, false);
    }

    private Entry createWithRecognition(UUID actor, RevenueFields.Source source, Recognition value, UUID approver, boolean imported) {
        boolean direct = directRecognition(actor, source);
        ApproverPolicySnapshot snapshot = null;
        UUID effectiveApprover = approver;
        if (value != null && !direct) {
            sourceChanges.requireAttribution(source, value);
            requireRecognitionInitiator(actor, source);
            snapshot = approvalPolicies.resolvePolicySnapshot(actor, ApprovalOperationType.REVENUE_RECOGNITION);
            effectiveApprover = resolveApprover(actor, approver, snapshot, source);
        }
        var entry = create(actor, source, direct ? value : null, value == null || direct);
        if (value != null && !direct) {
            if (!Revenue.REVIEWED_CATEGORIES.contains(source.fields().get(Revenue.CATEGORY_FIELD)))
                throw RevenueAccessService.forbidden();
            var at = clock.instant();
            var request = UUID.randomUUID();
            mapper.submit(request, entry, actor, effectiveApprover, value, approvalPolicies.toJson(snapshot), at);
            if (imported) mapper.markImportedRequest(request);
            notifySubmitted(effectiveApprover, snapshot, entry.id(), request, at);
            audit.record(actor, "REVENUE_REQUEST", request, "REVENUE_SUBMITTED",
                    Map.of("entryId", entry.id(), "proposed", value, "approverId", effectiveApprover, "imported", imported));
            mapper.bump(entry.id(), at);
            return require(actor, entry.id(), false);
        }
        return entry;
    }

    private Recognition importRecognition(Map<String, String> values, boolean network) {
        var errors = new com.pluto.ndi.shared.imports.ValidationErrors();
        String amountText = importValue(values, RevenueImport.AMOUNT);
        String name = importValue(values, RevenueImport.PROJECT);
        String province = importValue(values, RevenueImport.PROVINCE);
        String status = importValue(values, RevenueImport.STATUS);
        BigDecimal amount = amountText.isBlank() ? null : errors.get(RevenueImport.AMOUNT, () -> RevenueFields.importAmount(amountText, RevenueImport.AMOUNT));
        boolean effective = amount != null && amount.signum() != 0;
        if (name.length()>300) errors.add(RevenueImport.PROJECT,"不得超过300字");
        if (!status.isBlank() && !Revenue.PROJECT_STATUSES.contains(status)) errors.add(RevenueImport.STATUS,"须为实施中、已交付或已上线");
        if (effective && !network) {
            if (name.isBlank()) errors.add(RevenueImport.PROJECT,"必填");
            if (status.isBlank()) errors.add(RevenueImport.STATUS,"必填");
        }
        if (effective && province.isBlank()) errors.add(RevenueImport.PROVINCE,"必填");
        UUID provinceId = null;
        String organization = null;
        if (Revenue.INTEGRATED_ORGANIZATIONS.contains(province)) organization = province;
        else if (!province.isBlank()) {
            var found = organizations.findEnabledProvinceByName(province)
                    .or(() -> organizations.findEnabledProvinces().stream().filter(p -> p.id().toString().equals(province)).findFirst());
            if (found.isEmpty()) errors.add(RevenueImport.PROVINCE,"未匹配启用的省份、数科或数智");
            else provinceId = found.get().id();
        }
        errors.throwIfAny(RevenueFields::invalid);
        if (!effective) return null;
        return new Recognition(amount,name,status,provinceId,organization);
    }

    private static String importValue(Map<String, String> values, String field) {
        String value = Objects.toString(values.get(field), "").strip();
        return value.equals("--") ? "" : value;
    }

    private Entry create(UUID actor, RevenueFields.Source source, Recognition recognition, boolean standalone) {
        UUID id = UUID.randomUUID();
        sync.lockReferences(List.of(new FormalRevenueSyncService.SyncRefKey("CONTRACT",source.reference().candidate())));
        try {
            mapper.insert(id, actor, source, Instant.now(clock));
        } catch (DataIntegrityViolationException e) {
            throw conflict();
        }
        if (standalone) audit.record(
                actor,
                "REVENUE_ENTRY",
                id,
                "REVENUE_CREATED",
                Map.of("month", Objects.toString(source.month(), ""), "source", source.fields(), "recognized", recognition != null));
        var entry = require(actor, id, false);
        if (recognition == null) return entry;
        AuditWriter.aggregate(() -> apply(actor, entry, recognition, null, Instant.now(clock)));
        mapper.bump(id, Instant.now(clock));
        return require(actor, id, false);
    }

    @Override
    public void delete(UUID actor, UUID id, long version) {
        var entry = lockDeletion(actor, id, version);
        if (mapper.lockPendingRecognition(id))
            throw new BusinessException(new RevenueError(org.springframework.http.HttpStatus.CONFLICT,
                    "REVENUE_DELETE_PENDING", "存在待审批的计收记录，请先处理审批"));
        deleteChecked(actor, entry);
    }

    @Override
    public boolean deleteUnlessPending(UUID actor, UUID id, long version) {
        var entry = lockDeletion(actor, id, version);
        if (mapper.lockPendingRecognition(id)) return false;
        deleteChecked(actor, entry);
        return true;
    }

    private Entry lockForWrite(UUID actor,UUID id) {
        var initial=require(actor,id,false);
        sync.lockReferences(List.of(syncKey(mapper.syncRef(id))));
        var locked=require(actor,id,true);
        if (locked.version()!=initial.version()) throw conflict();
        return locked;
    }

    private Entry lockDeletion(UUID actor, UUID id, long version) {
        var scope = access.action(actor, "revenue:delete");
        var entry = lockForWrite(actor,id);
        requireSourceScope(scope, sourceOf(entry));
        if (entry.version() != version) throw conflict();
        return entry;
    }

    private void deleteChecked(UUID actor, Entry entry) {
        mapper.delete(entry.id(), Instant.now(clock));
        if (entry.recognition() != null) sync.syncByRefs(actor, List.of(syncKey(mapper.syncRef(entry.id()))));
        audit.record(actor, "REVENUE_ENTRY", entry.id(), "REVENUE_ENTRY_DELETED", Map.of("version", entry.version()));
    }

    public record Approver(UUID id, String displayName) {}

    @Transactional(readOnly = true)
    public List<Approver> approvers(UUID actor, UUID id) {
        return approvers(actor, id, null);
    }

    @Transactional(readOnly = true)
    public List<Approver> approvers(UUID actor, UUID id, Long version) {
        var entry = require(actor, id, false);
        requireRecognitionScope(actor, entry);
        if (version != null && !com.pluto.ndi.shared.approval.ApprovalWorkflow.sameVersion(entry.version(), version)) throw conflict();
        return candidates(actor, sourceOf(entry));
    }

    private void requireRecognitionScope(UUID actor, Entry entry) {
        requireRecognitionInitiator(actor, sourceOf(entry));
        if (!Revenue.REVIEWED_CATEGORIES.contains(entry.source().getOrDefault(Revenue.CATEGORY_FIELD, ""))
                || entry.pendingRequestId() != null)
            throw RevenueAccessService.forbidden();
    }

    public Entry recognize(UUID actor, UUID id, long version, Recognition input, UUID approver) {
        var e = lockForWrite(actor,id);
        com.pluto.ndi.shared.approval.ApprovalWorkflow.requireNoPending(
                e.pendingRequestId() != null, RevenueService::conflict);
        requireRecognitionScope(actor, e);
        if (!com.pluto.ndi.shared.approval.ApprovalWorkflow.sameVersion(e.version(), version))
            throw conflict();
        var value = fields.recognition(input);
        sourceChanges.requireAttribution(sourceOf(e), value);
        var at = Instant.now(clock);
        if (directRecognition(actor, sourceOf(e))) {
            apply(actor, e, value, null, at);
            mapper.bump(id, at);
            return require(actor, id, false);
        }
        var snapshot = approvalPolicies.resolvePolicySnapshot(actor, ApprovalOperationType.REVENUE_RECOGNITION);
        var effectiveApprover = resolveApprover(actor, approver, snapshot, sourceOf(e));
        UUID request = UUID.randomUUID();
        mapper.submit(request, e, actor, effectiveApprover, value, approvalPolicies.toJson(snapshot), at);
        notifySubmitted(effectiveApprover, snapshot, id, request, at);
        audit.record(actor, "REVENUE_REQUEST", request, "REVENUE_SUBMITTED",
                Map.of("entryId", id, "proposed", value, "approverId", effectiveApprover));
        mapper.bump(id, at);
        return require(actor, id, false);
    }

    private void apply(UUID actor, Entry e, Recognition value, UUID request, Instant at) {
        sourceChanges.requireAttribution(sourceOf(e), value);
        mapper.recognize(e, value, actor, request, at);
        sync.syncByRefs(actor, List.of(syncKey(mapper.syncRef(e.id()))));
        var change = new LinkedHashMap<String, Object>();
        change.put("before", e.recognition());
        change.put("after", value);
        change.put("entryId", e.id());
        if (request == null) audit.record(actor, "REVENUE_ENTRY", e.id(), "REVENUE_RECOGNIZED", change);
    }

    public void decideWorkflow(UUID actor, UUID id, String decision, String opinion) {
        var current = request(id, false);
        decide(actor, id, current.baseVersion(), current.version(), decision, opinion);
    }

    public Entry decide(
            UUID actor,
            UUID requestId,
            long entryVersion,
            long requestVersion,
            String decision,
            String opinion) {
        var initial = request(requestId, false);
        var keys=new java.util.ArrayList<FormalRevenueSyncService.SyncRefKey>();
        keys.add(syncKey(mapper.syncRef(initial.entryId())));
        if (initial.proposedSource()!=null) {
            var proposed=initial.proposedSource();
            var ref=com.pluto.ndi.formal.dto.RevenueReference.of(proposed.get("合同编号"),proposed.get("业务号码/项目编号"));
            keys.add(new FormalRevenueSyncService.SyncRefKey("CONTRACT",ref.candidate()));
        }
        sync.lockReferences(keys);
        var e = mapper.findUnscoped(initial.entryId(), true)
                .orElseThrow(() -> new BusinessException(RevenueError.notFound()));
        var r = request(requestId, true);
        var policyJson = mapper.requestPolicyJson(requestId);
        if (decision.equals("WITHDRAWN")) {
            if (!r.initiatorId().equals(actor)) throw RevenueAccessService.forbidden();
            requireSourceScope(access.action(actor, EDIT_PERMISSION), sourceOf(e));
        } else {
            if (!canApproveRequest(actor, e, r, policyJson)) {
                throw RevenueAccessService.forbidden();
            }
        }
        com.pluto.ndi.shared.approval.ApprovalWorkflow.requirePending(
                r.status(), RevenueService::conflict);
        if (e.version() != entryVersion
                || r.version() != requestVersion
                || r.baseVersion() != e.version()) throw conflict();
        if (!Set.of("APPROVED", "REJECTED", "WITHDRAWN").contains(decision))
            throw invalid("审批动作无效");
        String text = Objects.toString(opinion, "").strip();
        if (text.length() > 2000) throw invalid("审核意见不能超过2000字");
        if (decision.equals("WITHDRAWN")) {
            if (!r.initiatorId().equals(actor)) throw RevenueAccessService.forbidden();
        } else {
            if (!"SOURCE_CHANGE".equals(r.requestType())
                    && !Revenue.REVIEWED_CATEGORIES.contains(e.source().getOrDefault(Revenue.CATEGORY_FIELD, "")))
                throw RevenueAccessService.forbidden();
            com.pluto.ndi.shared.approval.ApprovalWorkflow.requireOpinion(
                    !decision.equals("REJECTED"), text, () -> invalid("驳回必须填写审核意见"));
            if (decision.equals("APPROVED") && "SOURCE_CHANGE".equals(r.requestType())) sourceChanges.approve(actor,e,r);
            else if (decision.equals("APPROVED"))
                apply(
                        actor,
                        e,
                        validatedProposal(r, e),
                        r.id(),
                        Instant.now(clock));
        }
        var at = Instant.now(clock);
        mapper.finish(r.id(), decision, decision.equals("WITHDRAWN") ? null : actor, text, at);
        mapper.bump(e.id(), at);
        UUID recipient = decision.equals("WITHDRAWN") ? r.approverId() : r.initiatorId();
        mapper.notify(
                recipient,
                e.id(),
                r.id(),
                decision,
                ("SOURCE_CHANGE".equals(r.requestType()) ? "计收来源修改申请" : "计收认定申请")
                        + switch (decision) {
                            case "APPROVED" -> "已通过";
                            case "REJECTED" -> "已驳回";
                            default -> "已撤销";
                        },
                at);
        audit.record(
                actor,
                "REVENUE_REQUEST",
                r.id(),
                "REVENUE_" + decision,
                Map.of("entryId", e.id(), "kind", r.requestType(), "opinion", text));
        var view = access.optional(actor, "revenue:view").orElse(null);
        if (view != null && mapper.canWriteSource(view, sourceOf(e))) {
            return mapper.find(e.id(), view, access.optional(actor, EDIT_PERMISSION).orElse(null), false)
                    .orElseThrow(() -> new BusinessException(RevenueError.notFound()));
        }
        return mapper.findUnscoped(e.id(), false)
                .orElseThrow(() -> new BusinessException(RevenueError.notFound()));
    }

    private boolean canApproveRequest(UUID actor, Entry entry, Request request, String policyJson) {
        var snapshot = approvalPolicies.fromJson(policyJson);
        if (snapshot == null || snapshot.isEmpty()) {
            return actor.equals(request.approverId()) && identities.findProjectUser(actor).isPresent();
        }
        var targetProvince = sourceChanges.assignedProvince(sourceOf(entry)).orElse(null);
        if (snapshot.targetType() == ApproverTargetType.ACCOUNT) {
            return approvalPolicies.canApprove(
                    actor, ApprovalOperationType.REVENUE_RECOGNITION, snapshot, targetProvince, null,
                    request.initiatorId());
        }
        return actor.equals(request.approverId())
                && approvalPolicies.canApprove(
                        actor, ApprovalOperationType.REVENUE_RECOGNITION, snapshot, targetProvince, null,
                        request.initiatorId());
    }

    private boolean canApprovePendingRow(UUID actor, RevenueMapper.PendingRow row) {
        var snapshot = approvalPolicies.fromJson(row.approverPolicyJson());
        if (snapshot == null || snapshot.isEmpty()) {
            return actor.equals(row.request().approverId()) && identities.findProjectUser(actor).isPresent();
        }
        if (snapshot.targetType() == ApproverTargetType.ACCOUNT) {
            return approvalPolicies.canApprove(
                    actor, ApprovalOperationType.REVENUE_RECOGNITION, snapshot,
                    row.effectiveProvinceId(), null, row.request().initiatorId());
        }
        return actor.equals(row.request().approverId())
                && approvalPolicies.canApprove(
                        actor, ApprovalOperationType.REVENUE_RECOGNITION, snapshot,
                        row.effectiveProvinceId(), null, row.request().initiatorId());
    }

    private Recognition validatedProposal(Request request, Entry entry) {
        requireRecognitionInitiator(request.initiatorId(), sourceOf(entry));
        return mapper.importedRequest(request.id())
                ? fields.importRecognition(request.proposed(), false) : fields.recognition(request.proposed());
    }

    private Request request(UUID id, boolean lock) {
        try {
            return mapper.request(id, lock);
        } catch (NoSuchElementException e) {
            throw new BusinessException(RevenueError.notFound());
        }
    }

    @Transactional(readOnly = true)
    public List<Request> requests(UUID actor, UUID id) {
        require(actor, id, false);
        return mapper.requests(id);
    }

    @Transactional(readOnly = true)
    public Page<Request> requestPage(UUID actor, String view, int page, int size) {
        if (!Set.of("mine", "history").contains(view)
                || page < 0
                || page > 100000
                || size < 1
                || size > 100) throw invalid("审批查询条件无效");
        return mapper.requestPage(access.action(actor, "approvals:view"), view, page, size);
    }

    @Transactional(readOnly = true)
    public List<History> history(UUID actor, UUID id) {
        require(actor, id, false);
        return mapper.history(id);
    }

    @Transactional(readOnly = true)
    public List<Request> pending(UUID actor) {
        access.action(actor, "approvals:view");
        return mapper.allPendingRequests().stream()
                .filter(row -> canApprovePendingRow(actor, row))
                .map(RevenueMapper.PendingRow::request)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<Notice> notices(UUID actor) {
        return mapper.notices(access.action(actor, "notifications:view"));
    }

    @Transactional(readOnly = true)
    public WorkflowCounts workflowCounts(UUID actor) {
        var counts = counts(actor);
        return new WorkflowCounts(counts.unread(), counts.pending());
    }

    public record WorkflowCounts(long unread, long pending) {}

    @Transactional(readOnly = true)
    public RevenueMapper.Counts counts(UUID actor) {
        long unread = access.optional(actor, "notifications:view")
                .map(mapper::unreadCount).orElse(0L);
        long pending = access.optional(actor, "approvals:view")
                .map(ignored -> mapper.allPendingRequests().stream()
                        .filter(row -> canApprovePendingRow(actor, row))
                        .count())
                .orElse(0L);
        return new RevenueMapper.Counts(unread, pending);
    }

    @Transactional(readOnly = true)
    public List<Notice> workflowNotices(UUID actor, UUID notice) {
        return access.optional(actor, "notifications:view")
                .map(rights -> mapper.notices(rights, Integer.MAX_VALUE, notice)).orElse(List.of());
    }

    public void read(UUID actor, UUID notice) {
        if (mapper.read(access.action(actor, "notifications:view"), notice, Instant.now(clock)) > 0)
            audit.record(actor, "REVENUE_NOTIFICATION", notice, "MARK_READ", Map.of());
    }

    private static BusinessException invalid(String text) {
        return RevenueFields.invalid(text);
    }

    private static BusinessException conflict() {
        return new BusinessException(RevenueError.conflict());
    }
}
