package com.pluto.ndi.formal.dto;

import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.organization.service.ProvinceCityMatcher;
import com.pluto.ndi.organization.service.ProvinceCityMatcher.CityCandidate;
import java.util.*;

public record FormalRegion(UUID province, UUID city) {
    public static final FormalRegion UNKNOWN = new FormalRegion(null,null);

    public boolean differsFrom(UUID oldProvince, UUID oldCity) {
        return !Objects.equals(province,oldProvince) || !Objects.equals(city,oldCity);
    }

    public boolean readable(ProjectDataScope scope, UUID ownerProvince, UUID ownerCity) {
        return scope.contains(ownerProvince,ownerCity) || scope.contains(province,city);
    }

    // Map 序列化只暴露原有键，派生范围只随数据库投影传到鉴权点。
    public static final class Row extends LinkedHashMap<String,Object> {
        private final FormalRegion source;
        public Row(FormalRegion source) { this.source = source; }
    }

    public static boolean visible(ProjectDataScope scope, Map<String,Object> row) {
        var source = row instanceof Row projection ? projection.source : UNKNOWN;
        return source.readable(scope,(UUID)row.get("provinceId"),(UUID)row.get("cityId"));
    }

    public record Province(UUID id, String name, List<CityCandidate> cities) {
        public Province { cities = List.copyOf(cities); }
    }

    public record DirectoryEntry(UUID province, String name, UUID city, String cityName) {}

    public static Catalog directory(List<DirectoryEntry> entries) {
        var provinces = new LinkedHashMap<UUID,String>();
        var cities = new HashMap<UUID,List<CityCandidate>>();
        for (var entry : entries) {
            provinces.putIfAbsent(entry.province(),entry.name());
            if (entry.city()!=null) cities.computeIfAbsent(entry.province(),k -> new ArrayList<>())
                    .add(new CityCandidate(entry.city(),entry.cityName()));
        }
        return new Catalog(provinces.entrySet().stream().map(p ->
                new Province(p.getKey(),p.getValue(),cities.getOrDefault(p.getKey(),List.of()))).toList());
    }

    public static final class Catalog {
        private final Map<String,Province> unique;
        public Catalog(List<Province> provinces) {
            var index = new HashMap<String,Province>();
            var ambiguous = new HashSet<String>();
            for (var p : provinces) {
                var full = p.name().strip();
                for (String name : List.of(full,ProvinceCityMatcher.shortProvinceName(full))) {
                    var old = index.putIfAbsent(name,p);
                    if (old!=null && !old.id().equals(p.id())) ambiguous.add(name);
                }
            }
            ambiguous.forEach(index::remove);
            unique = Map.copyOf(index);
        }

        public Optional<Province> province(String raw) {
            return raw==null || raw.isBlank() ? Optional.empty() : Optional.ofNullable(unique.get(raw.strip()));
        }

        public FormalRegion resolve(String raw,String org) {
            return province(raw).map(p -> new FormalRegion(p.id(),
                    ProvinceCityMatcher.match(p.name(),p.cities(),org).orElse(null))).orElse(UNKNOWN);
        }
    }
}
