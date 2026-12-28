package com.pluto.ndi.revenue.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.revenue.mapper.RevenueMapper;
import com.pluto.ndi.revenue.util.RevenueFields;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

class RevenueAccessScopeTest {

    private final RevenueMapper mapper = new RevenueMapper(mock(NamedParameterJdbcTemplate.class), new ObjectMapper());
    private final UUID guangdong = UUID.randomUUID();
    private final UUID jiangsu = UUID.randomUUID();
    private final UUID guangzhou = UUID.randomUUID();
    private final UUID shenzhen = UUID.randomUUID();

    private static RevenueFields.Source source(UUID provinceId, UUID cityId, boolean org, String provText, String cityText) {
        return new RevenueFields.Source(
                Map.of("省份名称", provText, "地市/组织名称", cityText),
                "2026-12", provinceId, cityId, org, "HT-01", "1", null, null);
    }

    @Test
    void scopedSeparatesFourRoleTiersAndRejectsIncompleteCityAccounts() {
        var admin = RevenueAccessService.scoped(
                new ProjectUser(UUID.randomUUID(), "管理员", null, null, List.of("SYSTEM_ADMIN")),
                List.of("SYSTEM_ADMIN"));
        assertThat(admin.national()).isTrue();
        assertThat(RevenueMapper.readScope(admin, new MapSqlParameterSource())).isEqualTo("TRUE");

        var missingCity = RevenueAccessService.scoped(
                new ProjectUser(UUID.randomUUID(), "缺地市账号", guangdong, null, List.of("CITY_REPORTER")),
                List.of("CITY_REPORTER"));
        assertThat(missingCity.cityScoped()).isFalse();
        assertThat(RevenueMapper.readScope(missingCity, new MapSqlParameterSource())).isEqualTo("FALSE");

        var missingProvince = RevenueAccessService.scoped(
                new ProjectUser(UUID.randomUUID(), "缺省账号", null, guangzhou, List.of("CITY_REPORTER")),
                List.of("CITY_REPORTER"));
        assertThat(missingProvince.cityScoped()).isFalse();
        assertThat(RevenueMapper.readScope(missingProvince, new MapSqlParameterSource())).isEqualTo("FALSE");
    }

    @Test
    void provinceAndCityReadScopeSqlUseZeroJsonAndZeroLike() {
        var province = RevenueAccessService.scoped(
                new ProjectUser(UUID.randomUUID(), "广东省级", guangdong, null, List.of("PROVINCE_REPORTER")),
                List.of("PROVINCE_REPORTER"));
        var provinceArgs = new MapSqlParameterSource();
        String provinceSql = RevenueMapper.readScope(province, provinceArgs);
        assertThat(provinceSql)
                .contains("e.province_id=UUID_TO_BIN(:scopeProvince)")
                .contains("revenue_organization_province")
                .contains("e.recognized_province_id=UUID_TO_BIN(:scopeProvince)")
                .doesNotContainIgnoringCase("JSON_")
                .doesNotContainIgnoringCase("LIKE");
        assertThat(provinceArgs.getValue("scopeProvince")).isEqualTo(guangdong.toString());

        var city = RevenueAccessService.scoped(
                new ProjectUser(UUID.randomUUID(), "广州地市", guangdong, guangzhou, List.of("CITY_REPORTER")),
                List.of("CITY_REPORTER"));
        var cityArgs = new MapSqlParameterSource();
        String citySql = RevenueMapper.readScope(city, cityArgs);
        assertThat(citySql)
                .contains("e.specific_organization=FALSE")
                .contains("e.province_id=UUID_TO_BIN(:scopeProvince)")
                .contains("e.city_id=UUID_TO_BIN(:scopeCity)")
                .doesNotContain("recognized_province_id")
                .doesNotContain("revenue_organization_province")
                .doesNotContainIgnoringCase("JSON_")
                .doesNotContainIgnoringCase("LIKE");
        assertThat(cityArgs.getValue("scopeProvince")).isEqualTo(guangdong.toString());
        assertThat(cityArgs.getValue("scopeCity")).isEqualTo(guangzhou.toString());
    }

