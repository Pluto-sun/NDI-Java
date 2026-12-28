package com.pluto.ndi.formal.controller;

import com.pluto.ndi.formal.dto.FormalDeletion.Preview;
import com.pluto.ndi.formal.dto.FormalDeletion.Result;
import com.pluto.ndi.formal.service.FormalDeletionService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class FormalDeletionController {
    private final FormalDeletionService service;
    private final ApiResponseFactory api;

    public FormalDeletionController(FormalDeletionService service, ApiResponseFactory api) {
        this.service = service;
        this.api = api;
    }

    @PostMapping("/api/v1/formal-projects/delete-preview")
    public ApiResponse<Preview> preview(@AuthenticationPrincipal ActorPrincipal actor,
                                        @RequestParam MultiValueMap<String, String> query) {
        return api.success(service.preview(actor.userId(), query));
    }

    @PostMapping("/api/v1/formal-projects/delete-filtered")
    public ApiResponse<Result> delete(@AuthenticationPrincipal ActorPrincipal actor,
                                      @RequestParam MultiValueMap<String, String> query,
                                      @RequestBody(required = false) byte[] body) {
        return api.success(service.delete(actor.userId(), query, body));
    }
}
