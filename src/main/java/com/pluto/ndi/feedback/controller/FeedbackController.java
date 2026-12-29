package com.pluto.ndi.feedback.controller;

import com.pluto.ndi.documents.service.DownloadIntent;
import com.pluto.ndi.documents.service.UploadIntent;
import com.pluto.ndi.feedback.dto.FeedbackModels.*;
import com.pluto.ndi.feedback.service.FeedbackService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class FeedbackController {
    private final FeedbackService service;
    private final ApiResponseFactory responses;

    public FeedbackController(FeedbackService service, ApiResponseFactory responses) {
        this.service = service;
        this.responses = responses;
    }

    @PostMapping("/feedback/uploads")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Reservation> reserve(@AuthenticationPrincipal ActorPrincipal actor) {
        return responses.success(service.reserve(actor.userId()));
    }

    @PostMapping("/feedback/uploads/{id}/images")
    public ApiResponse<UploadIntent> begin(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable UUID id, @Valid @RequestBody Upload body) {
        return responses.success(service.begin(actor.userId(), id, body));
    }

    @PostMapping("/feedback/uploads/{id}/images/{documentId}/complete")
    public ApiResponse<Image> complete(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable UUID id, @PathVariable UUID documentId) {
        return responses.success(service.complete(actor.userId(), id, documentId));
    }

    @DeleteMapping("/feedback/uploads/{id}/images/{documentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable UUID id, @PathVariable UUID documentId) {
        service.remove(actor.userId(), id, documentId);
    }

    @PostMapping("/feedback")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Feedback> submit(@AuthenticationPrincipal ActorPrincipal actor,
            @Valid @RequestBody Submit body, @RequestHeader(value = "User-Agent", required = false) String agent) {
        return responses.success(service.submit(actor.userId(), body, agent));
    }

    @GetMapping("/feedback")
    public ApiResponse<Results<Feedback>> listMine(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return responses.success(service.listMine(actor.userId(), page, size));
    }

    @GetMapping("/feedback/{id}")
    public ApiResponse<Feedback> mine(@AuthenticationPrincipal ActorPrincipal actor, @PathVariable UUID id) {
        return responses.success(service.getMine(actor.userId(), id));
    }

    @GetMapping("/feedback/{id}/images/{documentId}/download")
    public ApiResponse<DownloadIntent> downloadMine(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable UUID id, @PathVariable UUID documentId) {
        return responses.success(service.downloadMine(actor.userId(), id, documentId));
    }

    @GetMapping("/admin/feedback")
    public ApiResponse<Results<AdminFeedback>> listAdmin(@AuthenticationPrincipal ActorPrincipal actor,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
            @RequestParam(required = false) String keyword, @RequestParam(required = false) String category,
            @RequestParam(required = false) String status, @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to) {
        return responses.success(service.listAdmin(actor.userId(), new Filter(keyword, category, status, from, to), page, size));
    }

    @GetMapping("/admin/feedback/{id}")
    public ApiResponse<AdminFeedback> admin(@AuthenticationPrincipal ActorPrincipal actor, @PathVariable UUID id) {
        return responses.success(service.getAdmin(actor.userId(), id));
    }

    @GetMapping("/admin/feedback/{id}/images/{documentId}/download")
    public ApiResponse<DownloadIntent> downloadAdmin(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable UUID id, @PathVariable UUID documentId) {
        return responses.success(service.downloadAdmin(actor.userId(), id, documentId));
    }

    @PatchMapping("/admin/feedback/{id}")
    public ApiResponse<AdminFeedback> handle(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable UUID id, @Valid @RequestBody Handle body) {
        return responses.success(service.handle(actor.userId(), id, body));
    }

    @DeleteMapping("/admin/feedback/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal ActorPrincipal actor, @PathVariable UUID id,
                       @RequestParam @PositiveOrZero long versionNo) {
        service.delete(actor.userId(), id, versionNo);
    }
}
