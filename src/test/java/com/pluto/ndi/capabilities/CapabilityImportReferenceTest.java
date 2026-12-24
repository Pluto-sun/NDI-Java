package com.pluto.ndi.capabilities;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.pluto.ndi.capabilities.device.service.GewuDeviceLedgerService;
import com.pluto.ndi.capabilities.review.service.AgentReviewAccess;
import com.pluto.ndi.capabilities.review.service.AgentReviewService;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.*;
import org.junit.jupiter.api.Test;

class CapabilityImportReferenceTest {
    @Test
    void deploymentTemplateAcceptsGrantedProvinceWithoutEnabledCities() throws Exception {
        var actor = UUID.randomUUID();
        var identities = mock(IdentityDirectory.class);
        var organizations = mock(OrganizationDirectory.class);
        var province = new ProvinceOption(UUID.randomUUID(), "负责省");
        when(organizations.findEnabledProvinces()).thenReturn(List.of(province));
        when(identities.findPermissionScope(actor, "capability.gewu:import"))
                .thenReturn(Optional.of(new ProjectDataScope(ProjectDataScope.Level.PROVINCE, province.id())));
        var deployments = new GewuDeploymentService(identities, organizations, null, null, null, null);
        var controller = new GewuDeploymentController(deployments, null, null, null, null);
        assertThat(controller.templateBytes(actor)).isNotEmpty();
    }

    @Test
    void deviceDeploymentAndReviewKeepSeparateGrants() {
        var actor = UUID.randomUUID();
        var identities = mock(IdentityDirectory.class);
        var organizations = mock(OrganizationDirectory.class);
        var province = new ProvinceOption(UUID.randomUUID(), "本省");
        var other = new ProvinceOption(UUID.randomUUID(), "外省");
        var city = new CityOption(UUID.randomUUID(), province.id(), "本市");
        var sibling = new CityOption(UUID.randomUUID(), province.id(), "邻市");
        when(organizations.findEnabledProvinces()).thenReturn(List.of(province, other));
        when(organizations.findEnabledCities()).thenReturn(List.of(city, sibling));
        when(identities.findPermissionScope(actor, "capability.gewu_devices:import"))
                .thenReturn(Optional.of(new ProjectDataScope(ProjectDataScope.Level.CITY, city.id())))
                .thenReturn(Optional.empty());
        when(identities.findPermissionScope(actor, "capability.gewu:import"))
                .thenReturn(Optional.of(new ProjectDataScope(ProjectDataScope.Level.PROVINCE, province.id())));
        when(identities.hasPermission(actor, "capability.agent_reviews:import")).thenReturn(true);
        when(identities.findPermissionScope(actor, "capability.agent_reviews:import"))
                .thenReturn(Optional.of(new ProjectDataScope(ProjectDataScope.Level.PROVINCE, other.id())));

        var devices = new GewuDeviceLedgerService(null, identities, organizations, null, null, null);
        var deployments = new GewuDeploymentService(identities, organizations, null, null, null, null);
        var review = new AgentReviewService(null, new AgentReviewAccess(identities, null, null), null,
                organizations, null, null, null);
        var device = devices.importReference(actor);
        assertThat(device.get("cities")).isEqualTo(List.of(city));
        assertThat(device.get("provinces")).isEqualTo(List.of(province));
        assertThat(deployments.reference(actor, "capability.gewu:import").cities()).containsExactly(city, sibling);
        assertThat(review.reference(actor, "import").get("provinces")).isEqualTo(List.of(other));
        assertThatThrownBy(() -> devices.importReference(actor)).isInstanceOf(BusinessException.class);
    }

    @Test
    void provinceWithoutCitiesRemainsAvailableOnlyForGrantedImport() {
        var actor = UUID.randomUUID();
        var identities = mock(IdentityDirectory.class);
        var organizations = mock(OrganizationDirectory.class);
        var province = new ProvinceOption(UUID.randomUUID(), "负责省");
        var other = new ProvinceOption(UUID.randomUUID(), "其他省");
        var city = new CityOption(UUID.randomUUID(), other.id(), "其他市");
        when(organizations.findEnabledProvinces()).thenReturn(List.of(province, other));
        when(organizations.findEnabledCities()).thenReturn(List.of(city));
        when(identities.findPermissionScope(actor, "capability.wangwu:view"))
                .thenReturn(Optional.of(new ProjectDataScope(ProjectDataScope.Level.NATIONAL, null)));
        when(identities.findPermissionScope(actor, "capability.wangwu:import"))
                .thenReturn(Optional.of(new ProjectDataScope(ProjectDataScope.Level.PROVINCE, province.id())))
                .thenReturn(Optional.empty());
        var deployments = new GewuDeploymentService(identities, organizations, null, null, null, null);
        var service = new IntelligenceService(deployments, organizations, null, null, null, null, null);

        assertThat(service.provinces(actor, IntelligenceKind.WANGWU, "view")).containsExactly(other);
        assertThat(service.provinces(actor, IntelligenceKind.WANGWU, "import")).containsExactly(province);
        assertThatThrownBy(() -> service.provinces(actor, IntelligenceKind.WANGWU, "import"))
                .isInstanceOf(BusinessException.class);
    }
}
