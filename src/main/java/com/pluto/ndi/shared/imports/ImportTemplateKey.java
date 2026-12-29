package com.pluto.ndi.shared.imports;

/** 全站业务导入模板唯一标识。 */
public enum ImportTemplateKey {
    ACCOUNTS("账号导入", "/admin/accounts/import", null, true),
    FORMAL_PROJECTS("正式项目导入", "/projects/import", "projects:import", false),
    OPPORTUNITIES("商机导入", "/opportunities/import", "opportunities:import", false),
    HISTORICAL_SNAPSHOTS("历史快照导入", "/admin/historical-snapshots/import", null, true),
    PRODUCTION("排产计划导入", "/scheduling/import", "production:import", false),
    REVENUE("计收导入", "/revenue/import", "revenue:import", false),
    GEWU_DEPLOYMENTS("格物部署导入", "/capability/gewu/import", "capability.gewu:import", false),
    GEWU_DEVICES("格物设备导入", "/capability/gewu-devices/import", "capability.gewu_devices:import", false),
    WANGWU("万悟部署导入", "/capability/wangwu/import", "capability.wangwu:import", false),
    AGENTS_LIVE("已上线智能体导入", "/capability/agents-live/import", "capability.agents_live:import", false),
    AGENTS_DEVELOPMENT("开发中智能体导入", "/capability/agents-development/import", "capability.agents_development:import", false),
    AGENT_REVIEWS("智能体评审导入", "/capability/agent-reviews/import", "capability.agent_reviews:import", false);

    private final String title;
    private final String routeHint;
    private final String importPermission;
    private final boolean adminOnly;

    ImportTemplateKey(String title, String routeHint, String importPermission, boolean adminOnly) {
        this.title = title;
        this.routeHint = routeHint;
        this.importPermission = importPermission;
        this.adminOnly = adminOnly;
    }

    public String title() {
        return title;
    }

    public String routeHint() {
        return routeHint;
    }

    public String importPermission() {
        return importPermission;
    }

    public boolean adminOnly() {
        return adminOnly;
    }
}
