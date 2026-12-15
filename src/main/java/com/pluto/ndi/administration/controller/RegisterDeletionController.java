package com.pluto.ndi.administration.controller;

import com.pluto.ndi.administration.dto.RegisterDeletion.Batch;
import com.pluto.ndi.administration.dto.RegisterDeletion.FilteredBatch;
import com.pluto.ndi.administration.dto.RegisterDeletion.Register;
import com.pluto.ndi.administration.dto.RegisterDeletion.Result;
import com.pluto.ndi.administration.service.RegisterDeletionService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/record-deletions")
public class RegisterDeletionController {
    private final RegisterDeletionService service;
    private final ApiResponseFactory responses;

    public RegisterDeletionController(RegisterDeletionService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }

    @PostMapping("/{register}")
    public ApiResponse<Integer> delete(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable Register register, @Valid @RequestBody Batch input) {
        return responses.success(service.delete(actor.userId(), register, input.records(), false).deleted());
    }

    @PostMapping("/{register}/filtered")
    public ApiResponse<Result> deleteFiltered(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable Register register, @Valid @RequestBody FilteredBatch input) {
        return responses.success(service.delete(actor.userId(), register, input.records(), true));
    }
}
