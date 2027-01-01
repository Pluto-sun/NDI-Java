package com.pluto.ndi.capabilities.cockpit.dto;

import com.pluto.ndi.capabilities.IntelligenceKind;
import com.pluto.ndi.shared.reporting.CockpitYear;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import java.time.Clock;
import java.util.List;

public record AgentYear(CockpitYear window, Basis basis) {
    public enum Basis { LIVE, TOKEN, DEVELOPMENT }

    public static AgentYear parse(Clock clock, IntelligenceKind kind, List<String> years, List<String> bases) {
        if (years == null && bases == null) return null;
        if (years == null || kind == IntelligenceKind.WANGWU) throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        var window = CockpitYear.resolve(clock, years);
        if (kind == IntelligenceKind.AGENTS_DEVELOPMENT) {
            if (bases == null || bases.equals(List.of("development"))) return new AgentYear(window, Basis.DEVELOPMENT);
        } else {
            if (bases == null || bases.equals(List.of("live"))) return new AgentYear(window, Basis.LIVE);
            if (bases.equals(List.of("token"))) return new AgentYear(window, Basis.TOKEN);
        }
        throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
    }
}
