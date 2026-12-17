package com.pluto.ndi.organization.service;

import java.util.List;
import java.util.UUID;
import java.util.function.BiPredicate;
import java.util.stream.Collectors;

/** 省级授权保留无地市省分，地市授权只带出该市及其启用的上级省分。 */
public record ImportLocations(List<ProvinceOption> provinces, List<CityOption> cities) {
    public static ImportLocations enabled(OrganizationDirectory directory, BiPredicate<UUID, UUID> contains) {
        var provinces = directory.findEnabledProvinces();
        var enabledIds = provinces.stream().map(ProvinceOption::id).collect(Collectors.toSet());
        var cities = directory.findEnabledCities().stream()
                .filter(c -> enabledIds.contains(c.provinceId()) && contains.test(c.provinceId(), c.id()))
                .toList();
        var parents = cities.stream().map(CityOption::provinceId).collect(Collectors.toSet());
        return new ImportLocations(provinces.stream()
                .filter(p -> contains.test(p.id(), null) || parents.contains(p.id())).toList(), cities);
    }
}
