package com.pluto.ndi.formal.controller;

import com.pluto.ndi.formal.dto.FormalRevenueSyncDtos.RevenueBackfillReport;
import com.pluto.ndi.formal.service.FormalRevenueBackfillService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 存量历史计收回填运维接口（仅 SYSTEM_ADMIN 可访问）。 */
@RestController
@RequestMapping("/api/v1/admin/formal-projects/revenue-backfill")
public class FormalBackfillController {

    private final FormalRevenueBackfillService service;
    private final ApiResponseFactory api;

    public FormalBackfillController(FormalRevenueBackfillService service, ApiResponseFactory api) {
        this.service = service;
        this.api = api;
    }

    @PostMapping
    public ApiResponse<RevenueBackfillReport> triggerFormalRevenueBackfill(
            @AuthenticationPrincipal ActorPrincipal actor) {
        return api.success(service.triggerManual(actor.userId()));
    }

    @GetMapping("/latest")
    public ApiResponse<RevenueBackfillReport> getLatestFormalRevenueBackfill(
            @AuthenticationPrincipal ActorPrincipal actor) {
        return api.success(service.getLatest(actor.userId()));
    }
}
