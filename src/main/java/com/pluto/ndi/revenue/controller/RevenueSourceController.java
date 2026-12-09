package com.pluto.ndi.revenue.controller;

import com.pluto.ndi.revenue.service.RevenueSourceService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import java.util.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/revenue/entries/{id}/source")
public class RevenueSourceController {
  private final RevenueSourceService sources;
  private final ApiResponseFactory responses;
  public RevenueSourceController(RevenueSourceService sources,ApiResponseFactory responses) { this.sources=sources;this.responses=responses; }
  @GetMapping("/permissions")
  public ApiResponse<?> permissions(Authentication auth,@PathVariable UUID id) { return responses.success(sources.permissions(((ActorPrincipal)auth.getPrincipal()).userId(),id)); }
  public record Update(@Min(0) long version,@NotNull Map<String,String> source,UUID approverId) {}
  @PutMapping
  public ApiResponse<?> update(Authentication auth,@PathVariable UUID id,@Valid @RequestBody Update body) {
    return responses.success(sources.update(((ActorPrincipal)auth.getPrincipal()).userId(),id,body.version(),body.source(),body.approverId()));
  }
}
