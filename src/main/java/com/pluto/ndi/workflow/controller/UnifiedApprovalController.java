package com.pluto.ndi.workflow.controller;

import com.pluto.ndi.identity.dto.ApprovalOperationType;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import com.pluto.ndi.workflow.dto.*;
import com.pluto.ndi.workflow.dto.UnifiedApproval.*;
import com.pluto.ndi.workflow.service.UnifiedApprovalService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequestMapping("/api/v1/approvals/unified")
public class UnifiedApprovalController {
    private final UnifiedApprovalService service;
    private final ApiResponseFactory responses;

    public UnifiedApprovalController(UnifiedApprovalService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }

    @GetMapping
    public ApiResponse<WorkflowPage<UnifiedApproval>> list(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam(defaultValue = "inbox") View view,
            @RequestParam(required = false) ApprovalOperationType sourceType,
            @RequestParam(required = false) Status status, @RequestParam(defaultValue = "") @Size(max = 500) String keyword,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return responses.success(service.list(actor.userId(), view, sourceType, status, keyword, page, size));
    }

    @PostMapping("/{id}/withdraw")
    public ApiResponse<Void> withdraw(@AuthenticationPrincipal ActorPrincipal actor, @PathVariable UUID id,
            @Valid @RequestBody WithdrawRequest body) {
        service.withdraw(actor.userId(), id, body);
        return responses.success(null);
    }

    @PostMapping("/{id}/decision")
    public ApiResponse<Void> decide(@AuthenticationPrincipal ActorPrincipal actor, @PathVariable UUID id,
            @Valid @RequestBody DecisionRequest body) {
        service.decide(actor.userId(), id, body);
        return responses.success(null);
    }
}
