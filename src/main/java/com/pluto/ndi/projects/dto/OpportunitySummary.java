package com.pluto.ndi.projects.dto;

import com.pluto.ndi.projects.service.ProjectDashboard;
import java.math.BigDecimal;
import java.util.List;

public record OpportunitySummary(ProjectDashboard.Summary current, List<ProjectDashboard.Stage> stages,
                                 List<StageRow> stageRows) {
    public record Products(BigDecimal net5g, BigDecimal gewu, BigDecimal bigData, BigDecimal wangwu) {}
    public record StageRow(String stage, Products productBreakdown, long count, BigDecimal total) {}

    public static OpportunitySummary from(ProjectDashboard dashboard) {
        var rows = dashboard.stages().stream().map(stage -> {
            var s = stage.summary();
            var products = new Products(s.network().amount(), s.gewu().amount(), s.bigData().amount(), s.wangwu().amount());
            return new StageRow(stage.stageCode(), products, s.projectCount(), s.totalAmount());
        }).toList();
        return new OpportunitySummary(dashboard.current(), dashboard.stages(), rows);
    }
}
