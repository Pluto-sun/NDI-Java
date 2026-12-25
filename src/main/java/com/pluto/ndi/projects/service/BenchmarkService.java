package com.pluto.ndi.projects.service;

import com.pluto.ndi.formal.service.FormalBenchmarkService;
import com.pluto.ndi.identity.service.*;
import com.pluto.ndi.organization.service.ImportLocations;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.projects.domain.ApprovalStatus;
import com.pluto.ndi.projects.dto.Allocation.*;
import com.pluto.ndi.projects.mapper.BenchmarkMapper;
import com.pluto.ndi.projects.repository.*;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.PageResponse;
import java.time.Clock;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import static com.pluto.ndi.projects.dto.AllocationError.*;

@Service
@Transactional(readOnly=true)
public class BenchmarkService {
    private final IdentityDirectory identity;
    private final OrganizationDirectory organizations;
    private final BenchmarkMapper queries;
    private final FormalBenchmarkService formal;
    private final ProjectRepository projects;
    private final ProjectApprovalRequestRepository approvals;
    private final AuditWriter audit;
    private final Clock clock;

    public BenchmarkService(IdentityDirectory identity, OrganizationDirectory organizations,
            BenchmarkMapper queries, FormalBenchmarkService formal,
            ProjectRepository projects, ProjectApprovalRequestRepository approvals, AuditWriter audit, Clock clock) {
        this.identity = identity;
        this.organizations = organizations;
        this.queries = queries;
        this.formal = formal;
        this.projects = projects;
        this.approvals = approvals;
        this.audit = audit;
        this.clock = clock;
    }

    private ProjectDataScope scope(UUID actor, String key) {
        return identity.findPermissionScope(actor,key).orElseThrow(DENIED::error);
    }

    private Scope view(ProjectDataScope s) {
        boolean city = s.level() == ProjectDataScope.Level.CITY;
        return new Scope(s.level() == ProjectDataScope.Level.NATIONAL,s.provinceIds(),
                city ? null : s.additionalCityProvince(),city ? s.organizationId() : s.additionalCity());
    }

    public BenchmarkPage list(UUID actor, Filter filter, int page, int size) {
        return list(actor, filter, page, size, null, null);
    }

    public BenchmarkPage list(UUID actor, Filter filter, int page, int size,
            String sortField, String sortDirection) {
        var scope = scope(actor, "benchmarks:view");
        var rows = queries.list(view(scope), filter, page, size, sortField, sortDirection);
        var provinces = ImportLocations.enabled(organizations, scope::contains).provinces().stream()
                .map(p -> new BenchmarkProvince(p.id(), p.name())).toList();
        return new BenchmarkPage(rows.items(), rows.page(), rows.size(), rows.totalElements(),
                rows.totalPages(), provinces);
    }

    public PageResponse<Audit> audit(UUID actor, int page, int size) {
        return queries.audit(view(scope(actor, "benchmarks:view")), page, size);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Result assign(UUID actor, Assign request) {
        var scope = scope(actor,"benchmarks:edit");
        var ordered = new TreeSet<>(Comparator.comparing(Target::entityType).thenComparing(Target::id));
        ordered.addAll(request.targets());
        if (ordered.size() != request.targets().size()) throw INVALID.error();
        int affected = 0;
        for (Target target : ordered) {
            boolean changed = target.entityType() == Kind.FORMAL
                    ? formal.assign(actor,target.id(),target.version(),request.benchmark())
                    : opportunity(actor,scope,target,request.benchmark());
            if (changed) affected++;
        }
        return new Result("APPLIED",affected,ordered.size()-affected);
    }

    private boolean opportunity(UUID actor, ProjectDataScope scope, Target target, boolean value) {
        var project = projects.findLockedById(target.id()).orElseThrow(MISSING::error);
        if (!scope.contains(project.provinceId(),project.cityId())) throw DENIED.error();
        if (project.versionNo() != target.version()
                || approvals.existsByProjectIdAndStatus(target.id(),ApprovalStatus.PENDING)) throw CONFLICT.error();
        boolean before = project.coCreationBenchmark();
        if (before == value) return false;
        project.assignBenchmark(value,actor,clock.instant());
        audit.record(actor,"PROJECT",target.id(),"BENCHMARK",Map.of("before",before,"after",value));
        return true;
    }
}
