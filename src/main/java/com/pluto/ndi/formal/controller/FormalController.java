package com.pluto.ndi.formal.controller;

import com.pluto.ndi.formal.dto.*;
import com.pluto.ndi.formal.dto.FormalData.*;
import com.pluto.ndi.formal.service.FormalService;
import com.pluto.ndi.shared.excel.ExportColumnSelector;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
@Validated
public class FormalController {
    private final FormalService service;
    private final ApiResponseFactory api;
    public FormalController(FormalService service, ApiResponseFactory api) {
        this.service=service;
        this.api=api;
    }

    @GetMapping("/formal-projects")
    public ApiResponse<?> list(@AuthenticationPrincipal ActorPrincipal actor, @ModelAttribute Filter filter,
            @RequestParam(defaultValue="0") @Min(0) int page, @RequestParam(defaultValue="20") @Min(1) @Max(200) int size,
            @RequestParam(required=false) String sortField, @RequestParam(required=false) String sortDirection) {
        return api.success(service.list(actor.userId(),filter,page,size,sortField,sortDirection));
    }

    @GetMapping("/formal-projects/reference")
    public ApiResponse<?> reference(@AuthenticationPrincipal ActorPrincipal actor) {
        return api.success(service.reference(actor.userId()));
    }

    @GetMapping("/formal-projects/national-kpis")
    public ApiResponse<?> kpi(@AuthenticationPrincipal ActorPrincipal actor) {
        return api.success(service.kpi(actor.userId()));
    }

    @GetMapping("/formal-projects/{id}")
    public ApiResponse<?> detail(@AuthenticationPrincipal ActorPrincipal actor, @PathVariable UUID id) {
        return api.success(service.detail(actor.userId(),id));
    }

    @GetMapping(value="/formal-projects/export",produces="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    public byte[] export(@AuthenticationPrincipal ActorPrincipal actor, @ModelAttribute Filter filter,
                         @RequestParam org.springframework.util.MultiValueMap<String, String> query) {
        return service.export(actor.userId(), filter, ExportColumnSelector.parseQueryFields(query));
    }

    @PostMapping("/formal-projects/check-conflict")
    public ApiResponse<?> conflict(@AuthenticationPrincipal ActorPrincipal actor,@Valid @RequestBody NumberCheck ref) {
        return api.success(service.conflict(actor.userId(),ref));
    }

    @PostMapping("/formal-projects")
    public ApiResponse<?> create(@AuthenticationPrincipal ActorPrincipal actor,@Valid @RequestBody FormalWrite write) {
        return api.success(service.save(actor.userId(),null,write));
    }

    @PutMapping("/formal-projects/{id}")
    public ApiResponse<?> edit(@AuthenticationPrincipal ActorPrincipal actor,@PathVariable UUID id,
                               @Valid @RequestBody FormalWrite write) {
        return api.success(service.save(actor.userId(),id,write));
    }

    @PatchMapping("/formal-projects/{id}/unified-name")
    public ApiResponse<?> rename(@AuthenticationPrincipal ActorPrincipal actor,@PathVariable UUID id,
                                 @Valid @RequestBody Rename name) {
        return api.success(service.rename(actor.userId(),id,name));
    }

    @GetMapping("/approvals/formal-projects")
    public ApiResponse<?> tickets(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam(defaultValue="inbox") @Pattern(regexp="inbox|submitted|records") String view,
            @RequestParam(required=false) @Pattern(regexp="MERGE") String type,
            @RequestParam(defaultValue="0") @Min(0) int page,@RequestParam(defaultValue="20") @Min(1) @Max(200) int size) {
        return api.success(service.tickets(actor.userId(),view,type,page,size));
    }

    @GetMapping("/approvals/formal-projects/{id}")
    public ApiResponse<?> approval(@AuthenticationPrincipal ActorPrincipal actor,@PathVariable UUID id) {
        return api.success(service.approval(actor.userId(),id));
    }

    @PostMapping("/approvals/formal-projects/{id}/decision")
    public ApiResponse<?> decide(@AuthenticationPrincipal ActorPrincipal actor,@PathVariable UUID id,
                                 @Valid @RequestBody Decision decision) {
        return api.success(service.decide(actor.userId(),id,decision));
    }
}
