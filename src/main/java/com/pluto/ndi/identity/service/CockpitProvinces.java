package com.pluto.ndi.identity.service;

import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;

/** 按本次授权解析组织目录，不从有业务行的省分反推权限。 */
@Service
public class CockpitProvinces {
    private final OrganizationDirectory organizations;
    private final RegionAdcodeCatalog codes;

    public CockpitProvinces(OrganizationDirectory organizations, RegionAdcodeCatalog codes) {
        this.organizations = organizations;
        this.codes = codes;
    }

    private static String[] requested() {
        var attributes = RequestContextHolder.getRequestAttributes();
        return attributes instanceof org.springframework.web.context.request.ServletRequestAttributes servlet
                ? servlet.getRequest().getParameterValues("province") : null;
    }

    public View view(ProjectDataScope scope) {
        return resolve(scope, requested());
    }

    public View view(boolean national, Set<UUID> ids) {
        return resolve(national, ids, requested());
    }

    public ProjectDataScope filter(ProjectDataScope scope) {
        var values = requested();
        return values == null ? scope : resolve(scope, values).apply(scope);
    }

    View resolve(ProjectDataScope scope, String[] values) {
        var ids = new HashSet<>(scope.provinceIds());
        if (scope.additionalCity() != null) ids.add(scope.additionalCityProvince());
        if (scope.level() == ProjectDataScope.Level.CITY) {
            organizations.findEnabledCities().stream().filter(c -> c.id().equals(scope.organizationId()))
                    .map(CityOption::provinceId).forEach(ids::add);
        }
        return resolve(scope.level() == ProjectDataScope.Level.NATIONAL, ids, values);
    }

    View resolve(boolean national, Set<UUID> ids, String[] values) {
        var catalog = codes.mainlandProvinces();
        if (values != null && (values.length != 1 || !catalog.containsKey(values[0]))) {
            throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        }
        var allowed = new TreeMap<String, UUID>();
        var enabled = organizations.findEnabledProvinces();
        if (!national && enabled.stream().noneMatch(p -> ids.contains(p.id()))) {
            throw RolePermissionService.forbidden();
        }
        for (var province : enabled) {
            var code = codes.province(province.name());
            if (code != null && (national || ids.contains(province.id()))) allowed.put(code, province.id());
        }
        var names = catalog.entrySet().stream().filter(e -> allowed.containsKey(e.getValue()))
                .sorted(Map.Entry.comparingByValue()).map(Map.Entry::getKey).toList();
        if (values != null && !names.contains(values[0])) throw RolePermissionService.forbidden();
        return values == null ? new View(names, null, null)
                : new View(names, values[0], allowed.get(catalog.get(values[0])));
    }

    public record View(List<String> names, String name, UUID id) {
        public ProjectDataScope apply(ProjectDataScope scope) {
            return id == null ? scope : new ProjectDataScope(scope.level(), scope.organizationId(),
                    scope.provinceIds(), scope.additionalCityProvince(), scope.additionalCity(), id);
        }
    }
}
