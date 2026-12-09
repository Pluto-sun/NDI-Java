package com.pluto.ndi.organization.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.pluto.ndi.organization.domain.entity.*;
import com.pluto.ndi.organization.repository.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class OrganizationShortNamesTest {
  @Test void matchesProvinceAndDistrictShortNamesOnlyWhenUnique() {
    var provinces = mock(ProvinceRepository.class);
    var cities = mock(CityRepository.class);
    var inner = ProvinceEntity.create("内蒙古自治区");
    var beijing = ProvinceEntity.create("北京市");
    var shanxi = ProvinceEntity.create("山西省");
    when(provinces.findByEnabledTrueOrderByProvinceNameAsc()).thenReturn(List.of(inner,beijing,shanxi));
    var service = new OrganizationService(cities,provinces);
    assertThat(service.findEnabledProvinceByName("内蒙古").orElseThrow().id()).isEqualTo(inner.id());
    assertThat(service.findEnabledProvinceByName("北京").orElseThrow().id()).isEqualTo(beijing.id());
    assertThat(service.findEnabledProvinceByName("山西").orElseThrow().id()).isEqualTo(shanxi.id());
    var district = CityEntity.create(beijing.id(),"大兴区");
    when(cities.findByProvinceIdAndEnabledTrueOrderByCityNameAsc(beijing.id())).thenReturn(List.of(district));
    assertThat(service.findEnabledLocationByNames("北京","大兴").orElseThrow().cityId()).isEqualTo(district.id());
    assertThat(service.findEnabledLocationByNames("山西","大兴")).isEmpty();
    when(cities.findByProvinceIdAndEnabledTrueOrderByCityNameAsc(beijing.id())).thenReturn(List.of(district,CityEntity.create(beijing.id(),"大兴县")));
    assertThat(service.findEnabledLocationByNames("北京","大兴")).isEmpty();
    assertThat(service.findEnabledLocationByNames("北京","大兴区").orElseThrow().cityId()).isEqualTo(district.id());
  }
}
