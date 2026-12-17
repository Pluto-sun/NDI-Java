package com.pluto.ndi.production.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.production.controller.ProductionPlanController;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import java.time.Clock;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class ProductionImportReferenceTest {
    @Test
    void purposeSelectsImportAndNeverFallsBackToViewOnDenial() throws Exception {
        var actor = UUID.randomUUID();
        var auth = new TestingAuthenticationToken(new ActorPrincipal(actor), null);
        var service = mock(ProductionPlanService.class);
        var mvc = MockMvcBuilders.standaloneSetup(new ProductionPlanController(
                service, null, new ApiResponseFactory(Clock.systemUTC()), null))
                .setControllerAdvice(new ApiExceptionHandler(new ProblemDetailFactory())).build();
        var path = "/api/v1/production/plans/reference-data";
        when(service.reference(actor)).thenReturn(new ProductionPlanService.Reference(
                List.of(new ProvinceOption(UUID.randomUUID(), "只读省")), List.of(), false, false));
        when(service.importReference(actor)).thenReturn(new ProductionPlanService.Reference(
                List.of(), List.of(), true, true)).thenThrow(RolePermissionService.forbidden());

        mvc.perform(get(path).principal(auth)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provinces.length()").value(1));
        mvc.perform(get(path).param("purpose", "import").principal(auth)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.provinces").isEmpty());
        mvc.perform(get(path).param("purpose", "import").principal(auth)).andExpect(status().isForbidden());
        mvc.perform(get(path).param("purpose", "other").principal(auth)).andExpect(status().isBadRequest());
        verify(service, times(1)).reference(actor);
    }

    @Test
    void importDoesNotBorrowViewScopeWhenNoCitiesMatch() {
        var actor = UUID.randomUUID();
        var identities = mock(IdentityDirectory.class);
        var organizations = mock(OrganizationDirectory.class);
        var service = new ProductionPlanService(null, new ProductionAccessService(identities), organizations, null, null);
        var own = new ProvinceOption(UUID.randomUUID(), "本省");
        var other = new ProvinceOption(UUID.randomUUID(), "外省");
        var city = new CityOption(UUID.randomUUID(), other.id(), "外市");
        when(organizations.findEnabledProvinces()).thenReturn(List.of(own, other));
        when(organizations.findEnabledCities()).thenReturn(List.of(city));
        when(identities.findPermissionScope(actor, "production:view"))
                .thenReturn(Optional.of(new ProjectDataScope(ProjectDataScope.Level.NATIONAL, null)));
        when(identities.findPermissionScope(actor, "production:import"))
                .thenReturn(Optional.of(new ProjectDataScope(ProjectDataScope.Level.PROVINCE, own.id())))
                .thenReturn(Optional.of(new ProjectDataScope(ProjectDataScope.Level.CITY, UUID.randomUUID())))
                .thenReturn(Optional.empty());

        assertThat(service.reference(actor).provinces()).containsExactly(other);
        var province = service.importReference(actor);
        assertThat(province.provinces()).containsExactly(own);
        assertThat(province.cities()).isEmpty();
        assertThat(province.cityRequired()).isFalse();
        var empty = service.importReference(actor);
        assertThat(empty.provinces()).isEmpty();
        assertThat(empty.cities()).isEmpty();
        assertThat(empty.cityRequired()).isTrue();
        assertThatThrownBy(() -> service.importReference(actor)).isInstanceOf(BusinessException.class);
    }
}
