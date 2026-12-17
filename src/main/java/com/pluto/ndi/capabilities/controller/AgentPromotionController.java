package com.pluto.ndi.capabilities.controller;

import com.pluto.ndi.capabilities.IntelligenceService;
import com.pluto.ndi.capabilities.dto.AgentPromotionRequest;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/capability/agents-development")
public class AgentPromotionController {
    private final IntelligenceService service;
    private final ApiResponseFactory responses;
    public AgentPromotionController(IntelligenceService service, ApiResponseFactory responses) {
        this.service = service; this.responses = responses;
    }
    @PostMapping("/{id}/promote-live")
    public ApiResponse<IntelligenceService.Entry> promote(Authentication authentication, @PathVariable UUID id,
            @Valid @RequestBody AgentPromotionRequest request) {
        if (authentication == null || !(authentication.getPrincipal() instanceof ActorPrincipal actor))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        return responses.success(service.promoteLive(actor.userId(), id, request.version(), new IntelligenceService.Input(request.entry().provinceId(), request.entry().fields())));
    }
}
