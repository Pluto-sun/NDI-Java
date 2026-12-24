package com.pluto.ndi.projects.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.identity.service.ApprovalPolicyService;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.organization.service.CityOption;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.organization.service.ProvinceOption;
import com.pluto.ndi.projects.domain.entity.ProjectIndustryReferenceEntity;
import com.pluto.ndi.projects.repository.ProjectIndustryReferenceRepository;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ProjectContextServiceTest {

    private final UUID actorId = UUID.randomUUID();
    private final UUID provinceId = UUID.randomUUID();
    private final UUID cityId = UUID.randomUUID();
    private IdentityDirectory identities;
    private ApprovalPolicyService approvalPolicies;
    private OrganizationDirectory organizations;
    private ProjectIndustryReferenceRepository industries;
    private ProjectContextService service;

    @BeforeEach
    void setUp() {
        identities = mock(IdentityDirectory.class);
        approvalPolicies = mock(ApprovalPolicyService.class);
        organizations = mock(OrganizationDirectory.class);
        industries = mock(ProjectIndustryReferenceRepository.class);
        service = new ProjectContextService(identities, approvalPolicies, organizations, industries);
        when(identities.findProjectUser(actorId)).thenReturn(Optional.of(new ProjectUser(
                actorId, "省分负责人", provinceId, null, List.of("PROVINCE_REPORTER"))));
        when(identities.findReadableProjectScope(org.mockito.ArgumentMatchers.any())).thenReturn(Optional.of(
                new com.pluto.ndi.identity.service.ProjectDataScope(com.pluto.ndi.identity.service.ProjectDataScope.Level.PROVINCE, provinceId)));
    }

    @Test
    void importUsesOnlyGrantedProvincesAndAdditionalCityAndRechecksRevocation() {
        var home = new ProvinceOption(provinceId, "本省");
        var assigned = new ProvinceOption(UUID.randomUUID(), "负责省");
        var other = new ProvinceOption(UUID.randomUUID(), "外省");
        var city = new CityOption(cityId, provinceId, "本市");
        when(organizations.findEnabledProvinces()).thenReturn(List.of(home, assigned, other));
        when(organizations.findEnabledCities()).thenReturn(List.of(city,
                new CityOption(UUID.randomUUID(), provinceId, "邻市"),
                new CityOption(UUID.randomUUID(), other.id(), "外市")));
        when(identities.hasPermission(actorId, "opportunities:view")).thenReturn(true);
        when(identities.findPermissionScope(actorId, "opportunities:import"))
                .thenReturn(Optional.of(ProjectDataScope.provinces(java.util.Set.of(assigned.id()), provinceId, cityId)))
                .thenReturn(Optional.of(new ProjectDataScope(ProjectDataScope.Level.CITY, cityId)))
                .thenReturn(Optional.of(new ProjectDataScope(ProjectDataScope.Level.NATIONAL, null)))
                .thenReturn(Optional.empty());

        assertThat(service.referenceData(actorId).provinces()).containsExactly(home, assigned, other);
        var mixed = service.importReferenceData(actorId);
        assertThat(mixed.provinces()).containsExactly(home, assigned);
        assertThat(mixed.cities()).containsExactly(city);
        var local = service.importReferenceData(actorId);
        assertThat(local.provinces()).containsExactly(home);
        assertThat(local.cities()).containsExactly(city);
        assertThat(service.importReferenceData(actorId).provinces()).containsExactly(home, assigned, other);
        assertThat(catchThrowable(() -> service.importReferenceData(actorId))).isInstanceOf(BusinessException.class);
    }

    @Test
    void returnsReferenceDataFromModuleDirectories() {
        when(identities.hasPermission(actorId, "opportunities:view")).thenReturn(true);
        when(organizations.findEnabledProvinces()).thenReturn(List.of(new ProvinceOption(provinceId, "演示省")));
        when(organizations.findEnabledCities()).thenReturn(List.of(new CityOption(cityId, provinceId, "演示市")));
        var industry = mock(ProjectIndustryReferenceEntity.class);
        when(industry.industryCode()).thenReturn("C13");
        when(industry.industryName()).thenReturn("农副食品加工业");
        when(industries.findByEnabledTrueOrderByIndustryCodeAsc()).thenReturn(List.of(industry));

        var result = service.referenceData(actorId);

        assertThat(result.provinces()).hasSize(1);
        assertThat(result.cities()).hasSize(1);
        assertThat(result.industries()).containsExactly(new ProjectReferenceData.CodeLabel("C13", "农副食品加工业"));
        assertThat(result.categories()).hasSize(4);
        assertThat(result.stages()).hasSize(5);
        assertThat(result.applicationScenarios()).hasSize(7);
    }

    @Test
    void restrictsLeaderDirectoryToOwnProvince() {
        var otherProvinceId = UUID.randomUUID();
        var error = catchThrowable(() -> service.provinceLeaders(actorId, otherProvinceId));

        assertThat(error).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) error).errorCode().code()).isEqualTo("ROLE_PERMISSION_FORBIDDEN");
    }

    @Test
    void findsLeadersInOwnProvince() {
        when(identities.findPermissionScope(actorId, "opportunities:create")).thenReturn(Optional.of(
                com.pluto.ndi.identity.service.ProjectDataScope.provinces(java.util.Set.of(provinceId))));
        var leader = new ProjectUser(UUID.randomUUID(), "负责人", provinceId, null, List.of("PROVINCE_REPORTER"));
        when(identities.findEligibleProvinceLeaders(provinceId)).thenReturn(List.of(leader));

        assertThat(service.provinceLeaders(actorId, provinceId)).containsExactly(leader);
        verify(identities).findEligibleProvinceLeaders(provinceId);
    }

    @Test
    void includesCurrentActorWhenEligibleForStageApproval() {
        var reviewer = new ProjectUser(UUID.randomUUID(), "接口人", provinceId, null,
                List.of("INTERFACE_REVIEWER"));
        when(identities.findPermissionScope(actorId, "opportunities:edit")).thenReturn(Optional.of(
                com.pluto.ndi.identity.service.ProjectDataScope.provinces(java.util.Set.of(provinceId))));
        var self = new ProjectUser(actorId, "本人", provinceId, null, List.of("INTERFACE_REVIEWER"));
        when(approvalPolicies.listCandidateApprovers(ApprovalOperationType.PROJECT_STAGE, actorId, provinceId, null))
                .thenReturn(List.of(reviewer, self));

        assertThat(service.stageApprovers(actorId, provinceId, null)).containsExactly(reviewer, self);
    }

    @Test
    void findsMajorChangeApproversByInitiatorLevel() {
        var reviewer = new ProjectUser(UUID.randomUUID(), "接口人", provinceId, null,
                List.of("INTERFACE_REVIEWER"));
        when(identities.findPermissionScope(actorId, "opportunities:edit")).thenReturn(Optional.of(
                com.pluto.ndi.identity.service.ProjectDataScope.provinces(java.util.Set.of(provinceId))));
        when(approvalPolicies.listCandidateApprovers(ApprovalOperationType.PROJECT_PROVINCE_CHANGE, actorId, provinceId, null))
                .thenReturn(List.of(reviewer));

        assertThat(service.majorChangeApprovers(actorId, provinceId, null,
                com.pluto.ndi.identity.service.ProjectInitiatorLevel.PROVINCE)).containsExactly(reviewer);
    }
}
