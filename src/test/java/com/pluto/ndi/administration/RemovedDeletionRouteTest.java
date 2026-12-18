package com.pluto.ndi.administration;

import com.pluto.ndi.administration.controller.RegisterDeletionController;
import com.pluto.ndi.administration.service.RegisterDeletionService;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.shared.web.ApiExceptionHandler;
import com.pluto.ndi.shared.web.ApiResponseFactory;
import com.pluto.ndi.shared.web.ProblemDetailFactory;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.http.HttpMethod;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class RemovedDeletionRouteTest {
    @TestComponent
    @RestController
    static class MissingResource {
        @RequestMapping("/**")
        void missing(HttpServletRequest request) throws NoResourceFoundException {
            throw new NoResourceFoundException(HttpMethod.POST, request.getRequestURI());
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/v1/", "/api/v1/admin/"})
    void filteredFallsThroughWithoutDeletion(String prefix) throws Exception {
        var service = mock(RegisterDeletionService.class);
        var responses = mock(ApiResponseFactory.class);
        var identities = mock(IdentityDirectory.class);
        var mvc = MockMvcBuilders.standaloneSetup(new RecordDeletionController(identities, service, responses),
                new RegisterDeletionController(service, responses), new MissingResource())
                .setControllerAdvice(new ApiExceptionHandler(new ProblemDetailFactory())).build();
        mvc.perform(post(prefix + "record-deletions/PROJECTS/filtered"))
                .andExpect(handler().handlerType(MissingResource.class))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("COMMON_NOT_FOUND"));
        verifyNoInteractions(service, identities, responses);
    }
}
