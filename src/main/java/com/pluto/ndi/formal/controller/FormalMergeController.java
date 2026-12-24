package com.pluto.ndi.formal.controller;

import com.pluto.ndi.formal.dto.FormalMerge.*;
import com.pluto.ndi.formal.service.FormalMergeService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/formal-projects/merges")
public class FormalMergeController {
    private final FormalMergeService service;
    private final ApiResponseFactory api;

    public FormalMergeController(FormalMergeService service, ApiResponseFactory api) {
        this.service = service;
        this.api = api;
    }

    @PostMapping
    public ApiResponse<Submitted> submit(@AuthenticationPrincipal ActorPrincipal actor, @Valid @RequestBody Submit request) {
        return api.success(service.submit(actor.userId(), request));
    }

    @PostMapping("/preview")
    public ApiResponse<Preview> preview(@AuthenticationPrincipal ActorPrincipal actor, @Valid @RequestBody Pair pair) {
        return api.success(service.preview(actor.userId(), pair));
    }
}
