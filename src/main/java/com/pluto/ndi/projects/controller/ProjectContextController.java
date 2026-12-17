package com.pluto.ndi.projects.controller;

import java.util.List;
import java.util.UUID;

import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.identity.dto.CurrentIdentity;
import com.pluto.ndi.identity.service.IdentitySessionService;
import com.pluto.ndi.shared.security.SessionCookieSupport;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.service.ProjectContextService;
import com.pluto.ndi.projects.service.ProjectReferenceData;
import com.pluto.ndi.shared.security.ActorPrincipal;
import com.pluto.ndi.shared.web.ApiResponse;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 项目模块专属的账号与字典入口。 */
@RestController
@RequestMapping("/api/v1/projects")
public class ProjectContextController {

    private final ProjectContextService service;
    private final ApiResponseFactory responses;
    private final IdentitySessionService sessions;

    public ProjectContextController(ProjectContextService service, ApiResponseFactory responses, IdentitySessionService sessions) {
        this.service = service;
        this.responses = responses;
        this.sessions = sessions;
    }

    @GetMapping("/me")
    public ApiResponse<CurrentIdentity> me(Authentication authentication, HttpServletRequest request,
            HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        return responses.success(sessions.current(actorId(authentication), SessionCookieSupport.read(request)));
    }

    @GetMapping("/reference-data")
    public ApiResponse<ProjectReferenceData> referenceData(Authentication authentication,
            @RequestParam(required = false) @jakarta.validation.constraints.Pattern(regexp = "import") String purpose) {
        return responses.success("import".equals(purpose)
                ? service.importReferenceData(actorId(authentication))
                : service.referenceData(actorId(authentication)));
    }

    @GetMapping("/workbench/reference-data")
    public ApiResponse<ProjectReferenceData> cockpitReferenceData(Authentication authentication) {
        return responses.success(service.cockpitReferenceData(actorId(authentication)));
    }

    @GetMapping("/admin/reference-data")
    public ApiResponse<ProjectReferenceData> adminReferenceData(Authentication authentication) {
        return responses.success(service.adminReferenceData(actorId(authentication)));
    }

    @GetMapping("/province-leaders")
    public ApiResponse<List<ProjectUser>> provinceLeaders(Authentication authentication,
            @RequestParam UUID provinceId) {
        return responses.success(service.provinceLeaders(actorId(authentication), provinceId));
    }

    @GetMapping("/stage-approvers")
    public ApiResponse<List<ProjectUser>> stageApprovers(Authentication authentication,
            @RequestParam UUID provinceId, @RequestParam(required = false) UUID cityId) {
        return responses.success(service.stageApprovers(actorId(authentication), provinceId, cityId));
    }

    @GetMapping("/major-change-approvers")
    public ApiResponse<List<ProjectUser>> majorChangeApprovers(Authentication authentication,
            @RequestParam UUID provinceId, @RequestParam ProjectInitiatorLevel initiatorLevel,
            @RequestParam(required = false) UUID cityId) {
        return responses.success(service.majorChangeApprovers(actorId(authentication), provinceId, cityId, initiatorLevel));
    }

    private UUID actorId(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof ActorPrincipal principal)) {
            throw new BusinessException(ProjectErrorCode.ACCESS_FORBIDDEN);
        }
        return principal.userId();
    }
}
