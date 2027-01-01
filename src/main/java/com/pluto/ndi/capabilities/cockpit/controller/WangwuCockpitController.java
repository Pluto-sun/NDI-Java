package com.pluto.ndi.capabilities.cockpit.controller;

import com.pluto.ndi.capabilities.cockpit.domain.WangwuOverview;
import com.pluto.ndi.capabilities.cockpit.service.WangwuCockpitService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/capability/wangwu-cockpit")
public class WangwuCockpitController {
    private final WangwuCockpitService service;
    private final ApiResponseFactory responses;
    public WangwuCockpitController(WangwuCockpitService service, ApiResponseFactory responses) {
        this.service=service; this.responses=responses;
    }
    @GetMapping
    public ApiResponse<WangwuOverview> overview(Authentication auth,
            @RequestParam org.springframework.util.MultiValueMap<String, String> query) {
        if(auth==null || !(auth.getPrincipal() instanceof ActorPrincipal principal))
            throw com.pluto.ndi.capabilities.util.CapabilityErrors.forbidden();
        return responses.success(service.overview(principal.userId(), query.get("year")));
    }
}
