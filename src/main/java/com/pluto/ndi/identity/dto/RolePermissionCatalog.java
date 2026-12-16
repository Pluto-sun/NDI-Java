package com.pluto.ndi.identity.dto;

import com.pluto.ndi.identity.domain.AccountRole;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public record RolePermissionCatalog(List<Role> roles, Map<String, Configuration> records) {
    public record Role(String code, String label, AccountRole.Scope scope, String description,
                       boolean lockedAdmin) {}

    public record Configuration(String roleCode, long version, List<String> permissions,
                                Instant updatedAt, String updatedBy) {}
}
