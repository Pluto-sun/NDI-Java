package com.pluto.ndi.identity.domain;

import com.pluto.ndi.shared.web.BusinessException;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

public final class RolePermissionKey {
    private static final Set<String> CONFIGURABLE = Set.of(
            "benchmarks:view",
            "benchmarks:edit",
            "digital_mappings:view",
            "digital_mappings:create",
            "digital_mappings:edit",
            "digital_mappings:delete",
            "approval.formal_project:initiate",
            "approval.formal_project:approve",
            "approval.agent_review:approve",
            "approval.agent_review:initiate",
            "approval.project_city_change:approve",
            "approval.project_city_change:initiate",
            "approval.project_province_change:approve",
            "approval.project_province_change:initiate",
            "approval.project_stage:approve",
            "approval.project_stage:initiate",
            "approval.revenue_recognition:approve",
            "approval.revenue_recognition:initiate",
            "approvals:view",
            "capability.agent_reviews:create",
            "capability.agent_reviews:delete",
            "capability.agent_reviews:edit",
            "capability.agent_reviews:export",
            "capability.agent_reviews:import",
            "capability.agent_reviews:view",
            "capability.agents_development:create",
            "capability.agents_development:delete",
            "capability.agents_development:edit",
            "capability.agents_development:export",
            "capability.agents_development:import",
            "capability.agents_development:view",
            "capability.agents_live:create",
            "capability.agents_live:delete",
            "capability.agents_live:edit",
            "capability.agents_live:export",
            "capability.agents_live:import",
            "capability.agents_live:view",
            "capability.gewu:create",
            "capability.gewu:delete",
            "capability.gewu:edit",
            "capability.gewu:export",
            "capability.gewu:import",
            "capability.gewu:view",
            "capability.gewu_devices:delete",
            "capability.gewu_devices:edit",
            "capability.gewu_devices:export",
            "capability.gewu_devices:import",
            "capability.gewu_devices:view",
            "capability.wangwu:create",
            "capability.wangwu:delete",
            "capability.wangwu:edit",
            "capability.wangwu:export",
            "capability.wangwu:import",
            "capability.wangwu:view",
            "cockpit.gewu:view",
            "cockpit.projects:view",
            "cockpit.revenue:view",
            "cockpit.scheduling:view",
            "cockpit.wangwu:view",
            "notifications:view",
            "production:create",
            "production:delete",
            "production:edit",
            "production:export",
            "production:import",
            "production:view",
            "projects:view",
            "projects:create",
            "projects:edit",
            "projects:import",
            "projects:export",
            "projects:delete",
            "opportunities:create",
            "opportunities:delete",
            "opportunities:edit",
            "opportunities:export",
            "opportunities:import",
            "opportunities:view",
            "revenue:create",
            "revenue:delete",
            "revenue:direct_recognize",
            "revenue:edit",
            "revenue:export",
            "revenue:import",
            "revenue:view");

    private RolePermissionKey() {}

    public static List<String> validate(Collection<String> proposed) {
        var keys = new TreeSet<String>();
        for (String key : proposed) {
            if (key == null || !CONFIGURABLE.contains(key) || !keys.add(key)) {
                throw new BusinessException(RolePermissionError.INVALID_KEY);
            }
        }
        for (String key : keys) {
            if (key.startsWith("approval.") || key.endsWith(":view")) continue;
            var view = key.substring(0, key.indexOf(':')) + ":view";
            if (!keys.contains(view)) throw new BusinessException(RolePermissionError.VIEW_REQUIRED);
        }
        return List.copyOf(keys);
    }
}
