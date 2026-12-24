package com.pluto.ndi.administration.controller;

import com.pluto.ndi.administration.dto.ImportTemplateRequest;
import com.pluto.ndi.administration.service.ImportTemplateConfigurationService;
import com.pluto.ndi.shared.imports.ImportTemplateConfig;
import com.pluto.ndi.shared.imports.ImportTemplateKey;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.security.SecurityErrorCode;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class ImportTemplateConfigurationController {
    private final ImportTemplateConfigurationService service;
    private final ApiResponseFactory responses;

    public ImportTemplateConfigurationController(
            ImportTemplateConfigurationService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }

    @GetMapping("/admin/import-templates")
    public ApiResponse<List<ImportTemplateConfig>> listAll(Authentication auth) {
        return responses.success(service.listAll(actor(auth)));
    }

    @GetMapping("/admin/import-templates/{templateKey}")
    public ApiResponse<ImportTemplateConfig> getAdmin(
            Authentication auth, @PathVariable ImportTemplateKey templateKey) {
        return responses.success(service.getAdmin(actor(auth), templateKey));
    }

    @PutMapping("/admin/import-templates/{templateKey}")
    public ApiResponse<ImportTemplateConfig> save(
            Authentication auth,
            @PathVariable ImportTemplateKey templateKey,
            @RequestBody(required = false) ImportTemplateRequest.Save request) {
        return responses.success(service.save(actor(auth), templateKey, request));
    }

    @PostMapping("/admin/import-templates/{templateKey}/reset-default")
    public ApiResponse<ImportTemplateConfig> resetDefault(
            Authentication auth,
            @PathVariable ImportTemplateKey templateKey,
            @RequestBody(required = false) ImportTemplateRequest.Reset request) {
        return responses.success(
                service.resetDefault(actor(auth), templateKey, request == null ? null : request.version()));
    }

    @GetMapping("/import-templates/{templateKey}")
    public ApiResponse<ImportTemplateConfig> readActive(
            Authentication auth, @PathVariable ImportTemplateKey templateKey) {
        return responses.success(service.readActive(actor(auth), templateKey));
    }

    private UUID actor(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof ActorPrincipal actor)) {
            throw new BusinessException(SecurityErrorCode.UNAUTHENTICATED);
        }
        return actor.userId();
    }
}
