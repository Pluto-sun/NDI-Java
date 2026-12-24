package com.pluto.ndi.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.domain.AccountRole;
import com.pluto.ndi.identity.dto.ApprovalMode;
import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.identity.dto.ApprovalPolicySaveRequest;
import com.pluto.ndi.identity.dto.ApproverPolicySnapshot;
import com.pluto.ndi.identity.dto.ApproverTargetType;
import com.pluto.ndi.identity.mapper.ApprovalPolicyMapper;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ApprovalPolicyServiceTest {

    private ApprovalPolicyMapper mapper;
    private IdentityDirectory identities;
    private AuditWriter audit;
    private ApprovalPolicyService service;

    private final UUID adminId = UUID.randomUUID();
    private final UUID provinceA = UUID.randomUUID();
    private final UUID provinceB = UUID.randomUUID();
    private final UUID cityA1 = UUID.randomUUID();
    private final UUID cityA2 = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        mapper = mock(ApprovalPolicyMapper.class);
        identities = mock(IdentityDirectory.class);
        audit = mock(AuditWriter.class);
        Clock clock = Clock.fixed(Instant.parse("2026-12-24T10:00:00Z"), ZoneOffset.UTC);
        service = new ApprovalPolicyService(mapper, identities, audit, clock, new ObjectMapper());
        when(identities.isSystemAdministrator(adminId)).thenReturn(true);
    }

    @Test
    void systemAdminIsAlwaysExemptEvenWithoutRules() {
        when(identities.findProjectUser(adminId)).thenReturn(Optional.of(
                new ProjectUser(adminId, "管理员", null, null, List.of("SYSTEM_ADMIN"))));

        for (var op : ApprovalOperationType.values()) {
            assertThat(service.isExempt(adminId, op)).isTrue();
            assertThat(service.resolvePolicySnapshot(adminId, op).isEmpty()).isTrue();
        }
    }

    @Test
    void multiRoleUserAppliesWidestExemptPolicyOrMergesTargets() {
        UUID userId = UUID.randomUUID();
        when(identities.findProjectUser(userId)).thenReturn(Optional.of(
                new ProjectUser(userId, "省分双角色", provinceA, null,
                        List.of("PROVINCE_REPORTER", "PROVINCE_DIGITAL_LEADER"))));

        when(mapper.findRulesByOperation("REVENUE_RECOGNITION")).thenReturn(List.of(
                new ApprovalPolicyMapper.RuleRow("REVENUE_RECOGNITION", "PROVINCE_REPORTER", "REQUIRED", "ROLE"),
                new ApprovalPolicyMapper.RuleRow("REVENUE_RECOGNITION", "PROVINCE_DIGITAL_LEADER", "EXEMPT", null)));
        assertThat(service.isExempt(userId, ApprovalOperationType.REVENUE_RECOGNITION)).isTrue();
        assertThat(service.resolvePolicySnapshot(userId, ApprovalOperationType.REVENUE_RECOGNITION).isEmpty()).isTrue();

        UUID specificApprover = UUID.randomUUID();
        when(mapper.findRulesByOperation("PROJECT_STAGE")).thenReturn(List.of(
                new ApprovalPolicyMapper.RuleRow("PROJECT_STAGE", "PROVINCE_REPORTER", "REQUIRED", "ROLE"),
                new ApprovalPolicyMapper.RuleRow("PROJECT_STAGE", "PROVINCE_DIGITAL_LEADER", "REQUIRED", "ACCOUNT")));
        when(mapper.findTargetsByOperation("PROJECT_STAGE")).thenReturn(List.of(
                new ApprovalPolicyMapper.TargetRow("PROJECT_STAGE", "PROVINCE_REPORTER", "ROLE", "INTERFACE_REVIEWER", null),
                new ApprovalPolicyMapper.TargetRow("PROJECT_STAGE", "PROVINCE_DIGITAL_LEADER", "ACCOUNT", null, specificApprover)));

        assertThat(service.isExempt(userId, ApprovalOperationType.PROJECT_STAGE)).isFalse();
        var snapshot = service.resolvePolicySnapshot(userId, ApprovalOperationType.PROJECT_STAGE);
        assertThat(snapshot.roleCodes()).containsExactly("INTERFACE_REVIEWER");
        assertThat(snapshot.accountIds()).containsExactly(specificApprover);
    }

    @Test
    void accountModeSupportsMultiAccountOrSignAcrossOrgScopes() {
        UUID approver1 = UUID.randomUUID();
        UUID approver2 = UUID.randomUUID();
        UUID outsider = UUID.randomUUID();
        UUID submitter = UUID.randomUUID();
        // approver1 belongs to provinceB, approving a record in provinceA -> cross-scope allowed
        when(identities.findProjectUser(approver1)).thenReturn(Optional.of(
                new ProjectUser(approver1, "跨省审批人1", provinceB, null, List.of("PROVINCE_REPORTER"))));
        when(identities.findProjectUser(approver2)).thenReturn(Optional.of(
                new ProjectUser(approver2, "审批人2", provinceB, null, List.of("CITY_REPORTER"))));
        when(identities.findProjectUser(outsider)).thenReturn(Optional.of(
                new ProjectUser(outsider, "非指定人", provinceA, null, List.of("GROUP_REVIEWER"))));

        var snapshot = new ApproverPolicySnapshot(
                ApproverTargetType.ACCOUNT, List.of(), List.of(approver1, approver2));

        assertThat(service.canApprove(approver1, ApprovalOperationType.PROJECT_STAGE, snapshot, provinceA, cityA1, submitter)).isTrue();
        assertThat(service.canApprove(approver2, ApprovalOperationType.PROJECT_STAGE, snapshot, provinceA, cityA1, submitter)).isTrue();
        assertThat(service.canApprove(outsider, ApprovalOperationType.PROJECT_STAGE, snapshot, provinceA, cityA1, submitter)).isFalse();
    }

    @Test
    void roleModeEnforcesOrgScopeForProvinceCityReviewerAndNational() {
        UUID national = UUID.randomUUID();
        UUID reviewer = UUID.randomUUID();
        UUID provLeaderA = UUID.randomUUID();
        UUID provLeaderB = UUID.randomUUID();
        UUID cityUserA1 = UUID.randomUUID();

        when(identities.findProjectUser(national)).thenReturn(Optional.of(
                new ProjectUser(national, "集团", null, null, List.of("GROUP_REVIEWER"))));
        when(identities.findProjectUser(reviewer)).thenReturn(Optional.of(
                new ProjectUser(reviewer, "接口人", null, null, List.of("INTERFACE_REVIEWER"), List.of(provinceA))));
        when(identities.findProjectUser(provLeaderA)).thenReturn(Optional.of(
                new ProjectUser(provLeaderA, "A省负责人", provinceA, null, List.of("PROVINCE_REPORTER"))));
        when(identities.findProjectUser(provLeaderB)).thenReturn(Optional.of(
                new ProjectUser(provLeaderB, "B省负责人", provinceB, null, List.of("PROVINCE_REPORTER"))));
        when(identities.findProjectUser(cityUserA1)).thenReturn(Optional.of(
                new ProjectUser(cityUserA1, "A1地市", provinceA, cityA1, List.of("CITY_REPORTER"))));

        var nationalSnap = new ApproverPolicySnapshot(ApproverTargetType.ROLE, List.of("GROUP_REVIEWER"), List.of());
        assertThat(service.canApprove(national, ApprovalOperationType.REVENUE_RECOGNITION, nationalSnap, provinceB, null, null)).isTrue();

        var reviewerSnap = new ApproverPolicySnapshot(ApproverTargetType.ROLE, List.of("INTERFACE_REVIEWER"), List.of());
        assertThat(service.canApprove(reviewer, ApprovalOperationType.PROJECT_STAGE, reviewerSnap, provinceA, cityA1, null)).isTrue();
        assertThat(service.canApprove(reviewer, ApprovalOperationType.PROJECT_STAGE, reviewerSnap, provinceB, null, null)).isFalse();

        var provSnap = new ApproverPolicySnapshot(ApproverTargetType.ROLE, List.of("PROVINCE_REPORTER"), List.of());
        assertThat(service.canApprove(provLeaderA, ApprovalOperationType.PROJECT_CITY_CHANGE, provSnap, provinceA, cityA1, null)).isTrue();
        assertThat(service.canApprove(provLeaderB, ApprovalOperationType.PROJECT_CITY_CHANGE, provSnap, provinceA, cityA1, null)).isFalse();

        var citySnap = new ApproverPolicySnapshot(ApproverTargetType.ROLE, List.of("CITY_REPORTER"), List.of());
        assertThat(service.canApprove(cityUserA1, ApprovalOperationType.PROJECT_CITY_CHANGE, citySnap, provinceA, cityA1, null)).isTrue();
        assertThat(service.canApprove(cityUserA1, ApprovalOperationType.PROJECT_CITY_CHANGE, citySnap, provinceA, cityA2, null)).isFalse();
    }

    @Test
    void agentReviewForbidsSelfApprovalEvenWhenMatchedByAccountOrRole() {
        UUID submitter = UUID.randomUUID();
        when(identities.findProjectUser(submitter)).thenReturn(Optional.of(
                new ProjectUser(submitter, "提交人", null, null, List.of("DS_INTELLIGENCE"))));

        var accountSnap = new ApproverPolicySnapshot(ApproverTargetType.ACCOUNT, List.of(), List.of(submitter));
        var roleSnap = new ApproverPolicySnapshot(ApproverTargetType.ROLE, List.of("DS_INTELLIGENCE"), List.of());

        assertThat(service.canApprove(submitter, ApprovalOperationType.AGENT_REVIEW, accountSnap, provinceA, null, submitter)).isFalse();
        assertThat(service.canApprove(submitter, ApprovalOperationType.AGENT_REVIEW, roleSnap, provinceA, null, submitter)).isFalse();
        assertThat(service.canApprove(submitter, ApprovalOperationType.FORMAL_PROJECT, accountSnap, provinceA, null, submitter)).isTrue();
        assertThat(service.canApprove(submitter, ApprovalOperationType.FORMAL_PROJECT, roleSnap, provinceA, null, submitter)).isTrue();
        // Other operations allow self-approval when matched
        assertThat(service.canApprove(submitter, ApprovalOperationType.REVENUE_RECOGNITION, accountSnap, provinceA, null, submitter)).isTrue();
    }

    @Test
    void savePoliciesValidatesPermissionsVersionTargetsAndAccounts() {
        UUID nonAdmin = UUID.randomUUID();
        when(identities.isSystemAdministrator(nonAdmin)).thenReturn(false);
        assertCode(() -> service.savePolicies(nonAdmin, new ApprovalPolicySaveRequest(1L, buildValidRules())),
                "APPROVAL_POLICY_FORBIDDEN");

        when(mapper.lockVersion()).thenReturn(2L);
        assertCode(() -> service.savePolicies(adminId, new ApprovalPolicySaveRequest(1L, buildValidRules())),
                "VERSION_CONFLICT");

        when(mapper.lockVersion()).thenReturn(1L);
        assertCode(() -> service.savePolicies(adminId, new ApprovalPolicySaveRequest(1L, List.of())),
                "APPROVAL_POLICY_INVALID");

        // SYSTEM_ADMIN cannot be REQUIRED
        var adminRequired = buildValidRules();
        replaceRule(adminRequired, new ApprovalPolicySaveRequest.RuleInput(
                ApprovalOperationType.PROJECT_STAGE, "SYSTEM_ADMIN",
                ApprovalMode.REQUIRED, ApproverTargetType.ROLE, List.of("GROUP_REVIEWER"), List.of()));
        assertCode(() -> service.savePolicies(adminId, new ApprovalPolicySaveRequest(1L, adminRequired)),
                "APPROVAL_POLICY_SYSTEM_ADMIN_LOCKED");

        // Empty targets rejected
        var emptyTarget = buildValidRules();
        replaceRule(emptyTarget, new ApprovalPolicySaveRequest.RuleInput(
                ApprovalOperationType.PROJECT_STAGE, "GROUP_REVIEWER",
                ApprovalMode.REQUIRED, ApproverTargetType.ROLE, List.of(), List.of()));
        assertCode(() -> service.savePolicies(adminId, new ApprovalPolicySaveRequest(1L, emptyTarget)),
                "APPROVAL_POLICY_TARGET_REQUIRED");

        // Disabled account rejected with APPROVAL_POLICY_ACCOUNT_DISABLED
        UUID disabledId = UUID.randomUUID();
        var withDisabled = buildValidRules();
        replaceRule(withDisabled, new ApprovalPolicySaveRequest.RuleInput(
                ApprovalOperationType.PROJECT_STAGE, "GROUP_REVIEWER",
                ApprovalMode.REQUIRED, ApproverTargetType.ACCOUNT, List.of(), List.of(disabledId)));
        when(mapper.findAccountEnabledStates(any())).thenReturn(Map.of(disabledId, false));
        assertCode(() -> service.savePolicies(adminId, new ApprovalPolicySaveRequest(1L, withDisabled)),
                "APPROVAL_POLICY_ACCOUNT_DISABLED");

        // Missing account rejected
        UUID missingId = UUID.randomUUID();
        var withMissing = buildValidRules();
        replaceRule(withMissing, new ApprovalPolicySaveRequest.RuleInput(
                ApprovalOperationType.PROJECT_STAGE, "GROUP_REVIEWER",
                ApprovalMode.REQUIRED, ApproverTargetType.ACCOUNT, List.of(), List.of(missingId)));
        when(mapper.findAccountEnabledStates(any())).thenReturn(Map.of());
        assertCode(() -> service.savePolicies(adminId, new ApprovalPolicySaveRequest(1L, withMissing)),
                "APPROVAL_POLICY_ACCOUNT_NOT_FOUND");
    }

    @Test
    void savePoliciesPersistsAndWritesAuditEvent() {
        UUID enabledAccount = UUID.randomUUID();
        var rules = buildValidRules();
        replaceRule(rules, new ApprovalPolicySaveRequest.RuleInput(
                ApprovalOperationType.PROJECT_STAGE, "GROUP_REVIEWER",
                ApprovalMode.REQUIRED, ApproverTargetType.ACCOUNT, List.of(), List.of(enabledAccount)));

        when(mapper.lockVersion()).thenReturn(1L);
        when(mapper.findAccountEnabledStates(any())).thenReturn(Map.of(enabledAccount, true));
        when(mapper.findAllRules()).thenReturn(List.of());
        when(mapper.findAllTargets()).thenReturn(List.of());
        when(mapper.header()).thenReturn(new ApprovalPolicyMapper.Header(
                2L, Instant.parse("2026-12-24T10:00:00Z"), "管理员"));
        when(mapper.listAccounts()).thenReturn(List.of());
        when(mapper.findAllUserRoles()).thenReturn(Map.of());

        var result = service.savePolicies(adminId, new ApprovalPolicySaveRequest(1L, rules));
        assertThat(result.version()).isEqualTo(2L);
        assertThat(result.roles()).hasSize(AccountRole.values().length);
        verify(mapper).replaceAll(anyList(), eq(adminId), any(Instant.class));
        verify(audit).record(eq(adminId), eq("APPROVAL_POLICY_CONFIG"), eq(null), eq("SAVED"), any());
    }

    @Test
    void snapshotJsonRoundTripWorks() {
        UUID accountId = UUID.randomUUID();
        var snap = new ApproverPolicySnapshot(ApproverTargetType.ACCOUNT, List.of("GROUP_REVIEWER"), List.of(accountId));
        String serialized = service.toJson(snap);
        var restored = service.fromJson(serialized);
        assertThat(restored).isEqualTo(snap);
        assertThat(service.fromJson(null)).isNull();
        assertThat(service.fromJson("  ")).isNull();
    }

    private List<ApprovalPolicySaveRequest.RuleInput> buildValidRules() {
        var list = new ArrayList<ApprovalPolicySaveRequest.RuleInput>();
        var orderedRoles = new ArrayList<AccountRole>();
        orderedRoles.add(AccountRole.SYSTEM_ADMIN);
        for (var r : AccountRole.values()) {
            if (r != AccountRole.SYSTEM_ADMIN) {
                orderedRoles.add(r);
            }
        }
        for (var op : ApprovalOperationType.values()) {
            for (var role : orderedRoles) {
                if (role == AccountRole.SYSTEM_ADMIN) {
                    list.add(new ApprovalPolicySaveRequest.RuleInput(
                            op, role.name(), ApprovalMode.EXEMPT, null, List.of(), List.of()));
                } else {
                    list.add(new ApprovalPolicySaveRequest.RuleInput(
                            op, role.name(), ApprovalMode.REQUIRED, ApproverTargetType.ROLE,
                            List.of("GROUP_REVIEWER"), List.of()));
                }
            }
        }
        return list;
    }

    private void replaceRule(
            List<ApprovalPolicySaveRequest.RuleInput> rules,
            ApprovalPolicySaveRequest.RuleInput replacement) {
        for (int i = 0; i < rules.size(); i++) {
            var current = rules.get(i);
            if (current.operationType() == replacement.operationType()
                    && current.initiatorRoleCode().equals(replacement.initiatorRoleCode())) {
                rules.set(i, replacement);
                return;
            }
        }
        throw new IllegalStateException("Rule not found: " + replacement);
    }

    private void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable action, String expectedCode) {
        Throwable thrown = catchThrowable(action);
        assertThat(thrown).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) thrown).errorCode().code()).isEqualTo(expectedCode);
    }
}
