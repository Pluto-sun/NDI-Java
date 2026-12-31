package com.pluto.ndi.capabilities;

import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.organization.service.*;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.ErrorCode;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
@Transactional
public class GewuDeploymentService {

    public record Deployment(UUID id, UUID provinceId, UUID cityId) {}
    record Reference(List<ProvinceOption> provinces, List<CityOption> cities) {}

    private final IdentityDirectory identities;
    private final OrganizationDirectory organizations;
    private final NamedParameterJdbcTemplate jdbc;

    public GewuDeploymentService(IdentityDirectory identities, OrganizationDirectory organizations,
                                 NamedParameterJdbcTemplate jdbc) {
        this.identities = identities;
        this.organizations = organizations;
        this.jdbc = jdbc;
    }

    ProjectDataScope scope(UUID actor, String key) {
        return identities.findPermissionScope(actor, key)
                .orElseThrow(com.pluto.ndi.identity.service.RolePermissionService::forbidden);
    }

    Reference reference(UUID actor, String key) {
        var scope = scope(actor, key);
        if (key.endsWith(":import")) {
            var locations = ImportLocations.enabled(organizations, scope::contains);
            return new Reference(locations.provinces(), locations.cities());
        }
        var cities =
                organizations.findEnabledCities().stream()
                        .filter(city -> scope.contains(city.provinceId(), city.id()))
                        .toList();
        var provinces = cities.stream().map(CityOption::provinceId).collect(Collectors.toSet());
        return new Reference(
                organizations.findEnabledProvinces().stream()
                        .filter(province -> provinces.contains(province.id()))
                        .toList(),
                cities);
    }

    public Deployment deviceParent(UUID id, boolean lock) {
        var sql = """
                SELECT BIN_TO_UUID(province_id), BIN_TO_UUID(city_id)
                FROM capability_gewu_deployment
                WHERE id=UUID_TO_BIN(:id) AND deleted_at IS NULL
                """;
        return jdbc.query(lock ? sql + " FOR UPDATE" : sql, Map.of("id", id.toString()),
                (rs, n) -> new Deployment(id, UUID.fromString(rs.getString(1)), UUID.fromString(rs.getString(2))))
                .stream().findFirst().orElseThrow(() -> failure(HttpStatus.NOT_FOUND, "部署记录不存在"));
    }

    static BusinessException invalid(String text) {
        return failure(HttpStatus.BAD_REQUEST, text);
    }

    static BusinessException failure(HttpStatus status, String text) {
        return new BusinessException(
                new ErrorCode() {
                    public HttpStatus status() {
                        return status;
                    }

                    public String code() {
                        return "GEWU_DEPLOYMENT_" + status.name();
                    }

                    public String title() {
                        return text;
                    }

                    public String message() {
                        return text;
                    }
                });
    }
}
