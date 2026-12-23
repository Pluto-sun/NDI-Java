package com.pluto.ndi.revenue.controller;

import com.pluto.ndi.revenue.dto.RevenueDeletion.*;
import com.pluto.ndi.revenue.service.RevenueDeletionService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/revenue/entries")
public class RevenueDeletionController {
    private final RevenueDeletionService service;
    private final ApiResponseFactory responses;

    public RevenueDeletionController(RevenueDeletionService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }

    @PostMapping("/delete-preview")
    public ApiResponse<Preview> preview(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam MultiValueMap<String, String> query) {
        return responses.success(service.preview(actor.userId(), query));
    }

    @PostMapping("/delete-filtered")
    public ApiResponse<Result> delete(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam MultiValueMap<String, String> query, @RequestBody(required = false) byte[] body) {
        return responses.success(service.delete(actor.userId(), query, body));
    }
}
