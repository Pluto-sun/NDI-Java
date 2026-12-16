package com.pluto.ndi.identity.service;

import com.pluto.ndi.identity.domain.AccountRole;
import com.pluto.ndi.identity.domain.RolePermissionError;
import com.pluto.ndi.identity.domain.RolePermissionKey;
import com.pluto.ndi.identity.dto.RolePermissionCatalog;
import com.pluto.ndi.identity.dto.RolePermissionCatalog.Configuration;
import com.pluto.ndi.identity.dto.RolePermissionCatalog.Role;
import com.pluto.ndi.identity.dto.RolePermissionChange;
import com.pluto.ndi.identity.mapper.RolePermissionMapper;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import java.time.Clock;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class RolePermissionConfigurationService {
    private final RolePermissionMapper permissions;
    private final IdentityDirectory identities;
    private final AuditWriter audit;
    private final Clock clock;
    private final org.springframework.context.ApplicationEventPublisher events;

    public RolePermissionConfigurationService(RolePermissionMapper permissions, IdentityDirectory identities,
                                              AuditWriter audit, Clock clock, org.springframework.context.ApplicationEventPublisher events) {
        this.permissions = permissions;
        this.identities = identities;
        this.audit = audit;
        this.clock = clock;
        this.events = events;
    }

    public RolePermissionCatalog list(UUID actor) {
        requireAdministrator(actor);
        var roles = Arrays.stream(AccountRole.values()).map(this::definition)
                .sorted(Comparator.comparing(Role::lockedAdmin).reversed()).toList();
        var records = new LinkedHashMap<String, Configuration>();
        roles.forEach(role -> records.put(role.code(), configuration(role.code())));
        return new RolePermissionCatalog(roles, records);
    }

    public Configuration get(UUID actor, String role) {
        requireAdministrator(actor);
        requireRole(role);
        return configuration(role);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Configuration replace(UUID actor, String role, RolePermissionChange.Replace change) {
        requireAdministrator(actor);
        requireRole(role);
        return change(actor, role, change.version(), RolePermissionKey.validate(change.permissions()), "SAVED");
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Configuration reset(UUID actor, String role, RolePermissionChange.Reset change) {
        requireAdministrator(actor);
        requireRole(role);
        return change(actor, role, change.version(), permissions.defaults(role), "RESET");
    }

    private Configuration change(UUID actor, String role, long version, List<String> desired, String event) {
        long current = permissions.lockVersion(role);
        if (current != version || current == RolePermissionChange.MAX_VERSION) {
            throw new BusinessException(RolePermissionError.VERSION_CONFLICT);
        }
        var before = permissions.grants(role);
        var added = new TreeSet<>(desired);
        added.removeAll(before);
        var removed = new TreeSet<>(before);
        removed.removeAll(desired);
        permissions.apply(role, actor, clock.instant(), added, removed);
        audit.record(actor, "ROLE_PERMISSION_CONFIG", null, event, Map.of(
                "roleCode", role, "beforeVersion", current, "afterVersion", current + 1,
                "addedKeys", added, "removedKeys", removed));
        if (!added.isEmpty() || !removed.isEmpty()) {
            var changed = new TreeSet<>(added);
            changed.addAll(removed);
            events.publishEvent(new RolePermissionChanged(actor, role, changed));
        }
        return configuration(role);
    }

    private Configuration configuration(String role) {
        var header = permissions.header(role);
        return new Configuration(role, header.version(), permissions.grants(role),
                header.updatedAt(), header.updatedBy());
    }

    private void requireAdministrator(UUID actor) {
        if (!identities.isSystemAdministrator(actor)) {
            throw new BusinessException(RolePermissionError.FORBIDDEN);
        }
    }

    private void requireRole(String code) {
        if (Arrays.stream(AccountRole.values()).noneMatch(role -> role.name().equals(code))) {
            throw new BusinessException(RolePermissionError.ROLE_NOT_FOUND);
        }
    }

    private Role definition(AccountRole role) {
        String description = switch (role.scope()) {
            case NATIONAL -> "全国范围";
            case PROVINCE -> "账号所属省分范围";
            case CITY -> "账号所属地市范围";
            case REVIEWER -> "接口人负责省分范围";
        };
        return new Role(role.name(), role.label(), role.scope(), description, role == AccountRole.SYSTEM_ADMIN);
    }
}
