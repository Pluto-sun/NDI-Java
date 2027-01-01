package com.pluto.ndi.capabilities.cockpit.mapper;

import com.pluto.ndi.capabilities.cockpit.dto.AgentYear;
import com.pluto.ndi.shared.reporting.CockpitYear;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;

public final class AgentYearMapper {
    private AgentYearMapper() {}

    public static String condition(AgentYear filter, MapSqlParameterSource args) {
        if (filter == null) return "";
        args.addValue("monthPattern", CockpitYear.MONTH_PATTERN)
                .addValue("yearStart", filter.window().start())
                .addValue("yearEnd", filter.window().end().toString());
        return switch (filter.basis()) {
            case TOKEN -> """
                 AND EXISTS (SELECT 1 FROM intelligence_token t WHERE t.agent_id=e.id
                    AND t.metric_month REGEXP :monthPattern
                    AND t.metric_month BETWEEN :yearStart AND :yearEnd)
                """;
            case LIVE -> """
                 AND JSON_VALUE(e.details,'$."上线月份"') REGEXP :monthPattern
                 AND JSON_VALUE(e.details,'$."上线月份"') BETWEEN :yearStart AND :yearEnd
                """;
            case DEVELOPMENT -> """
                 AND JSON_VALUE(e.details,'$."智能体开发开始时间"') REGEXP :monthPattern
                 AND JSON_VALUE(e.details,'$."智能体开发开始时间"') BETWEEN :yearStart AND :yearEnd
                """;
        };
    }
}
