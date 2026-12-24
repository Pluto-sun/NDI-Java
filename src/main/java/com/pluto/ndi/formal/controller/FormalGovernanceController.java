package com.pluto.ndi.formal.controller;

import com.pluto.ndi.formal.dto.FormalGovernance.*;
import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueBackfillReport;
import com.pluto.ndi.formal.service.FormalGovernanceService;
import com.pluto.ndi.formal.service.FormalRevenueBackfillService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/formal-projects/governance")
public class FormalGovernanceController {
    private final FormalGovernanceService service;
    private final FormalRevenueBackfillService backfill;
    private final ApiResponseFactory api;

    public FormalGovernanceController(FormalGovernanceService service,FormalRevenueBackfillService backfill,
                                      ApiResponseFactory api) {
        this.service=service;
        this.backfill=backfill;
        this.api=api;
    }

    @GetMapping("/overview")
    public ApiResponse<Overview> overview(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam(required=false) String keyword,@RequestParam(required=false) UUID province) {
        return api.success(service.overview(actor.userId(),keyword,province));
    }

    @PostMapping("/attribution-conflict/{id}/resolve")
    public ApiResponse<Sync> resolve(@AuthenticationPrincipal ActorPrincipal actor,@PathVariable UUID id,
                                     @Valid @RequestBody Province request) {
        return api.success(service.resolve(actor.userId(),id,request.provinceId()));
    }

    @PostMapping("/backfill")
    public ApiResponse<RevenueBackfillReport> backfill(@AuthenticationPrincipal ActorPrincipal actor) {
        return api.success(backfill.visibleReport(actor.userId(),backfill.triggerManual(actor.userId())));
    }

    @PostMapping("/invalid-biz-no/{id}/fix")
    public ApiResponse<Sync> business(@AuthenticationPrincipal ActorPrincipal actor,@PathVariable UUID id,
                                      @Valid @RequestBody Business request) {
        return api.success(service.business(actor.userId(),id,request.businessNo()));
    }

    @PostMapping("/missing-province/{id}/fix")
    public ApiResponse<Sync> province(@AuthenticationPrincipal ActorPrincipal actor,@PathVariable UUID id,
                                      @Valid @RequestBody Province request) {
        return api.success(service.province(actor.userId(),id,request.provinceId()));
    }

    @PostMapping("/negative-net/{id}/recalculate")
    public ApiResponse<Sync> recalculate(@AuthenticationPrincipal ActorPrincipal actor,@PathVariable UUID id) {
        return api.success(service.recalculate(actor.userId(),id));
    }
}
