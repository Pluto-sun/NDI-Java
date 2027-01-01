package com.pluto.ndi.projects.service;

import com.pluto.ndi.identity.service.CockpitProvinces;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectActor;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.organization.service.RegionAdcodeCatalog;
import com.pluto.ndi.projects.domain.ProjectDashboardActivity;
import com.pluto.ndi.projects.domain.ProjectDashboardFilter;
import com.pluto.ndi.projects.domain.ProjectDashboardPart;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.ProjectStage;
import com.pluto.ndi.projects.repository.ProjectDashboardActivityRepository;
import com.pluto.ndi.projects.repository.ProjectDashboardRepository;
import com.pluto.ndi.projects.repository.ProjectDashboardRepository.Bucket;
import com.pluto.ndi.shared.web.BusinessException;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;
import java.util.function.Function;
import java.util.function.ToLongFunction;
import java.util.stream.Collectors;

@Service
public class ProjectDashboardService {
    private final CockpitProvinces cockpit;
    private final IdentityDirectory identities;
    private final OrganizationDirectory organizations;
    private final ProjectDashboardRepository repository;
    private final ProjectDashboardActivityRepository activities;
    private final ProjectResponsiblePersonStore people;
    private final RegionAdcodeCatalog adcodes;
    private final com.pluto.ndi.projects.repository.ProjectMonthlySnapshotRepository snapshots;
    private final com.pluto.ndi.projects.mapper.ProjectTrendImportMapper supplements;
    private final java.time.Clock clock;

    public ProjectDashboardService(
            IdentityDirectory identities,
            OrganizationDirectory organizations,
            ProjectDashboardRepository repository,
            ProjectDashboardActivityRepository activities,
            ProjectResponsiblePersonStore people, RegionAdcodeCatalog adcodes,
            com.pluto.ndi.projects.repository.ProjectMonthlySnapshotRepository snapshots, java.time.Clock clock,
            com.pluto.ndi.projects.mapper.ProjectTrendImportMapper supplements,
            CockpitProvinces cockpit) {
        this.cockpit = cockpit;
        this.identities = identities;
        this.organizations = organizations;
        this.repository = repository;
        this.activities = activities;
        this.people = people;
        this.adcodes = adcodes;
        this.snapshots = snapshots;
        this.clock = clock;
        this.supplements = supplements;
    }

