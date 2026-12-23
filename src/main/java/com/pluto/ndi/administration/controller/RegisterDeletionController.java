package com.pluto.ndi.administration.controller;

import com.pluto.ndi.administration.dto.RegisterDeletion.Batch;
import com.pluto.ndi.administration.dto.RegisterDeletion.Result;
import com.pluto.ndi.administration.dto.RegisterDeletion.Register;
import com.pluto.ndi.administration.service.RegisterDeletionService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import jakarta.validation.Valid;
import com.pluto.ndi.administration.dto.RegisterDeletion.Selected;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@org.springframework.validation.annotation.Validated
public class RegisterDeletionController {
    private final RegisterDeletionService service;
    private final ApiResponseFactory responses;

    public RegisterDeletionController(RegisterDeletionService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }

    @PostMapping("/api/v1/opportunities/batch-delete")
    public ApiResponse<Result> deleteOpportunities(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestBody @jakarta.validation.constraints.NotEmpty @jakarta.validation.constraints.Size(max = 100)
            java.util.List<@Valid @jakarta.validation.constraints.NotNull Selected> records) {
        return responses.success(new Result("APPLIED", service.delete(actor.userId(), Register.PROJECTS, records)));
    }

    @PostMapping("/api/v1/record-deletions/{register}")
    public ApiResponse<Integer> delete(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable Register register, @Valid @RequestBody Batch input) {
        return responses.success(service.delete(actor.userId(), register, input.records()));
    }
}
