package com.pluto.ndi.formal.controller;

import com.pluto.ndi.formal.dto.FormalMerge.*;
import com.pluto.ndi.formal.service.FormalMergeService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import com.pluto.ndi.formal.service.FormalHistoryService;
import org.springframework.validation.annotation.Validated;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@Validated
@RequestMapping("/api/v1/formal-projects/merges")
public class FormalMergeController {
    private final FormalMergeService service;
    private final ApiResponseFactory api;

    private final FormalHistoryService history;

    @GetMapping
    public ApiResponse<PageResponse<History>> list(@AuthenticationPrincipal ActorPrincipal actor,
            @Valid @ModelAttribute HistoryFilter filter,@RequestParam(defaultValue="0") @Min(0) int page,
            @RequestParam(defaultValue="20") @Min(1) @Max(200) int size) {
        return api.success(history.list(actor.userId(),filter,page,size));
    }

    @PostMapping("/{id}/rollback")
    public ApiResponse<Restored> rollback(@AuthenticationPrincipal ActorPrincipal actor,@PathVariable UUID id,
            @Valid @RequestBody Rollback request) {
        return api.success(history.rollback(actor.userId(),id,request));
    }

    public FormalMergeController(FormalMergeService service, ApiResponseFactory api,FormalHistoryService history) {
        this.history=history;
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
