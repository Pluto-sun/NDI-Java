package com.pluto.ndi.identity.service;

import com.pluto.ndi.identity.domain.entity.UserAccountEntity;
import com.pluto.ndi.identity.mapper.ReviewerProvinceMapper;
import com.pluto.ndi.identity.repository.UserAccountRepository;
import com.pluto.ndi.identity.repository.UserRoleRepository;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import java.time.Clock;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class IdentityProfileServiceTest {
    private final UUID id = UUID.randomUUID(), province = UUID.randomUUID(), city = UUID.randomUUID();
    private final UUID other = UUID.randomUUID();
    private final OrganizationDirectory directory = mock();
    private final UserRoleRepository roles = mock();
    private final ReviewerProvinceMapper reviewers = mock();
    private final UserAccountRepository accounts = mock();
    private final IdentityProfileService profiles = new IdentityProfileService(
            accounts, roles, mock(), mock(), mock(), Clock.systemUTC(), reviewers, directory);

    IdentityProfileServiceTest() {
        UserAccountEntity account = mock();
        when(account.id()).thenReturn(id);
        when(account.enabled()).thenReturn(true);
        when(account.provinceId()).thenReturn(province);
        when(account.cityId()).thenReturn(city);
        when(accounts.findById(id)).thenReturn(Optional.of(account));
    }

    private IdentityUserView read(String... codes) {
        when(roles.findRoleCodesByUserId(id)).thenReturn(List.of(codes));
        return profiles.current(id);
    }

    @Test void preservesRoleOrderAndDeduplicatesScopes() {
        when(directory.findProvinceNames(anyCollection())).thenReturn(Map.of(province, "广东省"));
        when(directory.findCityNames(anyCollection())).thenReturn(Map.of(city, "广州市"));
        var view = read("CITY_REPORTER", "UNKNOWN", "PROVINCE_REPORTER", "PROVINCE_DIGITAL_LEADER");
        assertThat(view.roleLabels()).containsExactly("地市三化负责人", "UNKNOWN", "省分三化负责人", "省分数字化负责人");
        assertThat(view.organizationScopeLabel()).isEqualTo("广东省 / 广州市；广东省");
        assertThat(read("CITY_REPORTER", "GROUP_REVIEWER").organizationScopeLabel()).isEqualTo("全国");
    }

    @Test void usesSafeFallbacksForMissingNamesOrRoles() {
        assertThat(read().roleLabels()).isEmpty();
        assertThat(read().organizationScopeLabel()).isEqualTo("未配置组织范围");
        assertThat(read("UNKNOWN").organizationScopeLabel()).isEqualTo("未配置组织范围");
        assertThat(read("PROVINCE_REPORTER", "CITY_REPORTER").organizationScopeLabel())
                .isEqualTo("本省范围；本地市范围");
        when(directory.findCityNames(List.of(city))).thenReturn(Map.of(city, "广州市"));
        assertThat(read("CITY_REPORTER").organizationScopeLabel()).isEqualTo("广州市");
    }

    @Test void resolvesReviewerNamesInAssignmentOrderOrShowsOnlyTheCount() {
        assertThat(read("INTERFACE_REVIEWER").organizationScopeLabel()).isEqualTo("未配置负责范围");
        when(reviewers.provinces(id)).thenReturn(List.of(other, province));
        when(directory.findProvinceNames(Set.of(other, province)))
                .thenReturn(Map.of(province, "广东省"))
                .thenReturn(Map.of(province, "广东省", other, "海南省"));
        assertThat(read("INTERFACE_REVIEWER").organizationScopeLabel()).isEqualTo("所负责省分（共 2 省）");
        assertThat(read("INTERFACE_REVIEWER").organizationScopeLabel()).isEqualTo("负责省分：海南省、广东省");
    }
}
