package com.pluto.ndi.projects.domain;

/** 项目生命周期的稳定阶段代码。 */
public enum ProjectStage {
    SOLUTION_EXCHANGE(0, "方案交流"),
    BIDDING(1, "招投标"),
    CONVERTED(2, "已转签约"),
    LEGACY_SIGNED(2, "已签约（旧）"),
    SIGNED(2, "签约"),
    COLLECTION(3, "待计收"),
    TERMINATED(-1, "已终止");

    private final int forwardOrder;
    private final String label;

    ProjectStage(int forwardOrder, String label) {
        this.forwardOrder = forwardOrder;
        this.label = label;
    }

    public String label() {
        return label;
    }

    public boolean matchesImportValue(String value) {
        return (this == SOLUTION_EXCHANGE || this == BIDDING || this == TERMINATED) && matchesHistoricalValue(value);
    }

    public boolean inactivityEnabled() {
        return this != CONVERTED && this != TERMINATED;
    }

    public boolean current() {
        return this != SIGNED && this != COLLECTION;
    }

    public boolean matchesHistoricalValue(String value) {
        return name().equals(value) || label.equals(value) || this == COLLECTION && "计收".equals(value);
    }

    public boolean isBefore(ProjectStage other) {
        return clearsContractFieldsOnEntry() && forwardOrder >= 0 && other.forwardOrder >= 0 && forwardOrder < other.forwardOrder;
    }

    public boolean clearsContractFieldsOnEntry() {
        return this == SOLUTION_EXCHANGE || this == BIDDING;
    }

    public ProjectStage nextStage() {
        return switch (this) {
            case SOLUTION_EXCHANGE -> BIDDING;
            default -> null;
        };
    }
}
