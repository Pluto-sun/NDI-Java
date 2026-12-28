package com.pluto.ndi.revenue.service;

import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.revenue.RevenueListAccess;
import com.pluto.ndi.revenue.domain.RevenueError;
import com.pluto.ndi.shared.web.BusinessException;

import org.springframework.stereotype.Service;

import java.util.*;

/** 计收按全国/接口人/省级/地市四类角色范围隔离，多角色按实时授权取并集。 */
@Service
public class RevenueAccessService implements RevenueListAccess {
    private final IdentityDirectory identities;

    public RevenueAccessService(IdentityDirectory identities) {
        this.identities = identities;
    }

    private static final Set<String> NATIONAL_ROLES = Set.of(
            "SYSTEM_ADMIN", "GROUP_REVIEWER", "DS_TECH", "DS_INTELLIGENCE", "GD_DPASS");
    private static final Set<String> PROVINCE_ROLES = Set.of(
            "PROVINCE_REPORTER", "PROVINCE_DIGITAL_LEADER", "PROVINCE_INTELLIGENT_LEADER");

    public record Access(
            ProjectUser user, boolean national, boolean reviewer, boolean province, boolean city) {
        public static Access nationalOf(ProjectUser user) {
            return new Access(user, true, false, false, false);
        }

        public boolean provinceScoped() {
            return province && user.provinceId() != null;
        }

        public boolean cityScoped() {
            return city && user.provinceId() != null && user.cityId() != null;
        }

        public boolean readsAssignedOrganizations() {
            return provinceScoped();
        }

        public boolean groupApprover() {
            return user.roleCodes().contains("GROUP_REVIEWER");
        }

        public boolean administrator() {
            return user.roleCodes().contains("SYSTEM_ADMIN");
        }
    }

    @Override
    public void requireListRead(UUID actor) {
        require(actor);
    }

    public Access require(UUID actor) {
        return action(actor, "revenue:view");
    }

    public Access action(UUID actor, String key) {
        return optional(actor, key).orElseThrow(RolePermissionService::forbidden);
    }

    public Optional<Access> optional(UUID actor, String key) {
        var roles = identities.grantingRoleCodes(actor, key);
        if (roles.isEmpty()) return Optional.empty();
        return identities.findProjectUser(actor).map(user -> scoped(user, roles));
    }

    static Access scoped(ProjectUser user, List<String> roles) {
        var scopedUser = new ProjectUser(user.id(), user.displayName(), user.provinceId(), user.cityId(),
                roles, user.reviewerProvinceIds());
        boolean national = roles.stream().anyMatch(NATIONAL_ROLES::contains);
        boolean reviewer = roles.contains("INTERFACE_REVIEWER");
        boolean province = user.provinceId() != null && roles.stream().anyMatch(PROVINCE_ROLES::contains);
        boolean city = user.provinceId() != null && user.cityId() != null && roles.contains("CITY_REPORTER");
        return new Access(scopedUser, national, reviewer, province, city);
    }

    public Access create(UUID actor) {
        return action(actor, "revenue:create");
    }

    public Access importAccess(UUID actor) {
        return action(actor, "revenue:import");
    }

    public static BusinessException forbidden() {
        return new BusinessException(RevenueError.forbidden());
    }
}
