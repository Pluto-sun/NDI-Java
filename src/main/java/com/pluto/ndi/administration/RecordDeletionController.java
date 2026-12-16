package com.pluto.ndi.administration;

import com.pluto.ndi.administration.dto.RegisterDeletion.Batch;
import com.pluto.ndi.administration.dto.RegisterDeletion.FilteredBatch;
import com.pluto.ndi.administration.dto.RegisterDeletion.Register;
import com.pluto.ndi.administration.dto.RegisterDeletion.Result;
import com.pluto.ndi.administration.service.RegisterDeletionService;
import com.pluto.ndi.administration.service.RegisterDeletionService.DeletionError;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import com.pluto.ndi.shared.web.BusinessException;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/record-deletions")
class RecordDeletionController {
    private final IdentityDirectory identities;
    private final RegisterDeletionService service;
    private final ApiResponseFactory responses;

    RecordDeletionController(IdentityDirectory identities, RegisterDeletionService service, ApiResponseFactory responses) {
        this.identities = identities;
        this.service = service;
        this.responses = responses;
    }

    @PostMapping("/{register}/filtered")
    public ApiResponse<Result> deleteFiltered(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable Register register, @Valid @RequestBody FilteredBatch input) {
        requireAdministrator(actor);
        return responses.success(service.delete(actor.userId(), register, input.records(), true));
    }

    @PostMapping("/{register}")
    public ApiResponse<Integer> delete(@AuthenticationPrincipal ActorPrincipal actor,
            @PathVariable Register register, @Valid @RequestBody Batch input) {
        requireAdministrator(actor);
        if (register == Register.PROJECTS)
            throw new BusinessException(new DeletionError(HttpStatus.BAD_REQUEST,
                    "BATCH_DELETE_INVALID", "项目请使用删除筛选结果"));
        return responses.success(service.delete(actor.userId(), register, input.records(), false).deleted());
    }

    private void requireAdministrator(ActorPrincipal actor) {
        if (!identities.isSystemAdministrator(actor.userId()))
            throw new BusinessException(new DeletionError(HttpStatus.FORBIDDEN,
                    "BATCH_DELETE_FORBIDDEN", "仅系统管理员可批量删除"));
    }
}
