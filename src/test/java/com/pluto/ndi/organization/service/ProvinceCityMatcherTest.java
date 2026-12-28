package com.pluto.ndi.organization.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.pluto.ndi.organization.service.ProvinceCityMatcher.CityCandidate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ProvinceCityMatcherTest {

    private final UUID guangzhou = UUID.randomUUID();
    private final UUID shenzhen = UUID.randomUUID();
    private final UUID foshan = UUID.randomUUID();
    private final UUID zhuhai = UUID.randomUUID();
    private final List<CityCandidate> guangdongCities = List.of(
            new CityCandidate(guangzhou, "广州市"),
            new CityCandidate(shenzhen, "深圳市"),
            new CityCandidate(foshan, "佛山市"),
            new CityCandidate(zhuhai, "珠海市"));

    @Test
    void tier1MatchesExactFullNameAndStandardShortName() {
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "广州市")).contains(guangzhou);
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "  广州　")).contains(guangzhou);
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "深圳")).contains(shenzhen);

        UUID dali = UUID.randomUUID();
        UUID xilingol = UUID.randomUUID();
        UUID kashgar = UUID.randomUUID();
        var ethnicCities = List.of(
                new CityCandidate(dali, "大理白族自治州"),
                new CityCandidate(xilingol, "锡林郭勒盟"),
                new CityCandidate(kashgar, "喀什地区"));
        assertThat(ProvinceCityMatcher.match("云南省", ethnicCities, "大理白族自治州")).contains(dali);
        assertThat(ProvinceCityMatcher.match("内蒙古自治区", ethnicCities, "锡林郭勒")).contains(xilingol);
        assertThat(ProvinceCityMatcher.match("新疆维吾尔自治区", ethnicCities, "喀什")).contains(kashgar);
    }

    @Test
    void tier2StripsProvinceAndOrganizationAffixesBeforeExactMatch() {
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "广东联通广州分公司")).contains(guangzhou);
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "广东省广州市分公司")).contains(guangzhou);
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "中国联通深圳市地市公司")).contains(shenzhen);
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "佛山市联通市公司")).contains(foshan);
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "珠海联通本部")).contains(zhuhai);
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "中国联合网络通信有限公司深圳市分公司")).contains(shenzhen);

        // 省名与地市名同名的场景（如吉林省吉林市）
        UUID changchun = UUID.randomUUID();
        UUID jilinCity = UUID.randomUUID();
        var jilinCities = List.of(
                new CityCandidate(changchun, "长春市"),
                new CityCandidate(jilinCity, "吉林市"));
        assertThat(ProvinceCityMatcher.match("吉林省", jilinCities, "吉林市")).contains(jilinCity);
        assertThat(ProvinceCityMatcher.match("吉林省", jilinCities, "吉林市联通分公司")).contains(jilinCity);
        assertThat(ProvinceCityMatcher.match("吉林省", jilinCities, "吉林省长春分公司")).contains(changchun);
        assertThat(ProvinceCityMatcher.match("吉林省", jilinCities, "吉林长春联通")).contains(changchun);
        assertThat(ProvinceCityMatcher.match("吉林省", jilinCities, "吉林联通")).isEmpty();
        assertThat(ProvinceCityMatcher.match("吉林省", jilinCities, "吉林省本部")).isEmpty();
    }

    @Test
    void tier3MatchesUniqueSubstringWithinProvinceAndRejectsAmbiguity() {
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "广东省广州市天河政企客户中心")).contains(guangzhou);
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "深圳南山工业互联网事业部")).contains(shenzhen);
        // 同省多地市歧义 -> 空
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "广州深圳联合项目部")).isEmpty();
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "广佛同城运营中心")).isEmpty();
        // 跨省地市 -> 空
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "南京市")).isEmpty();
        assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, "江苏联通南京分公司")).isEmpty();
    }

    @Test
    void returnsEmptyForHeadquartersPlaceholdersBlankAndAmbiguousShortNames() {
        for (String ignored : new String[] {
                null, "", "   ", "　", "--", "—", "N/A", "n/a",
                "省本部", "广东省本部", "广东联通省本部", "省公司", "广东省分公司", "具体组织", "本部", "政企客户部"
        }) {
            assertThat(ProvinceCityMatcher.match("广东省", guangdongCities, ignored))
                    .as("input=%s", ignored)
                    .isEmpty();
        }

        UUID daxingDistrict = UUID.randomUUID();
        UUID daxingCounty = UUID.randomUUID();
        var ambiguous = List.of(
                new CityCandidate(daxingDistrict, "大兴区"),
                new CityCandidate(daxingCounty, "大兴县"));
        assertThat(ProvinceCityMatcher.match("北京市", ambiguous, "大兴")).isEmpty();
        assertThat(ProvinceCityMatcher.match("北京市", ambiguous, "大兴区")).contains(daxingDistrict);
    }
}
