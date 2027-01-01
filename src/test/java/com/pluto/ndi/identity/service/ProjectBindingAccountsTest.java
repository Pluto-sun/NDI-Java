package com.pluto.ndi.identity.service;

import com.pluto.ndi.identity.domain.entity.UserAccountEntity;
import com.pluto.ndi.identity.mapper.ReviewerProvinceMapper;
import com.pluto.ndi.identity.repository.UserAccountRepository;
import com.pluto.ndi.identity.repository.UserRoleAssignment;
import com.pluto.ndi.identity.repository.UserRoleRepository;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.entity.ProjectEntity;
import com.pluto.ndi.projects.repository.ProjectRepository;
import com.pluto.ndi.projects.service.ProjectAccessService;
import com.pluto.ndi.projects.service.ProjectPeopleService;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ProjectBindingAccountsTest {
    private final UUID province = UUID.randomUUID();
    private final UUID projectId = UUID.randomUUID();
    private final UserAccountRepository accounts = mock(UserAccountRepository.class);
    private final UserRoleRepository roles = mock(UserRoleRepository.class);
    private final RolePermissionService permissions = mock(RolePermissionService.class);
    private final ProjectRepository projects = mock(ProjectRepository.class);
    private final IdentityDirectory directory = new IdentityPermissionService(
            accounts, roles, mock(ReviewerProvinceMapper.class), permissions, null);
    private final ProjectPeopleService people = new ProjectPeopleService(null,
            new ProjectAccessService(directory, projects), null, projects, null, null, null,
            directory, null, null);

    private UserAccountEntity account(String name) {
        var user = UserAccountEntity.create(UUID.randomUUID().toString(), name, null);
        user.updateAdministration(user.loginName(), name, null, province, null);
        return user;
    }

    private void authorize(UserAccountEntity actor) {
        var project = mock(ProjectEntity.class);
        when(project.provinceId()).thenReturn(province);
        when(projects.findById(projectId)).thenReturn(Optional.of(project));
        when(accounts.findById(actor.id())).thenReturn(Optional.of(actor));
        var scope = new RolePermissionService.Scope(false, Set.of(province), null, null);
        when(permissions.scope(actor.id(), "opportunities:view")).thenReturn(scope);
        when(permissions.scope(actor.id(), "opportunities:edit")).thenReturn(scope);
    }

    private void candidates(String pattern, List<UserAccountEntity> ordered) {
        when(accounts.findProjectBindingAccounts(pattern, province, List.of())).thenReturn(ordered);
        when(roles.findAssignmentsByUserIds(any())).thenReturn(ordered.stream()
                .map(user -> new UserRoleAssignment(user.id(), "PROVINCE_REPORTER")).toList());
    }

    @Test
    void promotesEligibleActorAtPosition101BeforeLimitAndPreservesOtherIds() {
        var ordered = IntStream.rangeClosed(1, 101).mapToObj(n -> account("同名"))
                .sorted(Comparator.comparing(user -> user.id().toString())).toList();
        var actor = ordered.getLast();
        authorize(actor);
        candidates("%%", ordered);

        var result = people.accountOptions(actor.id(), projectId, "", true);
        assertThat(result).hasSize(100);
        assertThat(result.getFirst().id()).isEqualTo(actor.id());
        assertThat(result.subList(1, 100)).extracting(ProjectUser::id)
                .containsExactlyElementsOf(ordered.subList(0, 99).stream().map(UserAccountEntity::id).toList());
    }

    @Test
    void blankSearchPromotesOnlyInProvinceLeaderDirectory() {
        var first = account("A");
        var actor = account("B");
        authorize(actor);
        candidates("%%", List.of(first, actor));

        assertThat(people.accountOptions(actor.id(), projectId, "  ", true))
                .extracting(ProjectUser::id).containsExactly(actor.id(), first.id());
        assertThat(people.accountOptions(actor.id(), projectId, "", false))
                .extracting(ProjectUser::id).containsExactly(first.id(), actor.id());
    }

    @Test
    void explicitSearchPreservesMatchingOrderAndEscaping() {
        var first = account("A%_!1");
        var actor = account("A%_!2");
        authorize(actor);
        candidates("%a!%!_!!%", List.of(first, actor));

        assertThat(people.accountOptions(actor.id(), projectId, " A%_! ", true))
                .extracting(ProjectUser::id).containsExactly(first.id(), actor.id());
    }

    @Test
    void excludedAdministratorDoesNotDisplaceSameNameLeaders() {
        var actor = account("A");
        var peers = List.of(account("B"), account("B")).stream()
                .sorted(Comparator.comparing(user -> user.id().toString())).toList();
        authorize(actor);
        when(accounts.findProjectBindingAccounts("%%", province, List.of()))
                .thenReturn(List.of(actor, peers.getFirst(), peers.getLast()));
        when(roles.findAssignmentsByUserIds(any())).thenReturn(List.of(
                new UserRoleAssignment(actor.id(), "SYSTEM_ADMIN"),
                new UserRoleAssignment(actor.id(), "PROVINCE_REPORTER"),
                new UserRoleAssignment(peers.getFirst().id(), "PROVINCE_DIGITAL_LEADER"),
                new UserRoleAssignment(peers.getLast().id(), "PROVINCE_INTELLIGENT_LEADER")));

        for (int attempt = 0; attempt < 2; attempt++) {
            assertThat(people.accountOptions(actor.id(), projectId, "", true))
                    .extracting(ProjectUser::id).containsExactly(peers.getFirst().id(), peers.getLast().id());
        }
    }

    @Test
    void foreignActorWithMaintenanceScopeIsNotInjectedIntoLocalResults() {
        var actor = account("A");
        actor.updateAdministration(actor.loginName(), "A", null, UUID.randomUUID(), null);
        authorize(actor);
        var local = account("B");
        candidates("%%", List.of(local));
        assertThat(people.accountOptions(actor.id(), projectId, "", true))
                .extracting(ProjectUser::id).containsExactly(local.id());
    }

    @Test
    void cityRoleAloneLeavesNoEligibleLeader() {
        var actor = account("A");
        authorize(actor);
        when(accounts.findProjectBindingAccounts("%%", province, List.of())).thenReturn(List.of(actor));
        when(roles.findAssignmentsByUserIds(any()))
                .thenReturn(List.of(new UserRoleAssignment(actor.id(), "CITY_REPORTER")));
        assertThat(people.accountOptions(actor.id(), projectId, "", true)).isEmpty();
    }

    @Test
    void disabledActorCannotReadCandidates() {
        var actor = account("A");
        actor.setEnabled(false);
        authorize(actor);
        assertForbidden(actor);
    }

    @Test
    void viewWithoutMaintenanceCannotReadCandidates() {
        var actor = account("A");
        authorize(actor);
        when(permissions.scope(actor.id(), "opportunities:edit"))
                .thenReturn(new RolePermissionService.Scope(false, Set.of(), null, null));
        assertForbidden(actor);
    }

    private void assertForbidden(UserAccountEntity actor) {
        assertThatThrownBy(() -> people.accountOptions(actor.id(), projectId, "", true))
                .isInstanceOfSatisfying(BusinessException.class,
                        error -> assertThat(error.errorCode()).isEqualTo(ProjectErrorCode.ACCESS_FORBIDDEN));
        verify(accounts, never()).findProjectBindingAccounts(any(), any(), any());
    }
}
