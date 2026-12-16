package com.pluto.ndi.identity.service;

import com.pluto.ndi.identity.domain.AccountRole;
import com.pluto.ndi.identity.domain.RolePermissionError;
import com.pluto.ndi.identity.mapper.ReviewerProvinceMapper;
import com.pluto.ndi.identity.mapper.RolePermissionMapper;
import com.pluto.ndi.identity.repository.UserAccountRepository;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class RolePermissionService {
    private final RolePermissionMapper permissions;
    private final UserAccountRepository accounts;
    private final ReviewerProvinceMapper reviewers;

    public RolePermissionService(RolePermissionMapper permissions, UserAccountRepository accounts,
                                 ReviewerProvinceMapper reviewers) {
        this.permissions = permissions;
        this.accounts = accounts;
        this.reviewers = reviewers;
    }

    public List<String> keys(UUID actor) {
        return permissions.actorKeys(actor);
    }

    public boolean has(UUID actor, String key) {
        return !grantingRoles(actor, key).isEmpty();
    }

    public void require(UUID actor, String key) {
        if (!has(actor, key)) throw forbidden();
    }

    public Set<AccountRole> grantingRoles(UUID actor, String key) {
        var roleCodes = permissions.grantingRoles(actor, key, requiredView(key));
        var roles = new HashSet<AccountRole>();
        for (var role : AccountRole.values()) {
            if (roleCodes.contains(role.name())) roles.add(role);
        }
        return Set.copyOf(roles);
    }

    public Scope scope(UUID actor, String key) {
        return scope(actor, key, Set.of());
    }

    Scope scope(UUID actor, String key, Set<AccountRole> excludedRoles) {
        var roles = new HashSet<>(grantingRoles(actor, key));
        roles.removeAll(excludedRoles);
        if (roles.stream().anyMatch(role -> role.scope() == AccountRole.Scope.NATIONAL)) {
            return new Scope(true, Set.of(), null, null);
        }
        var account = accounts.findById(actor).orElse(null);
        var provinces = new HashSet<UUID>();
        if (roles.contains(AccountRole.INTERFACE_REVIEWER)) provinces.addAll(reviewers.provinces(actor));
        if (account != null && account.provinceId() != null
                && roles.stream().anyMatch(role -> role.scope() == AccountRole.Scope.PROVINCE)) {
            provinces.add(account.provinceId());
        }
        UUID cityProvince = null;
        UUID city = null;
        if (account != null && roles.contains(AccountRole.CITY_REPORTER)
                && account.cityId() != null && account.provinceId() != null
                && permissions.isCityOf(account.cityId(), account.provinceId())) {
            cityProvince = account.provinceId();
            city = account.cityId();
        }
        return new Scope(false, Set.copyOf(provinces), cityProvince, city);
    }

    public record Scope(boolean national, Set<UUID> provinces, UUID cityProvince, UUID city) {
        public boolean contains(UUID province, UUID cityId) {
            return national || province != null && (provinces.contains(province)
                    || province.equals(cityProvince) && cityId != null && cityId.equals(city));
        }

        public boolean containsProvince(UUID province) {
            return national || province != null && (provinces.contains(province) || province.equals(cityProvince));
        }

        public Optional<ProjectDataScope> projectScope() {
            if (national) return Optional.of(new ProjectDataScope(ProjectDataScope.Level.NATIONAL, null));
            if (!provinces.isEmpty()) return Optional.of(ProjectDataScope.provinces(provinces, cityProvince, city));
            if (city != null) return Optional.of(new ProjectDataScope(ProjectDataScope.Level.CITY, city));
            return Optional.empty();
        }
    }

    private String requiredView(String key) {
        return key.startsWith("approval.") ? key : key.substring(0, key.indexOf(':')) + ":view";
    }

    public static BusinessException forbidden() {
        return new BusinessException(RolePermissionError.FORBIDDEN);
    }
}
