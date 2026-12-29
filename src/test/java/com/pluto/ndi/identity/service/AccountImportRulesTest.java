package com.pluto.ndi.identity.service;

import com.pluto.ndi.identity.domain.AccountRole;
import java.util.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.dto.AccountImportRequest.Confirm;
import com.pluto.ndi.organization.service.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class AccountImportRulesTest {
    @Test
    void acceptsNewLabelAndPreservesCode() {
        assertThat(AccountRole.DS_TECH.label()).isEqualTo("数科");
        assertThat(AccountRole.valueOf("SYSTEM_ADMIN").label()).isEqualTo("系统管理员");
    }

    final UUID province = UUID.randomUUID();
    final UUID city = UUID.randomUUID();
    final List<ProvinceOption> provinces = List.of(new ProvinceOption(province, "广东省"));
    final List<CityOption> cities = List.of(new CityOption(city, province, "广州市"),
            new CityOption(UUID.randomUUID(), province, "旧市", true),
            new CityOption(UUID.randomUUID(), UUID.randomUUID(), "外市"));

    Map<String,String> row(String roles, String region, String location) {
        return Map.of("loginName", " 13800000001 ", "displayName", " 测试 ", "roleCodes", roles,
                "province", region, "city", location, "email", " A@Example.Com ");
    }

    @ParameterizedTest
    @ValueSource(strings={"SYSTEM_ADMIN", "系统管理员", "数科、系统管理员", "SYSTEM_ADMIN;PROVINCE_REPORTER",
            "省分三化负责人,集团", "省分三化负责人；PROVINCE_REPORTER", "未知", "集团，数科"})
    void rejectsForbiddenRoles(String roles) {
        assertThatThrownBy(() -> AccountImportRules.parse(row(roles,"广东",""), provinces, cities, false))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void resolvesScopesAndNormalizesValues() {
        var parsed = AccountImportRules.parse(row("省分三化负责人、PROVINCE_DIGITAL_LEADER","广东",""),
                provinces, cities, true);
        assertThat(parsed.roleCodes()).containsExactlyInAnyOrder("PROVINCE_REPORTER","PROVINCE_DIGITAL_LEADER");
        assertThat(parsed.provinceId()).isEqualTo(province);
        assertThat(parsed.email()).isEqualTo("a@example.com");
        assertThat(parsed.loginName()).isEqualTo("13800000001");
        assertThat(parsed.displayName()).isEqualTo("测试");
        assertThat(AccountImportRules.parse(row("地市三化负责人","广东省","广州市"), provinces, cities, false)
                .cityId()).isEqualTo(city);
        for (var role : List.of("数科","DS_TECH","接口人","集团")) {
            var national = AccountImportRules.parse(row(role,"广东","广州市"),provinces,cities,false);
            assertThat(national.provinceId()).isNull();
            assertThat(national.cityId()).isNull();
        }
    }

    @Test
    void rejectsAmbiguousLegacyAndMismatchedRegions() {
        for (var input : List.of(row("CITY_REPORTER","广东","旧市"), row("CITY_REPORTER","广东","外市"),
                row("CITY_REPORTER","广东",""),row("PROVINCE_REPORTER","广东","广州市"),
                row("PROVINCE_REPORTER","",""))) {
            assertThatThrownBy(() -> AccountImportRules.parse(input, provinces, cities, false))
                    .isInstanceOf(IllegalArgumentException.class);
        }
        var ambiguous = List.of(provinces.getFirst(),new ProvinceOption(UUID.randomUUID(),"广东市"));
        assertThatThrownBy(() -> AccountImportRules.parse(row("PROVINCE_REPORTER","广东",""), ambiguous,cities,false))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void passwordBoundaries() {
        for (int size : List.of(5,6,128,129))
            assertThat(IdentityProfileService.validPassword("x".repeat(size))).isEqualTo(size==6 || size==128);
        assertThat(IdentityProfileService.validPassword(" ".repeat(6))).isFalse();
    }

    @Test void rejectsCoercionAndRedactsConfirmation() throws Exception {
        var json = new ObjectMapper();
        String raw = "  example  ";
        var confirm = json.readValue(json.writeValueAsBytes(Map.of("selectedRowNumbers",List.of(3),
                "initialPassword",raw)), Confirm.class);
        assertThat(confirm.initialPassword()).isEqualTo(raw);
        assertThat(confirm.toString()).doesNotContain(raw);
        assertThat(json.writeValueAsString(confirm)).doesNotContain(raw);
        for (String invalid : List.of("{\"initialPassword\":123456,\"selectedRowNumbers\":[3]}", "{\"extra\":true}",
                "{\"selectedRowNumbers\":[3.5],\"initialPassword\":\"example\"}"))
            assertThatThrownBy(() -> json.readValue(invalid, Confirm.class)).isInstanceOf(java.io.IOException.class);
    }

    @Test void optionalEmailCanBecomeRequired() {
        var cells = new HashMap<>(row("数科","",""));
        cells.put("email"," ");
        assertThat(AccountImportRules.parse(cells,provinces,cities,false).email()).isNull();
        assertThatThrownBy(() -> AccountImportRules.parse(cells,provinces,cities,true))
                .hasMessageContaining("邮箱");
        for (String email : List.of("a@b", "a@@a.com","a".repeat(250)+"@b.com")) {
            cells.put("email", email);
            assertThatThrownBy(() -> AccountImportRules.parse(cells,provinces,cities,false))
                    .hasMessageContaining("邮箱");
        }
    }
}
