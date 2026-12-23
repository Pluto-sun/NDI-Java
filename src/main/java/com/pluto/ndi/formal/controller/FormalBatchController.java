package com.pluto.ndi.formal.controller;

import com.pluto.ndi.formal.dto.FormalBatch.Confirm;
import com.pluto.ndi.formal.dto.FormalWrite.Target;
import com.pluto.ndi.formal.service.FormalBatchService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.io.IOException;
import java.util.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/formal-projects")
@Validated
public class FormalBatchController {
    private final FormalBatchService service;
    private final ApiResponseFactory api;

    public FormalBatchController(FormalBatchService service,ApiResponseFactory api) {
        this.service=service;
        this.api=api;
    }

    @GetMapping(value="/imports/template",produces="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    public byte[] template(@AuthenticationPrincipal ActorPrincipal actor) {
        return service.template(actor.userId());
    }

    @PostMapping(value="/imports/preview",consumes="multipart/form-data")
    public ApiResponse<?> preview(@AuthenticationPrincipal ActorPrincipal actor,@RequestParam MultipartFile file)
            throws IOException {
        return api.success(service.preview(actor.userId(),file.getBytes()));
    }

    @PostMapping("/imports/{id}/confirm")
    public ApiResponse<?> confirm(@AuthenticationPrincipal ActorPrincipal actor,@PathVariable UUID id,
                                  @Valid @RequestBody Confirm request) {
        return api.success(service.confirm(actor.userId(),id,request));
    }

    @PostMapping("/batch-delete")
    public ApiResponse<?> delete(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestBody @NotEmpty List<@NotNull @Valid Target> selection) {
        return api.success(service.delete(actor.userId(),selection));
    }
}
