package com.pluto.ndi.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.administration.dto.RegisterDeletion.Batch;
import com.pluto.ndi.administration.dto.RegisterDeletion.Selected;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

record BatchDeletionChecks(MockMvc mvc, ObjectMapper json, JdbcTemplate jdbc, UUID admin) {
    void verify(String register, Selected first, Selected pending, String event, Runnable checkRecords)
            throws Exception {
        assertThat(first.id()).isLessThan(pending.id());
        String mixed = json.writeValueAsString(new Batch(List.of(pending, first)));
        for (String prefix : List.of("/api/v1/", "/api/v1/admin/")) {
            mvc.perform(post(prefix + "record-deletions/" + register)
                            .header("X-NDI-Actor-Id", admin.toString())
                            .contentType("application/json").content(mixed))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("BATCH_DELETE_PENDING"));
            // No test transaction. Reads after each completed HTTP request see committed state.
            checkRecords.run();
            assertThat(events(first, event)).isZero();
            assertThat(events(pending, event)).isZero();
        }
        mvc.perform(post("/api/v1/admin/record-deletions/" + register)
                        .header("X-NDI-Actor-Id", admin.toString()).contentType("application/json")
                        .content(json.writeValueAsString(new Batch(List.of(first)))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").value(1));
        assertThat(events(first, event)).isOne();
        assertThat(events(pending, event)).isZero();
    }

    private int events(Selected record, String event) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM system_audit_event WHERE resource_id=UUID_TO_BIN(?) AND event_type=?
                """, Integer.class, record.id().toString(), event);
    }
}
