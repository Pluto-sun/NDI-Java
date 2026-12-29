package com.pluto.ndi.formal;

import com.pluto.ndi.formal.dto.FormalRegion;
import com.pluto.ndi.formal.dto.FormalRegion.Province;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.organization.service.ProvinceCityMatcher.CityCandidate;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import static org.junit.jupiter.api.Assertions.*;

class FormalRegionTest {
    private final UUID gd = UUID.randomUUID(), gz = UUID.randomUUID(), other = UUID.randomUUID();
    private final Province province = new Province(gd, "广东省", List.of(
            new CityCandidate(gz,"广州市"), new CityCandidate(UUID.randomUUID(),"深圳市")));
    private final FormalRegion.Catalog catalog = new FormalRegion.Catalog(List.of(province));

    @ParameterizedTest
    @CsvSource({"广东省,广州","广东,中国联通广东省广州市分公司","　广东　,工业广州团队"})
    void resolvesWithinProvince(String name,String org) {
        assertEquals(new FormalRegion(gd,gz),catalog.resolve(name,org));
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings={"具体组织","广东省本部","广州深圳","未知"})
    void keepsOnlyProvince(String org) {
        assertEquals(new FormalRegion(gd,null),catalog.resolve("广东",org));
    }

    @Test void ambiguousOrMissingClearsOldIdsAndReapplicationIsStable() {
        var ambiguous = new FormalRegion.Catalog(List.of(province,new Province(other,"广东市",List.of())));
        var previous = catalog.resolve("广东","广州");
        assertFalse(previous.differsFrom(gd,gz));
        for (var empty : List.of(ambiguous.resolve("广东","广州"),catalog.resolve(null,"广州"),
                catalog.resolve("停用","广州"))) {
            assertTrue(empty.differsFrom(gd,gz));
            assertFalse(empty.differsFrom(null,null));
        }
    }

    @Test void projectionKeepsAuthorizationDataOutOfJson() throws Exception {
        var row=new FormalRegion.Row(new FormalRegion(gd,gz));
        row.put("provinceId",other);
        assertTrue(FormalRegion.visible(ProjectDataScope.provinces(Set.of(gd)),row));
        var json=new com.fasterxml.jackson.databind.ObjectMapper();
        assertEquals(json.writeValueAsString(Map.of("provinceId",other)),json.writeValueAsString(row));
    }

    @Test void sourceVisibilityNeverGrantsOwnership() {
        var source = new FormalRegion(gd,gz);
        for (var scope : List.of(ProjectDataScope.provinces(Set.of(gd)),
                ProjectDataScope.provinces(Set.of(other),gd,gz),
                new ProjectDataScope(ProjectDataScope.Level.CITY,gz))) {
            var owner=UUID.randomUUID();
            assertTrue(source.readable(scope,owner,null));
            assertFalse(scope.contains(owner,null));
            assertFalse(new FormalRegion(null,null).readable(scope,owner,null));
            assertTrue(new FormalRegion(null,null).readable(scope,gd,gz));
        }
    }
}
