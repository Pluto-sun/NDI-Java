package com.pluto.ndi.identity.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.domain.AccountRole;
import com.pluto.ndi.identity.domain.ApprovalPolicyError;
import com.pluto.ndi.identity.dto.ApprovalMode;
import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.identity.dto.ApprovalPolicySaveRequest;
import com.pluto.ndi.identity.dto.ApprovalPolicySnapshot;
import com.pluto.ndi.identity.dto.ApproverPolicySnapshot;
import com.pluto.ndi.identity.dto.ApproverTargetType;
import com.pluto.ndi.identity.dto.RolePermissionChange;
import com.pluto.ndi.identity.mapper.ApprovalPolicyMapper;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** 统一审批策略核心服务：提供配置读写与全站审批免审/审批人判定唯一入口。 */
@Service
@Transactional(readOnly = true)
public class ApprovalPolicyService {

    private static final String SYSTEM_ADMIN_CODE = AccountRole.SYSTEM_ADMIN.name();
    private static final Map<String, AccountRole> ROLE_BY_CODE = Arrays.stream(AccountRole.values())
            .collect(java.util.stream.Collectors.toUnmodifiableMap(AccountRole::name, role -> role));

    public static String roleLabel(String code) {
        var role = ROLE_BY_CODE.get(code);
        return role == null ? code : role.label();
    }

    private final ApprovalPolicyMapper mapper;
    private final IdentityDirectory identities;
    private final AuditWriter audit;
    private final Clock clock;
    private final ObjectMapper json;

    public ApprovalPolicyService(
            ApprovalPolicyMapper mapper,
            IdentityDirectory identities,
            AuditWriter audit,
            Clock clock,
            ObjectMapper json) {
        this.mapper = mapper;
        this.identities = identities;
        this.audit = audit;
        this.clock = clock;
        this.json = json;
    }

