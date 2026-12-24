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

    @PostMapping("/preview")
    public ApiResponse<Preview> preview(@AuthenticationPrincipal ActorPrincipal actor, @Valid @RequestBody Pair pair) {
        return api.success(service.preview(actor.userId(), pair));
    }
}
