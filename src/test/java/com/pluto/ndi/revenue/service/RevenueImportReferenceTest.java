package com.pluto.ndi.revenue.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.*;
import org.junit.jupiter.api.Test;

class RevenueImportReferenceTest {
    @Test
    void usesOnlyImportRolesForLocalCityAndReviewerSources() {
        var actor = UUID.randomUUID();
        var home = new ProvinceOption(UUID.randomUUID(), "本省");
        var assigned = new ProvinceOption(UUID.randomUUID(), "负责省");
        var other = new ProvinceOption(UUID.randomUUID(), "外省");
        var city = new CityOption(UUID.randomUUID(), home.id(), "本市");
        var adjacent = new CityOption(UUID.randomUUID(), home.id(), "邻市");
        var managed = new CityOption(UUID.randomUUID(), assigned.id(), "负责市");
        var identities = mock(IdentityDirectory.class);
        var organizations = mock(OrganizationDirectory.class);
        var approvalPolicies = mock(ApprovalPolicyService.class);
        var service = new RevenueService(null, new RevenueAccessService(identities), null,
                organizations, identities, approvalPolicies, null, null, null, null);
        when(organizations.findEnabledProvinces()).thenReturn(List.of(home, assigned, other));
        when(organizations.findEnabledCities()).thenReturn(List.of(city, adjacent, managed));
        var roles = List.of("GROUP_REVIEWER", "CITY_REPORTER", "INTERFACE_REVIEWER", "PROVINCE_REPORTER");
        when(identities.findProjectUser(actor)).thenReturn(Optional.of(
                new ProjectUser(actor, "多角色", home.id(), city.id(), roles, List.of(assigned.id()))));
        when(identities.grantingRoleCodes(actor, "revenue:view")).thenReturn(roles);
        when(identities.grantingRoleCodes(actor, "revenue:import"))
                .thenReturn(List.of("CITY_REPORTER", "INTERFACE_REVIEWER"))
                .thenReturn(List.of("CITY_REPORTER"))
                .thenReturn(List.of("PROVINCE_REPORTER"))
                .thenReturn(List.of("GROUP_REVIEWER"))
                .thenReturn(List.of());

        assertThat(service.reference(actor).provinces()).containsExactly(home, assigned, other);
        var mixed = service.importReference(actor);
        assertThat(mixed.provinces()).containsExactly(home, assigned);
        assertThat(mixed.cities()).containsExactly(city, managed);
        assertThat(mixed.fixedOrganizations()).containsEntry("数科", "联通数字科技有限公司本部");
        assertThat(mixed.integratedOrganizations()).isNotEmpty();
        var cityOnly = service.importReference(actor);
        assertThat(cityOnly.provinces()).containsExactly(home);
        assertThat(cityOnly.cities()).containsExactly(city);
        assertThat(cityOnly.specialSources()).isFalse();
        assertThat(cityOnly.fixedOrganizations()).isEmpty();
        var local = service.importReference(actor);
        assertThat(local.specialSources()).isTrue();
        assertThat(local.provinces()).containsExactly(home);
        assertThat(local.cities()).containsExactly(city, adjacent);
        assertThat(local.fixedOrganizations()).isEmpty();
        assertThat(service.importReference(actor).provinces()).containsExactly(home, assigned, other);
        assertThatThrownBy(() -> service.importReference(actor)).isInstanceOf(BusinessException.class);
    }
}