    @Test
    void multiRoleAccountsTakeUnionOfGrantedScopes() {
        var provinceAndCity = RevenueAccessService.scoped(
                new ProjectUser(UUID.randomUUID(), "省市兼职", guangdong, guangzhou,
                        List.of("PROVINCE_REPORTER", "CITY_REPORTER")),
                List.of("PROVINCE_REPORTER", "CITY_REPORTER"));
        assertThat(provinceAndCity.provinceScoped()).isTrue();
        assertThat(provinceAndCity.cityScoped()).isTrue();
        String provCitySql = RevenueMapper.readScope(provinceAndCity, new MapSqlParameterSource());
        assertThat(provCitySql).contains("recognized_province_id").doesNotContain("e.city_id=");

        var reviewerAndCity = RevenueAccessService.scoped(
                new ProjectUser(UUID.randomUUID(), "接口人兼地市", guangdong, guangzhou,
                        List.of("INTERFACE_REVIEWER", "CITY_REPORTER"), List.of(jiangsu)),
                List.of("INTERFACE_REVIEWER", "CITY_REPORTER"));
        var args = new MapSqlParameterSource();
        String unionSql = RevenueMapper.readScope(reviewerAndCity, args);
        assertThat(unionSql)
                .contains(" OR ")
                .contains(":reviewerProvinces")
                .contains("e.city_id=UUID_TO_BIN(:scopeCity)");
    }

    @Test
    void cityWriteFallbackBindsOwnCityOnlyWhenUnmatchedAndBlocksOutOfScopeWrites() {
        var city = RevenueAccessService.scoped(
                new ProjectUser(UUID.randomUUID(), "广州地市", guangdong, guangzhou, List.of("CITY_REPORTER")),
                List.of("CITY_REPORTER"));
        var province = RevenueAccessService.scoped(
                new ProjectUser(UUID.randomUUID(), "广东省级", guangdong, null, List.of("PROVINCE_REPORTER")),
                List.of("PROVINCE_REPORTER"));

        // 地市角色留空或未识别自由文本 -> 兜底绑定本市
        var blankOwnProvince = source(guangdong, null, false, "广东省", "");
        var defaulted = mapper.applyCityFallback(city, blankOwnProvince);
        assertThat(defaulted.cityId()).isEqualTo(guangzhou);
        assertThat(defaulted.fields().get("地市/组织名称")).isEmpty();
        assertThat(mapper.canWriteSource(city, defaulted)).isTrue();

        // 省级角色留空 -> 保持 NULL
        var provinceBlank = mapper.applyCityFallback(province, blankOwnProvince);
        assertThat(provinceBlank.cityId()).isNull();
        assertThat(mapper.canWriteSource(province, provinceBlank)).isTrue();

        // 地市角色明确匹配本省其他地市 -> 不兜底、拦截写操作、导入预检返回清晰提示
        var otherCity = source(guangdong, shenzhen, false, "广东省", "深圳市");
        assertThat(mapper.applyCityFallback(city, otherCity).cityId()).isEqualTo(shenzhen);
        assertThat(mapper.canWriteSource(city, otherCity)).isFalse();
        assertThat(RevenueService.importScopeErrorMessage(city, otherCity))
                .contains("本省其他地市");

        // 地市角色跨省或具体组织 -> 不兜底、拦截写操作、导入预检返回清晰提示
        var otherProvince = source(jiangsu, null, false, "江苏省", "");
        assertThat(mapper.applyCityFallback(city, otherProvince).cityId()).isNull();
        assertThat(mapper.canWriteSource(city, otherProvince)).isFalse();
        assertThat(RevenueService.importScopeErrorMessage(city, otherProvince))
                .contains("省份名称修改为本省");

        var specificOrg = source(null, null, true, "具体组织", "某合作单位");
        assertThat(mapper.applyCityFallback(city, specificOrg).cityId()).isNull();
        assertThat(mapper.canWriteSource(city, specificOrg)).isFalse();
        assertThat(RevenueService.importScopeErrorMessage(city, specificOrg))
                .contains("具体组织");

        // 接口人（责任省=江苏）+ 地市（广东广州）：写江苏留空不强制绑广州，写广东留空兜底绑广州
        var reviewerAndCity = RevenueAccessService.scoped(
                new ProjectUser(UUID.randomUUID(), "接口人兼地市", guangdong, guangzhou,
                        List.of("INTERFACE_REVIEWER", "CITY_REPORTER"), List.of(jiangsu)),
                List.of("INTERFACE_REVIEWER", "CITY_REPORTER"));
        assertThat(mapper.applyCityFallback(reviewerAndCity, otherProvince).cityId()).isNull();
        assertThat(mapper.canWriteSource(reviewerAndCity, otherProvince)).isTrue();
        var fallbackGuangdong = mapper.applyCityFallback(reviewerAndCity, blankOwnProvince);
        assertThat(fallbackGuangdong.cityId()).isEqualTo(guangzhou);
        assertThat(mapper.canWriteSource(reviewerAndCity, fallbackGuangdong)).isTrue();
    }
}
