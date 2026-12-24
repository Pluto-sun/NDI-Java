package com.pluto.ndi.workflow.controller;

import com.pluto.ndi.projects.service.ProjectNotificationCounts;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import com.pluto.ndi.workflow.dto.*;
import com.pluto.ndi.workflow.dto.UnifiedNotification.*;
import com.pluto.ndi.workflow.service.UnifiedNotificationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequestMapping("/api/v1")
public class UnifiedNotificationController {
    private final UnifiedNotificationService service;
    private final ApiResponseFactory responses;

    public UnifiedNotificationController(UnifiedNotificationService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }

    @GetMapping("/projects/notification-counts")
    public ApiResponse<ProjectNotificationCounts> counts(@AuthenticationPrincipal ActorPrincipal actor,
            jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return responses.success(service.counts(actor.userId()));
    }

    @GetMapping("/notifications/unified")
    public ApiResponse<WorkflowPage<UnifiedNotification>> list(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam(required = false) Source sourceType, @RequestParam(required = false) Boolean read,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return responses.success(service.list(actor.userId(), sourceType, read, page, size));
    }

    @PostMapping("/notifications/unified/{id}/read")
    public ApiResponse<Void> read(@AuthenticationPrincipal ActorPrincipal actor, @PathVariable UUID id,
            @Valid @RequestBody ReadRequest body) {
        service.read(actor.userId(), id, body.sourceType());
        return responses.success(null);
    }
}
