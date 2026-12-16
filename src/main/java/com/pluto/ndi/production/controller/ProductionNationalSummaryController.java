package com.pluto.ndi.production.controller;

import com.pluto.ndi.production.domain.SchedulingOverview;
import com.pluto.ndi.production.service.SchedulingOverviewService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/production")
public class ProductionNationalSummaryController {
    private final SchedulingOverviewService service;
    private final ApiResponseFactory responses;
    public ProductionNationalSummaryController(SchedulingOverviewService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }
    @GetMapping("/national-summary")
    public ApiResponse<SchedulingOverview> nationalSummary(Authentication auth) {
        return responses.success(service.nationalSummary(actor(auth)));
    }
    @GetMapping("/cockpit/overview")
    public ApiResponse<SchedulingOverview> annualOverview(Authentication auth, @RequestParam int year) {
        return responses.success(service.loadYear(actor(auth), year));
    }
    private java.util.UUID actor(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof ActorPrincipal actor))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        return actor.userId();
    }
}
