package com.pluto.ndi.projects.controller;

import com.pluto.ndi.projects.dto.ProjectExportSubmission;

import java.io.IOException;
import java.util.UUID;

import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.service.ProjectExportService;
import com.pluto.ndi.projects.service.ProjectExportSummary;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import com.pluto.ndi.shared.web.BusinessException;
import jakarta.validation.Valid;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 项目列表导出任务的提交、状态和下载入口。 */
@RestController
public class ProjectExportController {

    private final ProjectExportService service;
    private final ApiResponseFactory responses;

    public ProjectExportController(ProjectExportService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }

    @PostMapping({"/api/v1/projects/exports", "/api/v1/opportunities/exports"})
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ApiResponse<ProjectExportSummary> submit(Authentication authentication,
                                                    @Valid @RequestBody ProjectExportSubmission submission) {
        var request = submission.request();
        return responses.success(service.submit(actorId(authentication), request.toQuery(), request.fields(), submission.format()));
    }

    @GetMapping("/api/v1/projects/exports/fields")
    public ApiResponse<java.util.List<ProjectExportService.FieldOption>> fields(Authentication authentication) {
        return responses.success(service.fields(actorId(authentication)));
    }

    @GetMapping("/api/v1/projects/exports/{exportId}")
    public ApiResponse<ProjectExportSummary> find(Authentication authentication, @PathVariable UUID exportId) {
        return responses.success(service.find(actorId(authentication), exportId));
    }

    @GetMapping("/api/v1/projects/exports/{exportId}/download")
    public ResponseEntity<InputStreamResource> download(Authentication authentication, @PathVariable UUID exportId)
            throws IOException {
        var file = service.download(actorId(authentication), exportId);
        var content = new InputStreamResource(file.content().getInputStream());
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(file.format().mediaType())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(file.fileName())
                        .build().toString())
                .body(content);
    }

    private UUID actorId(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof ActorPrincipal principal)) {
            throw new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN);
        }
        return principal.userId();
    }
}
