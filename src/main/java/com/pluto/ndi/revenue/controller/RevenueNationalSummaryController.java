package com.pluto.ndi.revenue.controller;

import com.pluto.ndi.revenue.dto.RevenueNationalSummary;
import com.pluto.ndi.revenue.service.RevenueAnnualOverviewService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/revenue")
public class RevenueNationalSummaryController {
    private final RevenueAnnualOverviewService service;
    private final ApiResponseFactory responses;
    public RevenueNationalSummaryController(RevenueAnnualOverviewService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }
    @GetMapping("/national-summary")
    public ApiResponse<RevenueNationalSummary> load(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof ActorPrincipal actor))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        return responses.success(service.nationalSummary(actor.userId()));
    }
    @GetMapping("/cockpit/annual-overview")
    public ApiResponse<com.pluto.ndi.revenue.domain.RevenueAnnualOverview> annualOverview(Authentication auth,
            @RequestParam org.springframework.util.MultiValueMap<String, String> query) {
        if (auth == null || !(auth.getPrincipal() instanceof ActorPrincipal actor))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        return responses.success(service.load(actor.userId(), query.get("year")));
    }
}
