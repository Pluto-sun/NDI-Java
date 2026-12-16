package com.pluto.ndi.revenue.dto;

import com.pluto.ndi.revenue.domain.RevenueAnnualOverview.*;
import java.util.List;

public record RevenueNationalSummary(int year, int currentMonth, int coveredProvinces,
    Money total, List<Month> months, List<Region> nationalProvinces) {}
