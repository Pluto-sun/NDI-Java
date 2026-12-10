package com.pluto.ndi.capabilities.archive.controller;

import com.pluto.ndi.capabilities.archive.service.GewuArchiveService;
import com.pluto.ndi.documents.service.UploadCommand;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/capability/gewu-archives")
public class GewuArchiveController {
  private final GewuArchiveService service;
  private final ApiResponseFactory responses;

  public GewuArchiveController(GewuArchiveService service, ApiResponseFactory responses) {
    this.service = service;
    this.responses = responses;
  }

  private UUID actor(Authentication a) {
    return ((ActorPrincipal) a.getPrincipal()).userId();
  }

  @GetMapping
  public ApiResponse<?> list(
      Authentication a,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return responses.success(service.list(actor(a), page, size));
  }

  @PostMapping
  public ApiResponse<?> begin(Authentication a, @RequestBody UploadCommand input) {
    return responses.success(service.begin(actor(a), input));
  }

  @PostMapping("/{id}/complete")
  public ApiResponse<?> complete(Authentication a, @PathVariable UUID id) {
    return responses.success(service.complete(actor(a), id));
  }

  @GetMapping("/{id}/download")
  public ApiResponse<?> download(Authentication a, @PathVariable UUID id) {
    return responses.success(service.download(actor(a), id));
  }

  @DeleteMapping("/{id}")
  public ApiResponse<?> delete(Authentication a, @PathVariable UUID id) {
    service.delete(actor(a), id);
    return responses.success(null);
  }
}
