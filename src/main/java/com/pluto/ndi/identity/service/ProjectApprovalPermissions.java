package com.pluto.ndi.identity.service;

import com.pluto.ndi.identity.dto.ApprovalOperationType;

public final class ProjectApprovalPermissions {
    public static final String STAGE = "approval.project_stage";
    public static final String CITY_CHANGE = "approval.project_city_change";
    public static final String PROVINCE_CHANGE = "approval.project_province_change";

    private ProjectApprovalPermissions() {}

    public static String majorChange(ProjectInitiatorLevel level) {
        return level == ProjectInitiatorLevel.CITY ? CITY_CHANGE : PROVINCE_CHANGE;
    }

    public static String rule(String requestType, ProjectInitiatorLevel level) {
        return ("STAGE_ADVANCEMENT".equals(requestType) || "CONVERSION".equals(requestType)) ? STAGE : majorChange(level);
    }

    public static ApprovalOperationType majorChangeOperationType(ProjectInitiatorLevel level) {
        return level == ProjectInitiatorLevel.CITY
                ? ApprovalOperationType.PROJECT_CITY_CHANGE
                : ApprovalOperationType.PROJECT_PROVINCE_CHANGE;
    }

    public static ApprovalOperationType operationType(String requestType, ProjectInitiatorLevel level) {
        return ("STAGE_ADVANCEMENT".equals(requestType) || "CONVERSION".equals(requestType))
                ? ApprovalOperationType.PROJECT_STAGE
                : majorChangeOperationType(level);
    }

    public static ApprovalOperationType fromRule(String rule) {
        if (STAGE.equals(rule)) return ApprovalOperationType.PROJECT_STAGE;
        if (CITY_CHANGE.equals(rule)) return ApprovalOperationType.PROJECT_CITY_CHANGE;
        if (PROVINCE_CHANGE.equals(rule)) return ApprovalOperationType.PROJECT_PROVINCE_CHANGE;
        throw new IllegalArgumentException("Unknown project approval rule: " + rule);
    }
}
