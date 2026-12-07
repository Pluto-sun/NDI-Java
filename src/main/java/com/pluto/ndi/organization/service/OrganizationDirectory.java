package com.pluto.ndi.organization.service;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.List;


/** 向业务模块提供组织归属校验，不暴露组织持久化模型。 */
public interface OrganizationDirectory {

    Optional<OrganizationLocation> findEnabledLocation(UUID provinceId, UUID cityId);

    /** 项目和排产允许省级归属；其他业务继续使用严格省市校验。 */
    default Optional<OrganizationLocation> findOptionalCityLocation(UUID province, UUID city) {
        if (city != null) return findEnabledLocation(province, city);
        return findEnabledProvinces().stream().filter(p -> p.id().equals(province))
                .map(p -> new OrganizationLocation(p.id(), null)).findFirst();
    }

    default Optional<OrganizationLocation> findOptionalCityLocationByNames(String province, String city) {
        if (city != null && !city.isBlank()) return findEnabledLocationByNames(province, city);
        return findEnabledProvinceByName(province).map(p -> new OrganizationLocation(p.id(), null));
    }

    Optional<OrganizationLocation> findEnabledLocationByNames(String provinceName, String cityName);

    Map<UUID, String> findCityNames(Collection<UUID> cityIds);
    Map<UUID, String> findProvinceNames(Collection<UUID> provinceIds);

    List<ProvinceOption> findEnabledProvinces();

    Optional<ProvinceOption> findEnabledProvinceByName(String name);

    Optional<String> findEnabledCityName(UUID provinceId, String name);

    List<CityOption> findEnabledCities();
}
