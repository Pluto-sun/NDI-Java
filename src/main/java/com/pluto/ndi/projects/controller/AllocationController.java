package com.pluto.ndi.projects.controller;

import com.pluto.ndi.projects.dto.Allocation.*;
import com.pluto.ndi.projects.service.BenchmarkService;
import com.pluto.ndi.projects.service.DigitalMappingService;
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
public class AllocationController {
    private static final String DICTIONARY = "/admin/digital-product-mappings";
    private final ApiResponseFactory api;
    private final BenchmarkService benchmarks;
    private final DigitalMappingService mappings;

    public AllocationController(ApiResponseFactory api, BenchmarkService benchmarks, DigitalMappingService mappings) {
        this.api = api;
        this.benchmarks = benchmarks;
        this.mappings = mappings;
    }

    @GetMapping("/benchmarks")
    public ApiResponse<?> list(@AuthenticationPrincipal ActorPrincipal actor, @ModelAttribute Filter filter,
            @RequestParam(defaultValue="0") @Min(0) int page, @RequestParam(defaultValue="20") @Min(1) @Max(200) int size,
            @RequestParam(required=false) String sortField, @RequestParam(required=false) String sortDirection) {
        return api.success(benchmarks.list(actor.userId(),filter,page,size,sortField,sortDirection));
    }

    @GetMapping("/benchmarks/audit-logs")
    public ApiResponse<?> audit(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam(defaultValue="0") @Min(0) int page, @RequestParam(defaultValue="20") @Min(1) @Max(200) int size) {
        return api.success(benchmarks.audit(actor.userId(),page,size));
    }

    @PostMapping("/benchmarks/assign")
    public ApiResponse<?> assign(@AuthenticationPrincipal ActorPrincipal actor, @Valid @RequestBody Assign input) {
        return api.success(benchmarks.assign(actor.userId(),input));
    }

    @GetMapping(DICTIONARY)
    public ApiResponse<?> mappings(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam(required=false) String keyword, @RequestParam(required=false) Boolean enabled,
            @RequestParam(required=false) @Pattern(regexp="格物工业互联网平台|工业大数据平台") String targetPlatform,
            @RequestParam(defaultValue="0") @Min(0) int page, @RequestParam(defaultValue="20") @Min(1) @Max(200) int size) {
        return api.success(mappings.list(actor.userId(),keyword,enabled,targetPlatform,page,size));
    }

    @PostMapping(DICTIONARY)
    public ApiResponse<?> create(@AuthenticationPrincipal ActorPrincipal actor, @Valid @RequestBody MappingWrite input) {
        return api.success(mappings.create(actor.userId(),input));
    }

    @PutMapping(DICTIONARY+"/{id}")
    public ApiResponse<?> edit(@AuthenticationPrincipal ActorPrincipal actor, @PathVariable UUID id,
            @Valid @RequestBody MappingWrite input) {
        return api.success(mappings.edit(actor.userId(),id,input));
    }

    @PatchMapping(DICTIONARY+"/{id}/toggle")
    public ApiResponse<?> toggle(@AuthenticationPrincipal ActorPrincipal actor, @PathVariable UUID id,
            @Valid @RequestBody Toggle input) {
        return api.success(mappings.toggle(actor.userId(),id,input));
    }

    @DeleteMapping(DICTIONARY+"/{id}")
    public ApiResponse<?> delete(@AuthenticationPrincipal ActorPrincipal actor, @PathVariable UUID id,
            @RequestParam long version) {
        return api.success(mappings.delete(actor.userId(),id,version));
    }
}
