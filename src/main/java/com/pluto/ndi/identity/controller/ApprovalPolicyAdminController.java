package com.pluto.ndi.identity.controller;

import com.pluto.ndi.identity.dto.ApprovalPolicySaveRequest;
import com.pluto.ndi.identity.dto.ApprovalPolicySnapshot;
import com.pluto.ndi.identity.service.ApprovalPolicyService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/approval-policies")
public class ApprovalPolicyAdminController {

    private final ApprovalPolicyService service;
    private final ApiResponseFactory responses;

    public ApprovalPolicyAdminController(ApprovalPolicyService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<ApprovalPolicySnapshot>> get(
            @AuthenticationPrincipal ActorPrincipal actor) {
        return response(service.getSnapshot(actor.userId()));
    }

    @PutMapping
    public ResponseEntity<ApiResponse<ApprovalPolicySnapshot>> save(
            @AuthenticationPrincipal ActorPrincipal actor,
            @Valid @RequestBody ApprovalPolicySaveRequest request) {
        return response(service.savePolicies(actor.userId(), request));
    }

    private <T> ResponseEntity<ApiResponse<T>> response(T data) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(responses.success(data));
    }
}
