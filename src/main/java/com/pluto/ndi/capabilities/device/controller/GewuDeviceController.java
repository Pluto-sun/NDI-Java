package com.pluto.ndi.capabilities.device.controller;

import com.pluto.ndi.capabilities.device.domain.DeviceFields.Input;
import com.pluto.ndi.capabilities.device.service.GewuDeviceService;
import com.pluto.ndi.documents.service.UploadCommand;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/capability/gewu-deployments/{parent}/devices")
public class GewuDeviceController {
  private final GewuDeviceService service;
  private final ApiResponseFactory responses;

  public GewuDeviceController(GewuDeviceService service, ApiResponseFactory responses) {
    this.service = service;
    this.responses = responses;
  }

  private UUID actor(Authentication auth) {
    return ((ActorPrincipal) auth.getPrincipal()).userId();
  }

  @GetMapping
  public ApiResponse<?> list(
      Authentication a,
      @PathVariable UUID parent,
      @RequestParam(required = false) String month,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "10") int size) {
    return responses.success(service.list(actor(a), parent, month, page, size));
  }

  @GetMapping("/{id}")
  public ApiResponse<?> detail(Authentication a, @PathVariable UUID parent, @PathVariable UUID id) {
    return responses.success(service.detail(actor(a), parent, id));
  }

  @PostMapping
  public ApiResponse<?> create(
      Authentication a, @PathVariable UUID parent, @RequestBody Input input) {
    return responses.success(service.save(actor(a), parent, null, null, input));
  }

  public record Update(long version, Input device) {}

  @PutMapping("/{id}")
  public ApiResponse<?> update(
      Authentication a,
      @PathVariable UUID parent,
      @PathVariable UUID id,
      @RequestBody Update input) {
    return responses.success(service.save(actor(a), parent, id, input.version(), input.device()));
  }

  @DeleteMapping("/{id}")
  public ApiResponse<?> delete(
      Authentication a,
      @PathVariable UUID parent,
      @PathVariable UUID id,
      @RequestParam long version) {
    service.delete(actor(a), parent, id, version);
    return responses.success(null);
  }

  @GetMapping("/{id}/files/{kind}")
  public ApiResponse<?> files(
      Authentication a,
      @PathVariable UUID parent,
      @PathVariable UUID id,
      @PathVariable String kind) {
    return responses.success(service.files(actor(a), parent, id, kind));
  }

  @PostMapping("/{id}/files/{kind}")
  public ApiResponse<?> upload(
      Authentication a,
      @PathVariable UUID parent,
      @PathVariable UUID id,
      @PathVariable String kind,
      @RequestBody UploadCommand input) {
    return responses.success(service.upload(actor(a), parent, id, kind, input));
  }

  @PostMapping("/{id}/files/{kind}/{doc}")
  public ApiResponse<?> complete(
      Authentication a,
      @PathVariable UUID parent,
      @PathVariable UUID id,
      @PathVariable String kind,
      @PathVariable UUID doc) {
    return responses.success(service.complete(actor(a), parent, id, kind, doc));
  }

  @GetMapping("/{id}/files/{kind}/{doc}")
  public ApiResponse<?> download(
      Authentication a,
      @PathVariable UUID parent,
      @PathVariable UUID id,
      @PathVariable String kind,
      @PathVariable UUID doc) {
    return responses.success(service.download(actor(a), parent, id, kind, doc));
  }

  @DeleteMapping("/{id}/files/{kind}/{doc}")
  public ApiResponse<?> remove(
      Authentication a,
      @PathVariable UUID parent,
      @PathVariable UUID id,
      @PathVariable String kind,
      @PathVariable UUID doc) {
    service.remove(actor(a), parent, id, kind, doc);
    return responses.success(null);
  }
}
