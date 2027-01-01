package com.pluto.ndi.revenue.service;

import com.pluto.ndi.identity.service.CockpitProvinces;
import com.pluto.ndi.shared.reporting.AnnualDashboard;
import com.pluto.ndi.shared.reporting.CockpitYear;
import com.pluto.ndi.shared.reporting.DashboardSummary;
import com.pluto.ndi.organization.service.RegionAdcodeCatalog;
import com.pluto.ndi.formal.service.FormalGewuReport;
import com.pluto.ndi.revenue.domain.RevenueAnnualOverview;
import com.pluto.ndi.revenue.domain.RevenueAnnualOverview.*;
import com.pluto.ndi.revenue.mapper.RevenueMapper;
import com.pluto.ndi.revenue.mapper.RevenueMapper.AnnualRecognition;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.*;
import java.util.stream.IntStream;

@Service
public class RevenueAnnualOverviewService {
    private final CockpitProvinces cockpit;
    private static final BigDecimal ZERO = BigDecimal.ZERO;
    private static final Set<String> ORGANIZATIONS = Set.of("数科", "数智");
    private static final Bucket UNASSIGNED = new Bucket("UNASSIGNED", "未填写集成归属", false, false);
    private final RevenueAccessService access;
    private final RevenueMapper revenue;
    private final FormalGewuReport projects;
    private final RegionAdcodeCatalog adcodes;
    private final Clock clock;

