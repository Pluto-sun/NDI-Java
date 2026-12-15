package com.pluto.ndi.production.service;

import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.identity.service.RolePermissionService;
import com.pluto.ndi.production.ProductionListAccess;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** 每次操作只使用授予对应权限的角色范围。 */
@Service
public class ProductionAccessService implements ProductionListAccess {
    private final IdentityDirectory identities;

    public ProductionAccessService(IdentityDirectory identities) {
        this.identities = identities;
    }

    public record Access(ProjectDataScope scope, ProjectDataScope editScope, boolean writable) {
        public Access(ProjectDataScope scope, boolean writable) {
            this(scope, writable ? scope : null, writable);
        }

        public boolean contains(UUID provinceId, UUID cityId) {
            return scope.contains(provinceId, cityId);
        }

        public boolean canEdit(UUID provinceId, UUID cityId) {
            return editScope != null && editScope.contains(provinceId, cityId);
        }
    }

    @Override
    public void requireListRead(UUID actor) {
        require(actor);
    }

    public Access require(UUID actor) {
        var scope = scope(actor, "production:view");
        var edit = identities.findPermissionScope(actor, "production:edit").orElse(null);
        return new Access(scope, edit, edit != null || identities.hasPermission(actor, "production:create"));
    }

    public Access cockpit(UUID actor) {
        return new Access(scope(actor, "cockpit.scheduling:view"), false);
    }

    Access export(UUID actor) {
        return new Access(scope(actor, "production:export"), false);
    }

    Access importScope(UUID actor) {
        return new Access(scope(actor, "production:import"), true);
    }

    void maintain(UUID actor, String action, UUID province, UUID city) {
        if (!scope(actor, "production:" + action).contains(province, city)) {
            throw RolePermissionService.forbidden();
        }
    }

    private ProjectDataScope scope(UUID actor, String key) {
        return identities.findPermissionScope(actor, key).orElseThrow(RolePermissionService::forbidden);
    }
}
