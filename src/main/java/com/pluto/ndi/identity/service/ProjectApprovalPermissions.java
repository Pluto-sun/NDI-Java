package com.pluto.ndi.identity.service;

import com.pluto.ndi.identity.dto.ApprovalOperationType;

public final class ProjectApprovalPermissions {
    private ProjectApprovalPermissions() {}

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
}
