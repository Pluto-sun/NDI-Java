package com.pluto.ndi.production.controller;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.pluto.ndi.production.service.SchedulingOverviewService;
import com.pluto.ndi.shared.web.*;
import java.time.Clock;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ProductionOverviewControllerTest {
    @Test
    void missingAndMalformedYearAreClientErrorsBeforeServiceExecution() throws Exception {
        var service = mock(SchedulingOverviewService.class);
        var mvc = MockMvcBuilders.standaloneSetup(new ProductionNationalSummaryController(
                service, new ApiResponseFactory(Clock.systemUTC())))
                .setControllerAdvice(new ApiExceptionHandler(new ProblemDetailFactory())).build();
        mvc.perform(get("/api/v1/production/cockpit/overview"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("code").value("COMMON_INVALID_ARGUMENT"));
        mvc.perform(get("/api/v1/production/cockpit/overview").param("year", "abc"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }
}
