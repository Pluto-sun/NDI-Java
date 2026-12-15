package com.pluto.ndi.identity.controller;

import com.pluto.ndi.identity.dto.RolePermissionCatalog;
import com.pluto.ndi.identity.dto.RolePermissionCatalog.Configuration;
import com.pluto.ndi.identity.dto.RolePermissionChange;
import com.pluto.ndi.identity.service.RolePermissionConfigurationService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/role-permissions")
public class RolePermissionController {
    private static final String ROLE_CODE = "[A-Z][A-Z0-9_]{0,63}";
    private final RolePermissionConfigurationService service;
    private final ApiResponseFactory responses;

    public RolePermissionController(RolePermissionConfigurationService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<RolePermissionCatalog>> list(@AuthenticationPrincipal ActorPrincipal actor) {
        return response(service.list(actor.userId()));
    }

    @GetMapping("/{roleCode}")
    public ResponseEntity<ApiResponse<Configuration>> get(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable @Pattern(regexp = ROLE_CODE) String roleCode) {
        return response(service.get(actor.userId(), roleCode));
    }

    @PutMapping("/{roleCode}")
    public ResponseEntity<ApiResponse<Configuration>> replace(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable @Pattern(regexp = ROLE_CODE) String roleCode,
            @Valid @RequestBody RolePermissionChange.Replace body) {
        return response(service.replace(actor.userId(), roleCode, body));
    }

    @PostMapping("/{roleCode}/reset")
    public ResponseEntity<ApiResponse<Configuration>> reset(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable @Pattern(regexp = ROLE_CODE) String roleCode,
            @Valid @RequestBody RolePermissionChange.Reset body) {
        return response(service.reset(actor.userId(), roleCode, body));
    }

    private <T> ResponseEntity<ApiResponse<T>> response(T data) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(responses.success(data));
    }
}
