package com.pluto.ndi.production.service;

import com.pluto.ndi.identity.service.CockpitProvinces;
import com.pluto.ndi.organization.service.RegionAdcodeCatalog;
import com.pluto.ndi.production.domain.SchedulingOverview;
import com.pluto.ndi.production.domain.SchedulingOverview.*;
import com.pluto.ndi.production.mapper.ProductionPlanMapper;
import com.pluto.ndi.revenue.RevenueSchedulingReport;
import com.pluto.ndi.shared.reporting.DashboardSummary.MonthRange;
import com.pluto.ndi.shared.reporting.SchedulingOverviewSource;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;
import java.util.stream.Stream;

@Service
public class SchedulingOverviewService {
    private final CockpitProvinces cockpit;
    private static final List<String> CATEGORIES = List.of("网络化", "数字化", "智能化");
    private static final Totals ZERO = new Totals(BigDecimal.ZERO, BigDecimal.ZERO);
    private final ProductionAccessService productionAccess;
    private final ProductionPlanMapper production;
    private final RevenueSchedulingReport revenue;
    private final RegionAdcodeCatalog adcodes;

    public SchedulingOverviewService(ProductionAccessService productionAccess, ProductionPlanMapper production,
            RevenueSchedulingReport revenue, RegionAdcodeCatalog adcodes,
            CockpitProvinces cockpit) {
        this.cockpit = cockpit;
        this.productionAccess = productionAccess;
        this.production = production;
        this.revenue = revenue;
        this.adcodes = adcodes;
    }

    @Transactional(readOnly = true)
    public SchedulingOverview load(UUID actor, String from, String to) {
        return load(actor, from, to, false, true);
    }

    @Transactional(readOnly = true)
    public SchedulingOverview loadYear(UUID actor, int year) {
        if (year < 1000 || year > 9999) throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        return load(actor, year + "-01", year + "-12", false, false);
    }

    @Transactional(readOnly = true)
    public SchedulingOverview nationalSummary(UUID actor) {
        int year = java.time.Year.now(java.time.ZoneId.of("Asia/Shanghai")).getValue();
        return load(actor, year + "-01", year + "-12", true, false);
    }

    private SchedulingOverview load(UUID actor, String from, String to, boolean national, boolean provinceView) {
        var planScope = national ? productionAccess.require(actor) : productionAccess.cockpit(actor);
        if (national) planScope = new ProductionAccessService.Access(new com.pluto.ndi.identity.service.ProjectDataScope(
                com.pluto.ndi.identity.service.ProjectDataScope.Level.NATIONAL, null), false);
        var range = MonthRange.parse(from, to);
        if (range.from() == null || range.to() == null) throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        var start = YearMonth.from(LocalDate.parse(range.from()));
        var finish = YearMonth.from(LocalDate.parse(range.to()));
        var view = provinceView ? cockpit.view(planScope.scope()) : new CockpitProvinces.View(null, null, null);
        if (view.id() != null) planScope = new ProductionAccessService.Access(view.apply(planScope.scope()), false);
        var revenueReport = national ? revenue.nationalForProduction(actor, range)
                : view.id() == null ? revenue.load(actor, range) : revenue.load(actor, range, view.id());
        var recognized = revenueReport.source();
        var plan = production.schedulingOverview(planScope, range);
        var totals = new Aggregates();
        totals.add(plan, false);
        totals.add(recognized, true);
        var timeline = Stream.iterate(start, month -> !month.isAfter(finish), month -> month.plusMonths(1)).toList();
        var recent = timeline.subList(Math.max(0, timeline.size() - 3), timeline.size());
        var months = new ArrayList<Month>();
        Totals previous = null;
        for (var month : timeline) {
            var current = totals.months.getOrDefault(month, ZERO);
            months.add(new Month(month.toString(), current.view(),
                    previous == null ? null : decimal(current.planned.subtract(previous.planned)),
                    previous == null ? null : decimal(current.recognized.subtract(previous.recognized))));
            previous = current;
        }
        var mapped = new HashMap<String, RegionTotals>();
        totals.provinces.forEach((region, values) -> {
            var code = region.province ? adcodes.province(region.name) : null;
            if (code == null) return;
            var merged = mapped.computeIfAbsent(code, ignored -> new RegionTotals());
            merged.total = merged.total.plus(values.total);
            values.months.forEach((month, amount) -> merged.months.merge(month, amount, Totals::plus));
        });
        var provinces = adcodes.mainlandProvinces().entrySet().stream()
                .filter(entry -> view.name() == null || view.name().equals(entry.getKey())).map(entry -> {
            var values = mapped.getOrDefault(entry.getValue(), new RegionTotals());
            return new Province(entry.getValue(), entry.getKey(), entry.getValue(), true, values.total.view(),
                    recent.stream().map(month -> values.months.getOrDefault(month, ZERO).view()).toList());
        }).sorted(Comparator.comparing((Province row) -> new BigDecimal(row.total().recognized())).reversed()
                .thenComparing(Province::key)).toList();
        var categories = CATEGORIES.stream()
                .map(name -> new Category(name, totals.categories.getOrDefault(name, ZERO).view())).toList();
        return new SchedulingOverview(plan.projectCount(), recognized.projectCount(), totals.total.view(),
                planScope.scope().level().name(), revenueReport.national() ? "NATIONAL" : "PROVINCE",
                plan.groups().isEmpty() && recognized.groups().isEmpty(), categories, List.copyOf(months), provinces, view.names());
    }

    private static String decimal(BigDecimal value) { return value.stripTrailingZeros().toPlainString(); }

    private record Totals(BigDecimal planned, BigDecimal recognized) {
        Totals plus(Totals other) { return new Totals(planned.add(other.planned), recognized.add(other.recognized)); }
        Amounts view() {
            return new Amounts(decimal(planned), decimal(recognized), decimal(planned.subtract(recognized)),
                    planned.signum() == 0 ? null : decimal(recognized.movePointRight(2).divide(planned, 4, RoundingMode.HALF_UP)));
        }
    }

    private record Region(String key, String name, boolean province) {}

    private static final class RegionTotals {
        private Totals total = ZERO;
        private final Map<YearMonth, Totals> months = new HashMap<>();
    }

    private static final class Aggregates {
        private Totals total = ZERO;
        private final Map<String, Totals> categories = new HashMap<>();
        private final Map<YearMonth, Totals> months = new HashMap<>();
        private final Map<Region, RegionTotals> provinces = new HashMap<>();

        void add(SchedulingOverviewSource source, boolean recognized) {
            for (var row : source.groups()) {
                var month = YearMonth.from(row.month());
                var region = new Region(row.provinceId() == null ? row.provinceName() : row.provinceId(),
                        row.provinceName(), row.provinceId() != null);
                var province = provinces.computeIfAbsent(region, key -> new RegionTotals());
                row.amounts().forEach((category, amount) -> {
                    var change = recognized ? new Totals(BigDecimal.ZERO, amount) : new Totals(amount, BigDecimal.ZERO);
                    total = total.plus(change);
                    province.total = province.total.plus(change);
                    months.merge(month, change, Totals::plus);
                    province.months.merge(month, change, Totals::plus);
                    categories.merge(category, change, Totals::plus);
                });
            }
        }
    }
}
