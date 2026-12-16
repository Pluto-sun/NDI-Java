package com.pluto.ndi.projects.controller;

import com.pluto.ndi.projects.service.ProjectDashboard;
import com.pluto.ndi.projects.service.ProjectDashboardService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/projects/national-summary")
public class ProjectNationalSummaryController {
    private final ProjectDashboardService service;
    private final ApiResponseFactory responses;
    public ProjectNationalSummaryController(ProjectDashboardService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }
    @GetMapping
    public ApiResponse<ProjectDashboard> load(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof ActorPrincipal actor))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        return responses.success(service.nationalSummary(actor.userId()));
    }
}