    public RevenueAnnualOverviewService(RevenueAccessService access, RevenueMapper revenue,
            FormalGewuReport projects, RegionAdcodeCatalog adcodes, Clock clock,
            CockpitProvinces cockpit) {
        this.cockpit = cockpit;
        this.access = access;
        this.revenue = revenue;
        this.projects = projects;
        this.adcodes = adcodes;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public com.pluto.ndi.revenue.dto.RevenueNationalSummary nationalSummary(UUID actor) {
        return national(access.action(actor, "revenue:view"));
    }

    private com.pluto.ndi.revenue.dto.RevenueNationalSummary national(RevenueAccessService.Access permitted) {
        var now = YearMonth.now(clock.withZone(ZoneId.of("Asia/Shanghai")));
        // This aggregate-only path is an explicit PRD exception to row-level scope.
        var scope = RevenueAccessService.Access.nationalOf(permitted.user());
        return summarize(now, revenue.annualRecognitions(scope, now.getYear()), null, null);
    }

    private com.pluto.ndi.revenue.dto.RevenueNationalSummary summarize(YearMonth now,
            List<AnnualRecognition> source, String selected, com.pluto.ndi.formal.service.FormalProductRules rules) {
        var total = new Totals();
        var grouped = new HashMap<String, Totals>();
        var products = new HashMap<String, RevenueProducts>();
        for (var row : source) {
            total.add(row);
            var code = row.provinceId() == null ? null : adcodes.province(row.provinceName());
            if (code == null) continue;
            grouped.computeIfAbsent(code, ignored -> new Totals()).add(row);
            if (rules != null) products.computeIfAbsent(code, ignored -> new RevenueProducts(rules))
                    .add(row.category(), row.productName(), row.yuan());
        }
        var rows = adcodes.mainlandProvinces().entrySet().stream()
                .filter(e -> selected == null || selected.equals(e.getKey())).map(entry -> {
            var values = grouped.getOrDefault(entry.getValue(), new Totals());
            return new Region(entry.getValue(), entry.getKey(), entry.getValue(), true, false,
                    values.hasRevenue, values.months(now.getMonthValue()), values.total(), null,
                    rules == null ? null : products.computeIfAbsent(entry.getValue(),
                            ignored -> new RevenueProducts(rules)).view());
        }).sorted(Comparator.comparing((Region row) -> row.total().total()).reversed()
                .thenComparing(Region::key)).toList();
        return new com.pluto.ndi.revenue.dto.RevenueNationalSummary(now.getYear(), now.getMonthValue(),
                (int) rows.stream().filter(Region::hasRevenue).count(), total.total(), total.months(now.getMonthValue()), rows);
    }

    @Transactional(readOnly = true)
    public RevenueAnnualOverview load(UUID actor) {
        return load(actor, null);
    }

    @Transactional(readOnly = true)
    public RevenueAnnualOverview load(UUID actor, List<String> years) {
        var window = CockpitYear.resolve(clock, years);
        var now = window.end();
        var scope = access.action(actor, "cockpit.revenue:view");
        var view = view(scope);
        var signed = projects.load(actor, now, view.id());
        var source = revenue.annualRecognitions(scope, now, view.id());
        var grouped = new HashMap<Bucket, Totals>();
        var total = new Totals();
        for (var row : source) {
            var bucket = bucket(row);
            var region = grouped.computeIfAbsent(bucket, ignored -> new Totals());
            region.add(row);
            total.add(row);
        }
        var conflicts = new ArrayList<Conflict>();
        for (var project : signed.contracts()) {
            var region = new Bucket(project.provinceId(), project.provinceName(), true, false);
            if (project.conflict()) conflicts.add(new Conflict(project.number(), project.regions()));
            grouped.computeIfAbsent(region, ignored -> new Totals()).add(project);
            total.add(project);
        }
        int current = now.getMonthValue();
        var rows = grouped.entrySet().stream().map(entry -> {
            var bucket = entry.getKey();
            var values = entry.getValue();
            return new Region(bucket.key(), bucket.name(),
                    bucket.geographic() ? adcodes.province(bucket.name()) : null,
                    bucket.geographic(), bucket.organization(), values.hasRevenue,
                    values.months(current), values.total(), bucket.organization() ? null : values.gewu(), null);
        }).sorted(Comparator.comparing((Region row) -> row.total().total()).reversed()
                .thenComparing(Region::name).thenComparing(Region::key)).toList();
        int coverage = (int) rows.stream().filter(row -> row.geographic() && row.hasRevenue()).count();
        conflicts.sort(Comparator.comparing(Conflict::contract));
        // 只有缺省柱图允许全国聚合。显式省分复用同一批已授权行。
        var barScope = view.id() == null && !scope.national()
                ? RevenueAccessService.Access.nationalOf(scope.user()) : scope;
        var bars = barScope == scope ? source : revenue.annualRecognitions(barScope, now, null);
        var options = new TreeSet<Integer>(Comparator.reverseOrder());
        options.add(window.currentYear());
        options.addAll(revenue.recognitionYears(barScope, view.id()));
        options.addAll(projects.years(actor, view.id()));
        return new RevenueAnnualOverview(now.getYear(), current, scope.national(), signed.scope().name(), coverage,
                total.total(), total.months(current), rows, total.gewu(), List.copyOf(conflicts),
                summarize(now, bars, view.name(), projects.productRules()).nationalProvinces(), view.names(), List.copyOf(options));
    }

    private CockpitProvinces.View view(RevenueAccessService.Access scope) {
        var ids = new HashSet<UUID>();
        if (scope.reviewer()) ids.addAll(scope.user().reviewerProvinceIds());
        if (scope.provinceScoped() || scope.cityScoped()) ids.add(scope.user().provinceId());
        return cockpit.view(scope.national(), ids);
    }

    @Transactional(readOnly = true)
    public AnnualDashboard dashboard(UUID actor, List<String> years) {
        var window = CockpitYear.resolve(clock, years);
        var scope = access.action(actor, "cockpit.revenue:view");
        var selected = view(scope).id();
        var range = new DashboardSummary.MonthRange(window.start() + "-01", window.end() + "-01");
        return AnnualDashboard.of(revenue.dashboard(scope, range, selected), window, revenue.dashboardYears(scope, selected));
    }

    private static Bucket bucket(AnnualRecognition row) {
        if (row.organization() != null && ORGANIZATIONS.contains(row.organization())) {
            return new Bucket(row.organization(), row.organization(), false, true);
        }
        return row.provinceId() == null ? UNASSIGNED
                : new Bucket(row.provinceId(), row.provinceName(), true, false);
    }

    private static BigDecimal rate(BigDecimal gap, BigDecimal signed) {
        return signed.signum() == 0 ? null : gap.movePointRight(2).divide(signed, 4, RoundingMode.HALF_UP);
    }

    private record Bucket(String key, String name, boolean geographic, boolean organization) {}

    private static final class MoneyTotals {
        private BigDecimal network = ZERO;
        private BigDecimal digital = ZERO;
        private BigDecimal intelligent = ZERO;
        private BigDecimal total = ZERO;

        void add(AnnualRecognition row) {
            total = total.add(row.amount());
            switch (Objects.toString(row.category(), "")) {
                case "网络化" -> network = network.add(row.amount());
                case "数字化" -> digital = digital.add(row.amount());
                case "智能化" -> intelligent = intelligent.add(row.amount());
                default -> { } // 保留历史空分类的计收合计。
            }
        }

        Money view() { return new Money(network, digital, intelligent, total); }
    }

    private static final class Totals {
        private final Map<Integer, MoneyTotals> months = new HashMap<>();
        private final MoneyTotals total = new MoneyTotals();
        private long recognizedCount;
        private long signedCount;
        private BigDecimal signedAmount = ZERO;
        private BigDecimal recognizedAmount = ZERO;
        private boolean hasRevenue;

        void add(AnnualRecognition row) {
            hasRevenue = true;
            months.computeIfAbsent(row.month(), ignored -> new MoneyTotals()).add(row);
            total.add(row);
        }

        void add(FormalGewuReport.Contract project) {
            signedCount++;
            signedAmount = signedAmount.add(project.signed());
            recognizedAmount = recognizedAmount.add(project.recognized());
            if (project.recognized().signum() != 0) recognizedCount++;
        }

        List<Month> months(int current) {
            return IntStream.rangeClosed(1, 12).mapToObj(month -> {
                var values = months.get(month);
                return new Month(month, month <= current || values != null,
                        values == null ? new Money(ZERO, ZERO, ZERO, ZERO) : values.view());
            }).toList();
        }

        Money total() { return total.view(); }

        Gewu gewu() {
            long countGap = signedCount - recognizedCount;
            var amountGap = signedAmount.subtract(recognizedAmount);
            return new Gewu(signedCount, recognizedCount, countGap, signedAmount, recognizedAmount, amountGap,
                    rate(BigDecimal.valueOf(countGap), BigDecimal.valueOf(signedCount)), rate(amountGap, signedAmount));
        }
    }
}
