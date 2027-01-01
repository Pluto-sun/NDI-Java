package com.pluto.ndi.shared.reporting;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.util.Comparator;
import java.util.List;
import java.util.TreeSet;

public record AnnualDashboard(@JsonUnwrapped DashboardSummary summary, int year, int currentMonth,
                              List<Integer> availableYears) {
    public static AnnualDashboard of(DashboardSummary summary, CockpitYear window, List<Integer> years) {
        var options = new TreeSet<Integer>(Comparator.reverseOrder());
        options.add(window.currentYear());
        options.addAll(years);
        return new AnnualDashboard(summary, window.end().getYear(), window.end().getMonthValue(), List.copyOf(options));
    }
}
