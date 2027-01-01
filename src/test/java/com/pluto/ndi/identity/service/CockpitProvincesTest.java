package com.pluto.ndi.identity.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class CockpitProvincesTest {
    private final UUID gd = UUID.randomUUID(), hi = UUID.randomUUID(), city = UUID.randomUUID();
    private final OrganizationDirectory directory = mock(OrganizationDirectory.class);
    private final CockpitProvinces provinces = new CockpitProvinces(directory, new RegionAdcodeCatalog(new ObjectMapper()));

    CockpitProvincesTest() {
        when(directory.findEnabledProvinces()).thenReturn(List.of(
                new ProvinceOption(hi, "海南"), new ProvinceOption(gd, "广东省")));
        when(directory.findEnabledCities()).thenReturn(List.of(new CityOption(city, hi, "海口")));
    }

    @Test void mixedGrantsKeepCityRestrictionAndStableOptions() {
        var scope = ProjectDataScope.provinces(Set.of(gd), hi, city);
        var view = provinces.resolve(scope, new String[]{"海南省"});
        assertThat(view.names()).containsExactly("广东省", "海南省");
        assertThat(view.id()).isEqualTo(hi);
        assertThat(view.apply(scope).contains(hi, UUID.randomUUID())).isFalse();
        assertThat(view.apply(scope).contains(gd, null)).isFalse();
        assertThat(view.apply(scope).contains(hi, city)).isTrue();
        assertThat(provinces.resolve(new ProjectDataScope(ProjectDataScope.Level.CITY, city), null).names())
                .containsExactly("海南省");
    }

    @Test void removedOrganizationsCannotUseDefaultNationalException() {
        assertThatThrownBy(() -> provinces.resolve(false, Set.of(UUID.randomUUID()), null))
                .isInstanceOfSatisfying(BusinessException.class, e -> assertThat(e.errorCode().status().value()).isEqualTo(403));
    }

    @Test void invalidRepeatedUnassignedAndOutsideGrantsFailClosed() {
        for (var input : List.of(new String[]{""}, new String[]{"广东"}, new String[]{"ALL"},
                new String[]{"广东省","广东省"}, new String[]{"广东省,海南省"})) {
            assertThatThrownBy(() -> provinces.resolve(ProjectDataScope.provinces(Set.of(gd)), input))
                    .isInstanceOfSatisfying(BusinessException.class, e -> assertThat(e.errorCode().status().value()).isEqualTo(400));
        }
        assertThatThrownBy(() -> provinces.resolve(ProjectDataScope.provinces(Set.of(gd)), new String[]{"海南省"}))
                .isInstanceOfSatisfying(BusinessException.class, e -> assertThat(e.errorCode().status().value()).isEqualTo(403));
        assertThatThrownBy(() -> provinces.resolve(false, Set.of(), null)).isInstanceOf(BusinessException.class);
    }
}
