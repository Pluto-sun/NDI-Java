package com.pluto.ndi.identity.service;

import com.pluto.ndi.identity.domain.IdentityErrorCode;
import com.pluto.ndi.identity.domain.entity.UserAccountEntity;
import com.pluto.ndi.identity.mapper.ReviewerProvinceMapper;
import com.pluto.ndi.identity.repository.UserAccountRepository;
import com.pluto.ndi.identity.repository.UserRoleRepository;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.organization.service.OrganizationLocation;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class IdentityAdministrationServiceTest {
    private final UUID actor = UUID.randomUUID();
    private final UUID province = UUID.randomUUID();
    private final UUID city = UUID.randomUUID();
    private final UserAccountRepository accounts = mock(UserAccountRepository.class);
    private final UserRoleRepository roles = mock(UserRoleRepository.class);
    private final OrganizationDirectory directory = mock(OrganizationDirectory.class);
    private final IdentityAdministrationService service = new IdentityAdministrationService(
            accounts, roles, null, null, directory, null, null, null, mock(ReviewerProvinceMapper.class), null);

    private void authorize() {
        var user = mock(UserAccountEntity.class);
        when(user.enabled()).thenReturn(true);
        when(user.id()).thenReturn(actor);
        when(accounts.findById(actor)).thenReturn(Optional.of(user));
        when(roles.findRoleCodesByUserId(actor)).thenReturn(List.of("SYSTEM_ADMIN"));
    }

    @Test void checksAccessBeforeLookingUpRegions() {
        assertThatThrownBy(() -> service.list(actor, "", null, 0, 20, null, province, city))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(IdentityErrorCode.ADMIN_REQUIRED);
        verifyNoInteractions(directory);
    }

    @Test void rejectsMissingParentInvalidLocationAndIncompatibleRoleScopes() {
        authorize();
        when(directory.findOptionalCityLocation(province, city))
                .thenReturn(Optional.of(new OrganizationLocation(province, city)));
        invalid("CITY_REPORTER", null, city);
        invalid("CITY_REPORTER", province, UUID.randomUUID());
        invalid(null, UUID.randomUUID(), null);
        invalid("PROVINCE_REPORTER", province, city);
        invalid("SYSTEM_ADMIN", province, null);
        invalid("INTERFACE_REVIEWER", province, null);
        verify(accounts, never()).search(any(), any(), any(), any(), any(), any(), any());
    }

    private void invalid(String role, UUID parent, UUID child) {
        assertThatThrownBy(() -> service.list(actor, "", null, 0, 20, role, parent, child))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(IdentityErrorCode.ROLE_SCOPE_INVALID);
    }

    @Test void combinesRegionWithExistingFilters() {
        authorize();
        when(directory.findOptionalCityLocation(province, city))
                .thenReturn(Optional.of(new OrganizationLocation(province, city)));
        when(accounts.search(any(), any(), any(), any(), any(), any(), any())).thenReturn(Page.empty());
        service.list(actor, " A_ ", false, 1, 10, "CITY_REPORTER", province, city);
        verify(accounts).search(eq("a_"), eq("%a!_%"), eq(false), eq("CITY_REPORTER"),
                eq(province), eq(city), argThat(page -> page.getPageNumber() == 1 && page.getPageSize() == 10));
    }
}
