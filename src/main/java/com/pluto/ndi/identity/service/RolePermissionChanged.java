package com.pluto.ndi.identity.service;

import java.util.Set;
import java.util.UUID;

public record RolePermissionChanged(UUID actorId, String roleCode, Set<String> changedKeys) {
    public RolePermissionChanged {
        changedKeys = Set.copyOf(changedKeys);
    }
}
