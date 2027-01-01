package com.pluto.ndi.shared.reporting;

import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import java.time.Clock;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;

public record CockpitYear(int currentYear, YearMonth end) {
    public static CockpitYear resolve(Clock clock, List<String> values) {
        var now = YearMonth.now(clock.withZone(ZoneId.of("Asia/Shanghai")));
        if (values == null) return new CockpitYear(now.getYear(), now);
        if (values.size() != 1 || !values.getFirst().matches("[1-9][0-9]{3}")) {
            throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        }
        int year = Integer.parseInt(values.getFirst());
        return new CockpitYear(now.getYear(), year == now.getYear() ? now : YearMonth.of(year, 12));
    }

    public String start() {
        return end.getYear() + "-01";
    }
}
