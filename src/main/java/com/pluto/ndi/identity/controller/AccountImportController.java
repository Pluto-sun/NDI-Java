package com.pluto.ndi.identity.controller;

import com.pluto.ndi.identity.dto.AccountImportRequest.*;
import com.pluto.ndi.identity.service.AccountImportService;
import com.pluto.ndi.shared.security.ActorPrincipal;

import com.pluto.ndi.shared.imports.ImportModels.*;
import com.pluto.ndi.shared.web.*;

import jakarta.validation.Valid;

import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.*;

@RestController
@RequestMapping("/api/v1/admin/users/import")
public class AccountImportController {
    private final AccountImportService imports;
    private final ApiResponseFactory responses;

    public AccountImportController(AccountImportService imports, ApiResponseFactory responses) {
        this.imports = imports;
        this.responses = responses;
    }

    private UUID actor(Authentication auth) {
        return ((ActorPrincipal) auth.getPrincipal()).userId();
    }

    @GetMapping("/task")
    public ApiResponse<Task> current(Authentication auth) {
        return responses.success(imports.current(actor(auth)));
    }

    @PostMapping("/task")
    public ApiResponse<Task> upload(
            Authentication auth,
            @RequestPart MultipartFile file,
            @RequestParam(required = false) Long expectedVersion,
            @RequestParam(required = false) UUID expectedTaskId)
            throws java.io.IOException {
        return responses.success(
                imports.upload(
                        actor(auth),
                        file.getOriginalFilename(),
                        file.getBytes(),
                        expectedVersion,
                        expectedTaskId));
    }

    @PutMapping("/task")
    public ApiResponse<Task> save(Authentication auth, @Valid @RequestBody Save body) {
        return responses.success(
                imports.save(
                        actor(auth),
                        body.expectedTaskId(),
                        body.expectedVersion(),
                        body.step(),
                        body.configuration(),
                        body.selectedRowNumbers()));
    }

    @DeleteMapping("/task")
    public ApiResponse<Void> discard(
            Authentication auth,
            @RequestParam UUID expectedTaskId,
            @RequestParam long expectedVersion) {
        imports.discard(actor(auth), expectedTaskId, expectedVersion);
        return responses.success(null);
    }

    @GetMapping("/template")
    public ResponseEntity<byte[]> template(Authentication auth) throws java.io.IOException {
        return workbook(imports.template(actor(auth)));
    }

    @GetMapping("/{id}/failed-rows/original")
    public ResponseEntity<byte[]> originalFailedRows(Authentication auth, @PathVariable UUID id)
            throws java.io.IOException {
        return workbook(imports.originalFailedRows(actor(auth), id));
    }

    private ResponseEntity<byte[]> workbook(byte[] content) {
        return ResponseEntity.ok()
                .contentType(
                        MediaType.parseMediaType(
                                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(content);
    }

    @GetMapping("/{id}")
    public ApiResponse<Batch> batch(Authentication auth, @PathVariable UUID id) {
        return responses.success(imports.batch(actor(auth), id));
    }

    @PutMapping("/{id}/rows/{row}")
    public ApiResponse<Batch> revise(
            Authentication auth,
            @PathVariable UUID id,
            @PathVariable int row,
            @Valid @RequestBody Revise body) {
        return responses.success(
                imports.revise(actor(auth), id, row, body.expectedRevision(), body.changes()));
    }

    @PostMapping("/{id}/confirm")
    public ApiResponse<Batch> confirm(Authentication auth, @PathVariable UUID id, @RequestBody Confirm body) {
        return responses.success(imports.confirmAccounts(actor(auth), id, body));
    }
}
