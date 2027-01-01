package com.pluto.ndi.integration;

import com.pluto.ndi.shared.security.ActorPrincipal;
import java.util.List;
import java.util.UUID;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

record CockpitRequests(MockMvc mvc, String path) {
    MockHttpServletRequestBuilder request(UUID actor, String... names) {
        var request = get(path).header("X-NDI-Actor-Id", actor.toString())
                .principal(new UsernamePasswordAuthenticationToken(new ActorPrincipal(actor), null, List.of()));
        return names.length == 0 ? request : request.param("province", names);
    }

    void verify(UUID admin, UUID local) throws Exception {
        mvc.perform(request(admin)).andExpect(status().isOk());
        mvc.perform(request(admin, "海南省")).andExpect(status().isOk());
        mvc.perform(request(local, "广东省")).andExpect(status().isOk());
        mvc.perform(request(local, "海南省")).andExpect(status().isForbidden()).andExpect(jsonPath("$.data").doesNotExist());
        mvc.perform(request(admin, "广东")).andExpect(status().isBadRequest());
        mvc.perform(request(admin, "广东省", "广东省")).andExpect(status().isBadRequest());
    }
}
