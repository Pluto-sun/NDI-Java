package com.pluto.ndi.projects.service;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.projects.domain.ProjectCategory;
import com.pluto.ndi.projects.domain.ProjectApplicationScenario;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.ProjectStage;
import com.pluto.ndi.projects.repository.ProjectIndustryReferenceRepository;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 项目页面的账号上下文和基础字典，不持有前端会话状态。 */
@Service
public class ProjectContextService {

    private final IdentityDirectory identities;
    private final OrganizationDirectory organizations;
    private final ProjectIndustryReferenceRepository industries;

    public ProjectContextService(IdentityDirectory identities, OrganizationDirectory organizations,
            ProjectIndustryReferenceRepository industries) {
        this.identities = identities;
        this.organizations = organizations;
        this.industries = industries;
    }

    @Transactional(readOnly = true)
    public ProjectUser currentUser(UUID actorId) {
        return identities.findProjectUser(actorId)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
    }

    @Transactional(readOnly = true)
    public ProjectReferenceData referenceData(UUID actorId) {
        var actor = currentUser(actorId);
        var scope = identities.findReadableProjectScope(new com.pluto.ndi.identity.service.ProjectActor(
                actor.id(), actor.provinceId(), actor.cityId(), true)).orElse(null);
        if (!identities.hasPermission(actorId, "projects:view"))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        return referenceData(scope);
    }

    @Transactional(readOnly = true)
    public ProjectReferenceData importReferenceData(UUID actorId) {
        return referenceData(identities.findPermissionScope(actorId, "projects:import")
                .orElseThrow(com.pluto.ndi.identity.service.RolePermissionService::forbidden));
    }

    @Transactional(readOnly = true)
    public ProjectReferenceData cockpitReferenceData(UUID actorId) {
        var scope = identities.findPermissionScope(actorId, "cockpit.projects:view")
                .orElseThrow(com.pluto.ndi.identity.service.RolePermissionService::forbidden);
        return referenceData(scope);
    }

    @Transactional(readOnly = true)
    public ProjectReferenceData adminReferenceData(UUID actorId) {
        if (!identities.isSystemAdministrator(actorId))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        return referenceData(new com.pluto.ndi.identity.service.ProjectDataScope(
                com.pluto.ndi.identity.service.ProjectDataScope.Level.NATIONAL, null));
    }

    private ProjectReferenceData referenceData(com.pluto.ndi.identity.service.ProjectDataScope scope) {
        var provinces = organizations.findEnabledProvinces();
        var cities = organizations.findEnabledCities();
        var readableCities = cities.stream()
                .filter(city -> scope != null && scope.contains(city.provinceId(), city.id())).toList();
        var readableProvinces = provinces.stream().filter(province -> scope != null && switch (scope.level()) {
            case NATIONAL -> true;
            case PROVINCE -> scope.provinceIds().contains(province.id()) || province.id().equals(scope.additionalCityProvince());
            case CITY -> readableCities.stream().anyMatch(city -> city.provinceId().equals(province.id()));
        }).map(province -> province.id()).toList();
        var industryOptions = industries.findByEnabledTrueOrderByIndustryCodeAsc().stream()
                .map(item -> new ProjectReferenceData.CodeLabel(item.industryCode(), item.industryName()))
                .toList();
        return new ProjectReferenceData(provinces, cities,
                industryOptions,
                Arrays.stream(ProjectCategory.values())
                        .map(item -> new ProjectReferenceData.CodeLabel(item.name(), item.label())).toList(),
                Arrays.stream(ProjectStage.values())
                        .map(item -> new ProjectReferenceData.CodeLabel(item.name(), item.label())).toList(),
                Arrays.stream(ProjectApplicationScenario.values())
                        .map(item -> new ProjectReferenceData.CodeLabel(item.name(), item.label())).toList(),
                readableProvinces, readableCities.stream().map(city -> city.id()).toList());
    }

    @Transactional(readOnly = true)
    public List<ProjectUser> provinceLeaders(UUID actorId, UUID provinceId) {
        var scope = identities.findPermissionScope(actorId, "projects:create")
                .orElseThrow(com.pluto.ndi.identity.service.RolePermissionService::forbidden);
        var actor = currentUser(actorId);
        if (!(scope.level() == com.pluto.ndi.identity.service.ProjectDataScope.Level.CITY
                ? provinceId.equals(actor.provinceId())
                : scope.contains(provinceId, scope.additionalCity()))) {
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        }
        return identities.findEligibleProvinceLeaders(provinceId);
    }

    @Transactional(readOnly = true)
    public List<ProjectUser> stageApprovers(UUID actorId, UUID provinceId) {
        requireProvinceScope(actorId, provinceId);
        return identities.findEligibleStageApprovers(provinceId).stream()
                .filter(user -> !user.id().equals(actorId)).toList();
    }

    @Transactional(readOnly = true)
    public List<ProjectUser> majorChangeApprovers(UUID actorId, UUID provinceId, ProjectInitiatorLevel level) {
        requireProvinceScope(actorId, provinceId);
        return identities.findEligibleMajorChangeApprovers(provinceId, level).stream()
                .filter(user -> !user.id().equals(actorId)).toList();
    }

    private void requireProvinceScope(UUID actorId, UUID provinceId) {
        var actor = currentUser(actorId);
        var scope = identities.findReadableProjectScope(new com.pluto.ndi.identity.service.ProjectActor(actor.id(), actor.provinceId(), actor.cityId(), true))
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
        boolean allowed = switch (scope.level()) {
            case NATIONAL -> true;
            case PROVINCE -> scope.provinceIds().contains(provinceId);
            case CITY -> provinceId.equals(actor.provinceId());
        };
        if (!allowed) {
            throw new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN);
        }
    }

    @Transactional(readOnly = true)
    public List<ProjectUser> localActors() {
        return identities.findEnabledProjectUsers();
    }
}