    public ApprovalPolicySnapshot getSnapshot(UUID actor) {
        requireAdministrator(actor);
        return buildSnapshot();
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ApprovalPolicySnapshot savePolicies(UUID actor, ApprovalPolicySaveRequest request) {
        requireAdministrator(actor);
        if (request == null || request.version() == null || request.rules() == null) {
            throw new BusinessException(ApprovalPolicyError.INVALID_RULES);
        }
        long current = mapper.lockVersion();
        if (current != request.version() || current == RolePermissionChange.MAX_VERSION) {
            throw new BusinessException(ApprovalPolicyError.VERSION_CONFLICT);
        }
        var normalized = validateAndNormalize(request.rules());
        var beforeRules = assembleRules(mapper.findAllRules(), mapper.findAllTargets());
        mapper.replaceAll(normalized, actor, clock.instant());
        audit.record(
                actor,
                "APPROVAL_POLICY_CONFIG",
                null,
                "SAVED",
                buildAuditDetail(current, current + 1, beforeRules, normalized));
        return buildSnapshot();
    }

    /** 判定发起人执行指定业务操作是否免审直通（SYSTEM_ADMIN 永远兜底 true；多角色任一 EXEMPT 则 true）。 */
    public boolean isExempt(UUID actor, ApprovalOperationType operationType) {
        if (actor == null || operationType == null) {
            return false;
        }
        var user = identities.findProjectUser(actor).orElse(null);
        if (user == null) {
            return false;
        }
        if (user.roleCodes().contains(SYSTEM_ADMIN_CODE)) {
            return true;
        }
        var userRoles = Set.copyOf(user.roleCodes());
        return mapper.findRulesByOperation(operationType.name()).stream()
                .filter(rule -> userRoles.contains(rule.initiatorRoleCode()))
                .anyMatch(rule -> ApprovalMode.EXEMPT.name().equals(rule.mode()));
    }

    public record MergeLocation(UUID province, UUID city) {}

    /** 合并只使用拥有编辑权且能独立覆盖整批的发起角色。空 Optional 表示免审。 */
    public java.util.Optional<ApproverPolicySnapshot> formalMergePolicy(UUID actor,
            List<MergeLocation> locations) {
        var user=identities.findProjectUser(actor).orElseThrow(RolePermissionService::forbidden);
        var roles=new HashSet<>(identities.grantingRoleCodes(actor,"projects.merges:edit"));
        roles.retainAll(user.roleCodes());
        roles.removeIf(code -> locations.stream().anyMatch(location ->
                !coversScope(ROLE_BY_CODE.get(code),user,location.province(),location.city())));
        if (roles.contains(SYSTEM_ADMIN_CODE)) return java.util.Optional.empty();
        var operation=ApprovalOperationType.FORMAL_PROJECT.name();
        var rules=mapper.findRulesByOperation(operation).stream()
                .filter(rule->roles.contains(rule.initiatorRoleCode())).toList();
        if (rules.stream().anyMatch(rule->ApprovalMode.EXEMPT.name().equals(rule.mode())))
            return java.util.Optional.empty();
        var snapshot=mergeTargets(rules.stream().map(ApprovalPolicyMapper.RuleRow::initiatorRoleCode)
                .collect(java.util.stream.Collectors.toSet()),mapper.findTargetsByOperation(operation));
        if (snapshot.isEmpty()) throw RolePermissionService.forbidden();
        return java.util.Optional.of(snapshot);
    }

    /** 为新提交审批单冻结当时策略快照（免审返回空快照；多角色非免审时合并匹配目标）。 */
    public ApproverPolicySnapshot resolvePolicySnapshot(UUID actor, ApprovalOperationType operationType) {
        if (actor == null || operationType == null) {
            return ApproverPolicySnapshot.empty();
        }
        var user = identities.findProjectUser(actor).orElse(null);
        if (user == null || user.roleCodes().contains(SYSTEM_ADMIN_CODE)) {
            return ApproverPolicySnapshot.empty();
        }
        var userRoles = Set.copyOf(user.roleCodes());
        var rules = mapper.findRulesByOperation(operationType.name()).stream()
                .filter(rule -> userRoles.contains(rule.initiatorRoleCode()))
                .toList();
        if (rules.isEmpty()
                || rules.stream().anyMatch(rule -> ApprovalMode.EXEMPT.name().equals(rule.mode()))) {
            return ApproverPolicySnapshot.empty();
        }
        var targets = mapper.findTargetsByOperation(operationType.name());
        return mergeTargets(userRoles, targets);
    }

    /**
     * 判定 actor 是否有权审批指定业务操作单据。
     * ACCOUNT 模式直接匹配 accountIds 跨组织 Scope 生效（多账号或签）；
     * ROLE 模式叠加角色对应的组织 Scope；
     * AGENT_REVIEW 强制禁止提交人自审。
     */
    public boolean canApprove(
            UUID actor,
            ApprovalOperationType operationType,
            ApproverPolicySnapshot snapshotOrNull,
            UUID targetProvinceId,
            UUID targetCityId,
            UUID submittedByUserId) {
        return reviewer(actor, operationType).canApprove(snapshotOrNull, targetProvinceId, targetCityId, submittedByUserId);
    }

    @FunctionalInterface
    public interface Reviewer {
        boolean canApprove(ApproverPolicySnapshot snapshot, UUID province, UUID city, UUID submitter);
    }

    /** 仅供单次列表查询或审批事务复用，避免逐行重复查询同一审批人的角色与组织范围。 */
    public Reviewer reviewer(UUID actor, ApprovalOperationType operationType) {
        var user = actor == null ? null : identities.findProjectUser(actor).orElse(null);
        if (user == null || operationType == null) return (snapshot, province, city, submitter) -> false;
        var legacy = new HashMap<UUID, ApproverPolicySnapshot>();
        return (snapshot, province, city, submitter) -> {
            var effective = snapshot != null ? snapshot : legacy.computeIfAbsent(submitter,
                    id -> resolveFallbackSnapshot(operationType, id));
            return matches(user, operationType, effective, province, city, submitter);
        };
    }

    private boolean matches(ProjectUser user, ApprovalOperationType operationType, ApproverPolicySnapshot effective,
                            UUID targetProvinceId, UUID targetCityId, UUID submittedByUserId) {
        var actor = user.id();
        if (operationType == ApprovalOperationType.AGENT_REVIEW
                && submittedByUserId != null
                && submittedByUserId.equals(actor)) {
            return false;
        }
        if (effective == null || effective.isEmpty()) {
            return false;
        }
        if (effective.accountIds().contains(actor)) {
            return true;
        }
        if (effective.roleCodes().isEmpty()) {
            return false;
        }
        var allowedRoles = Set.copyOf(effective.roleCodes());
        for (String roleCode : user.roleCodes()) {
            if (!allowedRoles.contains(roleCode)) {
                continue;
            }
            var role = ROLE_BY_CODE.get(roleCode);
            if (role != null && coversScope(role, user, targetProvinceId, targetCityId)) {
                return true;
            }
        }
        return false;
    }

    /** 查询指定业务操作与目标组织范围下的候选审批人列表（供商机/计收审批选人复用）。 */
    public List<ProjectUser> listCandidateApprovers(
            ApprovalOperationType operationType,
            UUID initiatorActor,
            UUID targetProvinceId,
            UUID targetCityId) {
        if (operationType == null || initiatorActor == null) {
            return List.of();
        }
        return listCandidateApprovers(operationType, initiatorActor, targetProvinceId, targetCityId,
                resolvePolicySnapshot(initiatorActor, operationType));
    }

    public List<ProjectUser> listCandidateApprovers(
            ApprovalOperationType operationType, UUID initiatorActor, UUID targetProvinceId, UUID targetCityId,
            ApproverPolicySnapshot snapshot) {
        if (snapshot.isEmpty()) {
            return List.of();
        }
        return identities.findEnabledProjectUsers().stream()
                .filter(candidate -> matches(
                        candidate,
                        operationType,
                        snapshot,
                        targetProvinceId,
                        targetCityId,
                        initiatorActor))
                .toList();
    }

    public String toJson(ApproverPolicySnapshot snapshot) {
        if (snapshot == null) {
            return null;
        }
        try {
            return json.writeValueAsString(snapshot);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("审批策略快照序列化失败", e);
        }
    }

    public ApproverPolicySnapshot fromJson(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return json.readValue(raw, ApproverPolicySnapshot.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("审批策略快照反序列化失败", e);
        }
    }

    private ApproverPolicySnapshot resolveFallbackSnapshot(
            ApprovalOperationType operationType, UUID submittedByUserId) {
        if (submittedByUserId != null) {
            var fromInitiator = resolvePolicySnapshot(submittedByUserId, operationType);
            if (!fromInitiator.isEmpty()) {
                return fromInitiator;
            }
        }
        var requiredRoles = mapper.findRulesByOperation(operationType.name()).stream()
                .filter(r -> ApprovalMode.REQUIRED.name().equals(r.mode()))
                .map(ApprovalPolicyMapper.RuleRow::initiatorRoleCode)
                .collect(java.util.stream.Collectors.toSet());
        return mergeTargets(requiredRoles, mapper.findTargetsByOperation(operationType.name()));
    }

    private ApproverPolicySnapshot mergeTargets(
            Set<String> matchedInitiatorRoles, List<ApprovalPolicyMapper.TargetRow> targets) {
        var roleCodes = new TreeSet<String>();
        var accountIds = new LinkedHashSet<UUID>();
        for (var target : targets) {
            if (!matchedInitiatorRoles.contains(target.initiatorRoleCode())) {
                continue;
            }
            if (ApproverTargetType.ROLE.name().equals(target.targetType()) && target.targetRoleCode() != null) {
                roleCodes.add(target.targetRoleCode());
            } else if (ApproverTargetType.ACCOUNT.name().equals(target.targetType()) && target.targetAccountId() != null) {
                accountIds.add(target.targetAccountId());
            }
        }
        if (roleCodes.isEmpty() && accountIds.isEmpty()) {
            return ApproverPolicySnapshot.empty();
        }
        ApproverTargetType type = accountIds.isEmpty() ? ApproverTargetType.ROLE : ApproverTargetType.ACCOUNT;
        return new ApproverPolicySnapshot(type, List.copyOf(roleCodes), List.copyOf(accountIds));
    }

    private boolean coversScope(
            AccountRole role, ProjectUser user, UUID targetProvinceId, UUID targetCityId) {
        return switch (role.scope()) {
            case NATIONAL -> true;
            case REVIEWER -> targetProvinceId == null || user.reviewerProvinceIds().contains(targetProvinceId);
            case PROVINCE -> targetProvinceId == null || targetProvinceId.equals(user.provinceId());
            case CITY -> targetProvinceId == null
                    || (targetProvinceId.equals(user.provinceId())
                    && (targetCityId == null || targetCityId.equals(user.cityId())));
        };
    }

    private ApprovalPolicySnapshot buildSnapshot() {
        var header = mapper.header();
        var roles = orderedRoles();
        var accounts = buildAccounts();
        var rules = assembleRules(mapper.findAllRules(), mapper.findAllTargets());
        return new ApprovalPolicySnapshot(
                header.version(),
                header.updatedAt(),
                header.updatedBy(),
                roles,
                accounts,
                rules);
    }

    private List<ApprovalPolicySnapshot.RoleOption> orderedRoles() {
        return Arrays.stream(AccountRole.values())
                .sorted(Comparator.comparing((AccountRole r) -> r == AccountRole.SYSTEM_ADMIN).reversed())
                .map(role -> new ApprovalPolicySnapshot.RoleOption(
                        role.name(),
                        role.label(),
                        role.scope().name(),
                        role == AccountRole.SYSTEM_ADMIN))
                .toList();
    }

    private List<ApprovalPolicySnapshot.AccountOption> buildAccounts() {
        var accountRows = mapper.listAccounts();
        var userRoles = mapper.findAllUserRoles();
        var result = new ArrayList<ApprovalPolicySnapshot.AccountOption>(accountRows.size());
        for (var row : accountRows) {
            var labels = userRoles.getOrDefault(row.id(), List.of()).stream()
                    .map(code -> ROLE_BY_CODE.containsKey(code) ? ROLE_BY_CODE.get(code).label() : code)
                    .toList();
            result.add(new ApprovalPolicySnapshot.AccountOption(
                    row.id(),
                    row.loginName(),
                    row.displayName(),
                    formatOrgName(row.provinceName(), row.cityName()),
                    labels,
                    row.enabled()));
        }
        return result;
    }

    private String formatOrgName(String provinceName, String cityName) {
        if (provinceName != null && !provinceName.isBlank()) {
            if (cityName != null && !cityName.isBlank()) {
                return provinceName + " / " + cityName;
            }
            return provinceName;
        }
        return "集团";
    }

    private List<ApprovalPolicySnapshot.Rule> assembleRules(
            List<ApprovalPolicyMapper.RuleRow> ruleRows,
            List<ApprovalPolicyMapper.TargetRow> targetRows) {
        record Key(String op, String role) {}
        var ruleMap = new HashMap<Key, ApprovalPolicyMapper.RuleRow>();
        for (var r : ruleRows) {
            ruleMap.put(new Key(r.operationType(), r.initiatorRoleCode()), r);
        }
        var roleTargets = new HashMap<Key, List<String>>();
        var accountTargets = new HashMap<Key, List<UUID>>();
        for (var t : targetRows) {
            var key = new Key(t.operationType(), t.initiatorRoleCode());
            if (ApproverTargetType.ROLE.name().equals(t.targetType()) && t.targetRoleCode() != null) {
                roleTargets.computeIfAbsent(key, ignored -> new ArrayList<>()).add(t.targetRoleCode());
            } else if (ApproverTargetType.ACCOUNT.name().equals(t.targetType()) && t.targetAccountId() != null) {
                accountTargets.computeIfAbsent(key, ignored -> new ArrayList<>()).add(t.targetAccountId());
            }
        }
        var roles = orderedRoles();
        var result = new ArrayList<ApprovalPolicySnapshot.Rule>(ApprovalOperationType.values().length * roles.size());
        for (var op : ApprovalOperationType.values()) {
            for (var role : roles) {
                var key = new Key(op.name(), role.code());
                var row = ruleMap.get(key);
                if (row == null) {
                    continue;
                }
                var mode = ApprovalMode.valueOf(row.mode());
                var targetType = row.targetType() == null ? null : ApproverTargetType.valueOf(row.targetType());
                result.add(new ApprovalPolicySnapshot.Rule(
                        op,
                        role.code(),
                        mode,
                        targetType,
                        List.copyOf(roleTargets.getOrDefault(key, List.of())),
                        List.copyOf(accountTargets.getOrDefault(key, List.of()))));
            }
        }
        return result;
    }

    private List<ApprovalPolicySnapshot.Rule> validateAndNormalize(
            List<ApprovalPolicySaveRequest.RuleInput> inputs) {
        int expectedCount = ApprovalOperationType.values().length * AccountRole.values().length;
        if (inputs.size() != expectedCount) {
            throw new BusinessException(ApprovalPolicyError.INVALID_RULES);
        }
        record Key(ApprovalOperationType op, String role) {}
        var seen = new HashSet<Key>();
        var allAccountIds = new LinkedHashSet<UUID>();
        var normalizedMap = new HashMap<Key, ApprovalPolicySnapshot.Rule>();

        for (var input : inputs) {
            if (input == null
                    || input.operationType() == null
                    || input.initiatorRoleCode() == null
                    || !ROLE_BY_CODE.containsKey(input.initiatorRoleCode())
                    || input.mode() == null) {
                throw new BusinessException(ApprovalPolicyError.INVALID_RULES);
            }
            var key = new Key(input.operationType(), input.initiatorRoleCode());
            if (!seen.add(key)) {
                throw new BusinessException(ApprovalPolicyError.INVALID_RULES);
            }
            if (SYSTEM_ADMIN_CODE.equals(input.initiatorRoleCode()) && input.mode() != ApprovalMode.EXEMPT) {
                throw new BusinessException(ApprovalPolicyError.SYSTEM_ADMIN_LOCKED);
            }
            if (input.mode() == ApprovalMode.EXEMPT) {
                normalizedMap.put(key, new ApprovalPolicySnapshot.Rule(
                        input.operationType(),
                        input.initiatorRoleCode(),
                        ApprovalMode.EXEMPT,
                        null,
                        List.of(),
                        List.of()));
                continue;
            }
            if (input.targetType() == null) {
                throw new BusinessException(ApprovalPolicyError.TARGET_REQUIRED);
            }
            if (input.targetType() == ApproverTargetType.ROLE) {
                var rawRoles = input.targetRoleCodes() == null ? List.<String>of() : input.targetRoleCodes();
                var targetRoles = new TreeSet<String>();
                for (String code : rawRoles) {
                    if (code == null || !ROLE_BY_CODE.containsKey(code)) {
                        throw new BusinessException(ApprovalPolicyError.INVALID_RULES);
                    }
                    targetRoles.add(code);
                }
                if (targetRoles.isEmpty()) {
                    throw new BusinessException(ApprovalPolicyError.TARGET_REQUIRED);
                }
                if (input.targetAccountIds() != null && !input.targetAccountIds().isEmpty()) {
                    throw new BusinessException(ApprovalPolicyError.INVALID_RULES);
                }
                normalizedMap.put(key, new ApprovalPolicySnapshot.Rule(
                        input.operationType(),
                        input.initiatorRoleCode(),
                        ApprovalMode.REQUIRED,
                        ApproverTargetType.ROLE,
                        List.copyOf(targetRoles),
                        List.of()));
            } else {
                var rawAccounts = input.targetAccountIds() == null ? List.<UUID>of() : input.targetAccountIds();
                var targetAccounts = new LinkedHashSet<UUID>();
                for (UUID accountId : rawAccounts) {
                    if (accountId == null) {
                        throw new BusinessException(ApprovalPolicyError.INVALID_RULES);
                    }
                    targetAccounts.add(accountId);
                }
                if (targetAccounts.isEmpty()) {
                    throw new BusinessException(ApprovalPolicyError.TARGET_REQUIRED);
                }
                if (input.targetRoleCodes() != null && !input.targetRoleCodes().isEmpty()) {
                    throw new BusinessException(ApprovalPolicyError.INVALID_RULES);
                }
                allAccountIds.addAll(targetAccounts);
                normalizedMap.put(key, new ApprovalPolicySnapshot.Rule(
                        input.operationType(),
                        input.initiatorRoleCode(),
                        ApprovalMode.REQUIRED,
                        ApproverTargetType.ACCOUNT,
                        List.of(),
                        List.copyOf(targetAccounts)));
            }
        }

        if (!allAccountIds.isEmpty()) {
            var states = mapper.findAccountEnabledStates(allAccountIds);
            for (UUID accountId : allAccountIds) {
                Boolean enabled = states.get(accountId);
                if (enabled == null) {
                    throw new BusinessException(ApprovalPolicyError.ACCOUNT_NOT_FOUND);
                }
                if (!enabled) {
                    throw new BusinessException(ApprovalPolicyError.ACCOUNT_DISABLED);
                }
            }
        }

        var ordered = new ArrayList<ApprovalPolicySnapshot.Rule>(expectedCount);
        var roles = orderedRoles();
        for (var op : ApprovalOperationType.values()) {
            for (var role : roles) {
                var rule = normalizedMap.get(new Key(op, role.code()));
                if (rule == null) {
                    throw new BusinessException(ApprovalPolicyError.INVALID_RULES);
                }
                ordered.add(rule);
            }
        }
        return ordered;
    }

    private Map<String, Object> buildAuditDetail(
            long beforeVersion,
            long afterVersion,
            List<ApprovalPolicySnapshot.Rule> beforeRules,
            List<ApprovalPolicySnapshot.Rule> afterRules) {
        record Key(ApprovalOperationType op, String role) {}
        var beforeMap = new HashMap<Key, ApprovalPolicySnapshot.Rule>();
        for (var r : beforeRules) {
            beforeMap.put(new Key(r.operationType(), r.initiatorRoleCode()), r);
        }
        var changes = new ArrayList<Map<String, Object>>();
        for (var after : afterRules) {
            var before = beforeMap.get(new Key(after.operationType(), after.initiatorRoleCode()));
            if (!Objects.equals(before, after)) {
                var entry = new LinkedHashMap<String, Object>();
                entry.put("operationType", after.operationType().name());
                entry.put("initiatorRoleCode", after.initiatorRoleCode());
                entry.put("before", summarizeRule(before));
                entry.put("after", summarizeRule(after));
                changes.add(entry);
            }
        }
        var detail = new LinkedHashMap<String, Object>();
        detail.put("beforeVersion", beforeVersion);
        detail.put("afterVersion", afterVersion);
        detail.put("changedCount", changes.size());
        detail.put("changes", changes);
        return detail;
    }

    private Map<String, Object> summarizeRule(ApprovalPolicySnapshot.Rule rule) {
        if (rule == null) {
            return null;
        }
        var map = new LinkedHashMap<String, Object>();
        map.put("mode", rule.mode().name());
        map.put("targetType", rule.targetType() == null ? null : rule.targetType().name());
        map.put("targetRoleCodes", rule.targetRoleCodes());
        map.put("targetAccountIds", rule.targetAccountIds().stream().map(UUID::toString).toList());
        return map;
    }

    private void requireAdministrator(UUID actor) {
        if (actor == null || !identities.isSystemAdministrator(actor)) {
            throw new BusinessException(ApprovalPolicyError.FORBIDDEN);
        }
    }
}