    @Transactional(readOnly = true)
    public ProjectDashboard nationalSummary(UUID actorId) {
        identities.findProjectActor(actorId).filter(ProjectActor::enabled)
                .orElseThrow(() -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
        if (!identities.hasPermission(actorId, "opportunities:view"))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        var now = java.time.YearMonth.now(clock.withZone(java.time.ZoneId.of("Asia/Shanghai")));
        var filter = new ProjectDashboardFilter(now.withMonth(1), now.withMonth(12), null, "", "", false);
        var scope = new com.pluto.ndi.identity.service.ProjectDataScope(
                com.pluto.ndi.identity.service.ProjectDataScope.Level.NATIONAL, null);
        var rows = repository.summarize(scope, filter);
        var stages = Arrays.stream(ProjectStage.values()).filter(ProjectStage::current).filter(stage -> stage != ProjectStage.TERMINATED)
                .map(stage -> new ProjectDashboard.Stage(stage.name(), summarize(rows.stream()
                        .filter(row -> row.stage().equals(stage.name())).toList()))).toList();
        return new ProjectDashboard(filter.from(), filter.to(), summarize(rows), stages, List.of(), List.of(), null);
    }

    @Transactional(readOnly = true)
    public List<ProjectDashboardActivity> activities(UUID actorId, ProjectDashboardFilter filter) {
        var actor =
                identities
                        .findProjectActor(actorId)
                        .filter(ProjectActor::enabled)
                        .orElseThrow(
                                () -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
        var scope =
                identities
                        .findPermissionScope(actor.id(), "cockpit.projects:view")
                        .orElseThrow(
                                () -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
        var result = activities.recent(cockpit.filter(scope), filter);
        var personnel =
                people.find(
                        result.stream()
                                .map(ProjectDashboardActivity::projectId)
                                .distinct()
                                .toList());
        return result.stream()
                .map(
                        item ->
                                item.withResponsibleNames(
                                        personnel.getOrDefault(item.projectId(), List.of()).stream()
                                                .map(
                                                        com.pluto.ndi.projects.domain
                                                                        .ProjectResponsiblePerson
                                                                ::name)
                                                .collect(Collectors.joining("；"))))
                .toList();
    }

    @Transactional(readOnly = true)
    public ProjectDashboard view(UUID actorId, ProjectDashboardFilter filter) {
        return view(actorId, filter, ProjectDashboardPart.ALL);
    }

    @Transactional(readOnly = true)
    public ProjectDashboard view(
            UUID actorId, ProjectDashboardFilter filter, ProjectDashboardPart part) {
        var actor =
                identities
                        .findProjectActor(actorId)
                        .filter(ProjectActor::enabled)
                        .orElseThrow(
                                () -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
        var scope =
                identities
                        .findPermissionScope(actor.id(), "cockpit.projects:view")
                        .orElseThrow(
                                () -> new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN));
        var view = cockpit.view(scope);
        scope = view.apply(scope);
        if (part == ProjectDashboardPart.TREND) {
            var currentMonth = java.time.YearMonth.now(clock.withZone(java.time.ZoneId.of("Asia/Shanghai")));
            var trend = new ArrayList<ProjectDashboard.Month>();
            for (var month = filter.from(); !month.isAfter(filter.to()); month = month.plusMonths(1)) {
                boolean live = month.equals(currentMonth);
                boolean hasRealRows = month.isBefore(currentMonth) && snapshots.hasSnapshots(month);
                boolean realComplete = month.isBefore(currentMonth) && snapshots.isComplete(month);
                boolean imported = month.isBefore(currentMonth) && !hasRealRows && supplements.isComplete(month);
                boolean complete = hasRealRows ? realComplete : (realComplete && !imported);
                boolean partial = hasRealRows && !realComplete;
                String source = complete ? "SNAPSHOT" : live ? "LIVE" : partial ? "PARTIAL" : imported ? "IMPORTED" : "MISSING";
                trend.add(new ProjectDashboard.Month(month, summarize(List.of()), List.of(), source,
                        complete || live ? snapshots.productTrend(month, live, scope, filter)
                                : imported ? supplements.productTrend(month, scope, filter) : List.of()));
            }
            return new ProjectDashboard(filter.from(), filter.to(), summarize(List.of()), List.of(), List.of(), trend, view.names());
        }
        var rows = repository.summarize(scope, filter);
        var stages =
                part == ProjectDashboardPart.ALL || part == ProjectDashboardPart.OVERVIEW
                        ? Arrays.stream(ProjectStage.values()).filter(ProjectStage::current)
                                .filter(
                                        stage ->
                                                filter.includeTerminated()
                                                        || stage != ProjectStage.TERMINATED)
                                .map(
                                        stage ->
                                                new ProjectDashboard.Stage(
                                                        stage.name(),
                                                        summarize(
                                                                rows.stream()
                                                                        .filter(
                                                                                row ->
                                                                                        row.stage()
                                                                                                .equals(
                                                                                                        stage
                                                                                                                .name()))
                                                                        .toList())))
                                .toList()
                        : List.<ProjectDashboard.Stage>of();
        var names =
                part == ProjectDashboardPart.ALL || part == ProjectDashboardPart.REGIONS
                        ? organizations.findProvinceNames(
                                rows.stream().map(Bucket::provinceId).distinct().toList())
                        : Map.<UUID, String>of();
        var cityNames = names.isEmpty() ? Map.<UUID, String>of()
                : organizations.findCityNames(rows.stream().map(Bucket::cityId).filter(Objects::nonNull).distinct().toList());
        var provinces =
                part == ProjectDashboardPart.ALL || part == ProjectDashboardPart.REGIONS
                        ? rows.stream()
                                .collect(Collectors.groupingBy(Bucket::provinceId))
                                .entrySet()
                                .stream()
                                .map(
                                        entry ->
                                                region(entry.getKey(), names.getOrDefault(entry.getKey(), "未知省分"),
                                                        entry.getValue(), cityNames))
                                .sorted(
                                        Comparator.comparing(
                                                        (ProjectDashboard.Region region) ->
                                                                region.summary().totalAmount())
                                                .reversed()
                                                .thenComparing(region -> region.id().toString()))
                                .toList()
                        : List.<ProjectDashboard.Region>of();
        var trend = new ArrayList<ProjectDashboard.Month>();
        for (var month = filter.from();
                (part == ProjectDashboardPart.ALL || part == ProjectDashboardPart.TREND)
                        && !month.isAfter(filter.to());
                month = month.plusMonths(1)) {
            var selected = month;
            var monthlyRows = rows.stream().filter(row -> row.month().equals(selected)).toList();
            var stageRows = monthlyRows.stream().collect(Collectors.groupingBy(Bucket::stage));
            var monthlyStages = stageRows.entrySet().stream()
                    .map(entry -> new ProjectDashboard.Stage(entry.getKey(), summarize(entry.getValue()))).toList();
            trend.add(new ProjectDashboard.Month(month, summarize(monthlyRows), monthlyStages));
        }
        return new ProjectDashboard(
                filter.from(), filter.to(), summarize(rows), stages, provinces, trend, view.names());
    }

    private ProjectDashboard.Region region(UUID id, String name, List<Bucket> rows, Map<UUID, String> cityNames) {
        var cities = rows.stream().filter(row -> row.cityId() != null).collect(Collectors.groupingBy(Bucket::cityId)).entrySet().stream()
                .map(entry -> {
                    var cityName = cityNames.getOrDefault(entry.getKey(), "未知地市");
                    return new ProjectDashboard.Region(entry.getKey(), cityName, adcodes.city(name, cityName),
                            summarize(entry.getValue()), List.of());
                }).toList();
        return new ProjectDashboard.Region(id, name, adcodes.province(name), summarize(rows), cities);
    }

    static ProjectDashboard.Summary summarize(List<Bucket> rows) {
        return new ProjectDashboard.Summary(
                count(rows, Bucket::count),
                amount(rows, Bucket::amount),
                rows.stream().map(Bucket::provinceId).distinct().count(),
                value(rows, Bucket::networkCount, Bucket::networkAmount),
                value(rows, Bucket::digitalCount, Bucket::gewuAmount),
                value(rows, Bucket::intelligentCount, row -> row.bigDataAmount().add(row.wangwuAmount())),
                value(rows, Bucket::gewuCount, Bucket::gewuAmount),
                value(rows, Bucket::bigDataCount, Bucket::bigDataAmount),
                value(rows, Bucket::wangwuCount, Bucket::wangwuAmount));
    }

    private static long count(List<Bucket> rows, ToLongFunction<Bucket> field) {
        return rows.stream().mapToLong(field).sum();
    }

    private static BigDecimal amount(List<Bucket> rows, Function<Bucket, BigDecimal> field) {
        return rows.stream().map(field).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static ProjectDashboard.Value value(
            List<Bucket> rows, ToLongFunction<Bucket> count, Function<Bucket, BigDecimal> amount) {
        return new ProjectDashboard.Value(count(rows, count), amount(rows, amount));
    }
}
