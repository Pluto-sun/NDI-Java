package com.pluto.ndi.projects.controller;

import com.pluto.ndi.shared.excel.ExcelImportLimits;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.service.ImportBatchListItem;
import com.pluto.ndi.projects.service.ImportBatchSummary;
import com.pluto.ndi.projects.service.ProjectImportService;
import com.pluto.ndi.projects.util.ProjectExcelReader;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.PageResponse;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;
import java.util.UUID;

/** 项目 Excel 导入的预检、错误报告与人工确认入口。 */
@Validated
@RestController
public class ProjectImportController {
    private static final MediaType XLSX =
            MediaType.parseMediaType(
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    private final ProjectImportService service;
    private final ApiResponseFactory responses;
    private final ObjectMapper json;

    public ProjectImportController(
            ProjectImportService service, ApiResponseFactory responses, ObjectMapper json) {
        this.service = service;
        this.responses = responses;
        this.json = json;
    }

    @PostMapping(value = "/api/v1/projects/imports/inspect", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ProjectExcelReader.WorkbookInspection> inspect(
            Authentication authentication, @RequestParam("file") MultipartFile file)
            throws IOException {
        checkFile(file);
        return responses.success(
                service.inspect(
                        actorId(authentication), file.getOriginalFilename(), file.getBytes()));
    }

    @PostMapping(value = {"/api/v1/projects/imports/preview", "/api/v1/opportunities/imports/preview"}, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ImportBatchSummary> preview(
            Authentication authentication,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "sheetName", required = false) String sheetName,
            @RequestParam(value = "headerRowNo", required = false) Integer headerRowNo,
            @RequestParam(value = "mappingJson", required = false) String mappingJson,
            @RequestParam(value = "replacesBatchId", required = false) UUID replacesBatchId)
            throws IOException {
        checkFile(file);
        Map<String, String> mapping = Map.of();
        if (mappingJson != null && !mappingJson.isBlank()) {
            try {
                mapping = json.readValue(mappingJson, new TypeReference<>() {});
                if (mapping == null)
                    throw new BusinessException(ProjectErrorCode.IMPORT_INVALID_FILE);
            } catch (JsonProcessingException exception) {
                throw new BusinessException(ProjectErrorCode.IMPORT_INVALID_FILE);
            }
        }
        return responses.success(
                service.preview(
                        actorId(authentication),
                        file.getOriginalFilename(),
                        file.getBytes(),
                        sheetName,
                        headerRowNo,
                        mapping,
                        replacesBatchId));
    }

    @GetMapping("/api/v1/projects/imports/{batchId}")
    public ApiResponse<ImportBatchSummary> find(
            Authentication authentication, @PathVariable UUID batchId) {
        return responses.success(service.find(actorId(authentication), batchId));
    }

    @GetMapping({"/api/v1/projects/imports/template", "/api/v1/opportunities/imports/template"})
    public ResponseEntity<byte[]> template(Authentication authentication) {
        return workbook("商机导入模板.xlsx", service.template(actorId(authentication)));
    }

    @GetMapping("/api/v1/projects/imports/{batchId}/failed-rows/original")
    public ResponseEntity<byte[]> originalFailedRows(
            Authentication authentication, @PathVariable UUID batchId) {
        return workbook("商机导入预检失败原始数据.xlsx",
                service.originalFailedRows(actorId(authentication), batchId));
    }

    @GetMapping("/api/v1/projects/imports/{batchId}/failed-rows/export")
    public ResponseEntity<byte[]> failedRows(
            Authentication authentication, @PathVariable UUID batchId) {
        return workbook("商机导入失败行.xlsx", service.failedRows(actorId(authentication), batchId));
    }

    @GetMapping("/api/v1/projects/imports")
    public ApiResponse<PageResponse<ImportBatchListItem>> findMine(
            Authentication authentication,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return responses.success(
                PageResponse.from(
                        service.findMine(actorId(authentication), PageRequest.of(page, size))));
    }

    @PostMapping("/api/v1/projects/imports/{batchId}/confirm")
    public ApiResponse<ImportBatchSummary> confirm(
            Authentication authentication,
            @PathVariable UUID batchId,
            @Valid @RequestBody(required = false) ProjectImportConfirmRequest request) {
        return responses.success(
                service.confirm(
                        actorId(authentication),
                        batchId,
                        request == null ? null : request.selectedRowNumbers()));
    }

    @PutMapping("/api/v1/projects/imports/{batchId}/rows/{rowNumber}")
    public ApiResponse<ImportBatchSummary> reviseRow(
            Authentication authentication,
            @PathVariable UUID batchId,
            @PathVariable int rowNumber,
            @Valid @RequestBody ProjectImportRowRevisionRequest request) {
        return responses.success(
                service.reviseRow(
                        actorId(authentication),
                        batchId,
                        rowNumber,
                        request.expectedRevision(),
                        request.changes()));
    }

    public record NameDecision(
            @jakarta.validation.constraints.Min(0) int expectedRevision,
            boolean confirmed,
            @jakarta.validation.constraints.Size(max = 1000) String reason,
            @jakarta.validation.constraints.NotBlank String fingerprint) {}

    @PutMapping("/api/v1/projects/imports/{batchId}/rows/{rowNumber}/name-decision")
    public ApiResponse<ImportBatchSummary> decideName(
            Authentication authentication,
            @PathVariable UUID batchId,
            @PathVariable int rowNumber,
            @Valid @RequestBody NameDecision input) {
        return responses.success(
                service.decideName(
                        actorId(authentication),
                        batchId,
                        rowNumber,
                        input.expectedRevision(),
                        input.confirmed(),
                        input.reason(),
                        input.fingerprint()));
    }

    @PostMapping("/api/v1/projects/imports/{batchId}/resume")
    public ApiResponse<ImportBatchSummary> resume(
            Authentication authentication, @PathVariable UUID batchId) {
        return responses.success(service.resume(actorId(authentication), batchId));
    }

    @DeleteMapping("/api/v1/projects/imports/{batchId}")
    public ApiResponse<ImportBatchSummary> cancel(
            Authentication authentication, @PathVariable UUID batchId) {
        return responses.success(service.cancel(actorId(authentication), batchId));
    }

    private UUID actorId(Authentication authentication) {
        if (authentication == null
                || !(authentication.getPrincipal() instanceof ActorPrincipal principal)) {
            throw new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN);
        }
        return principal.userId();
    }

    private ResponseEntity<byte[]> workbook(String name, byte[] bytes) {
        return ResponseEntity.ok()
                .contentType(XLSX)
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        org.springframework.http.ContentDisposition.attachment()
                                .filename(name, java.nio.charset.StandardCharsets.UTF_8)
                                .build()
                                .toString())
                .body(bytes);
    }

    private void checkFile(MultipartFile file) {
        if (file.getSize() > ExcelImportLimits.MAX_BYTES || file.isEmpty()) {
            throw new BusinessException(ProjectErrorCode.IMPORT_INVALID_FILE);
        }
    }
}
