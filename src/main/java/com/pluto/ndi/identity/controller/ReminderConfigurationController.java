package com.pluto.ndi.identity.controller;

import com.pluto.ndi.identity.service.ReminderConfigurationService;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1/admin/reminder-recipients")
public class ReminderConfigurationController {
    private final ReminderConfigurationService service;
    private final ApiResponseFactory responses;
    public ReminderConfigurationController(ReminderConfigurationService service, ApiResponseFactory responses) {
        this.service = service; this.responses = responses;
    }
    private UUID actor(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof ActorPrincipal actor)) throw new BusinessException(com.pluto.ndi.shared.security.SecurityErrorCode.FORBIDDEN);
        return actor.userId();
    }
    @GetMapping("/{key}")
    public ApiResponse<ReminderConfigurationService.Configuration> read(Authentication auth, @PathVariable String key) {
        return responses.success(service.read(actor(auth), key));
    }
    @GetMapping("/{key}/candidates")
    public ApiResponse<List<ReminderConfigurationService.Candidate>> candidates(Authentication auth, @PathVariable String key,
            @RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return responses.success(service.candidates(actor(auth), key, search, page, size));
    }
    public record Save(long version, List<UUID> recipientIds) {}
    @PutMapping("/{key}")
    public ApiResponse<ReminderConfigurationService.Configuration> save(Authentication auth, @PathVariable String key, @RequestBody Save body) {
        return responses.success(service.save(actor(auth), key, body.version(), body.recipientIds()));
    }
}
