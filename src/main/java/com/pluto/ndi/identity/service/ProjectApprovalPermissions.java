package com.pluto.ndi.identity.service;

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
}
