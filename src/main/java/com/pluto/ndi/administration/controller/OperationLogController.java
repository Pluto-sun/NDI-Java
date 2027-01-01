package com.pluto.ndi.administration.controller;

import com.pluto.ndi.administration.dto.OperationLogRow;
import com.pluto.ndi.administration.service.OperationLogService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import java.util.Map;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/operation-logs")
public class OperationLogController {
    private final OperationLogService service;
    private final ApiResponseFactory responses;

    public OperationLogController(OperationLogService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<OperationLogRow>>> list(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam Map<String, String> params) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(responses.success(service.list(actor.userId(), params)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<OperationLogRow.Detail>> detail(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable String id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(responses.success(service.detail(actor.userId(), id)));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> export(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam Map<String, String> params) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"operation-logs.csv\"")
                .contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
                .body(service.export(actor.userId(), params));
    }
}
