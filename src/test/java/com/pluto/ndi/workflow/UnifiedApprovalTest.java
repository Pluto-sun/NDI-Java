package com.pluto.ndi.workflow;

import com.pluto.ndi.shared.web.PageResponse;
import com.pluto.ndi.workflow.dto.UnifiedApproval;
import com.pluto.ndi.workflow.dto.WorkflowPage;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static com.pluto.ndi.identity.dto.ApprovalOperationType.*;
import static com.pluto.ndi.workflow.dto.UnifiedApproval.*;
import static org.assertj.core.api.Assertions.assertThat;

class UnifiedApprovalTest {
    @Test void withdrawalRequiresTheActualApplicantAndAnOpenRequest() {
        var actor = UUID.randomUUID();
        assertThat(canWithdraw(actor, actor, Status.PENDING)).isTrue();
        assertThat(canWithdraw(actor, UUID.randomUUID(), Status.PENDING)).isFalse();
        for (var terminal : List.of(Status.APPROVED, Status.REJECTED, Status.CONFLICT, Status.WITHDRAWN))
            assertThat(canWithdraw(actor, actor, terminal)).isFalse();
    }

    @Test void withdrawalRequiresAnExplicitSourceNameAndRejectsEnumOrdinals() throws Exception {
        var json = new com.fasterxml.jackson.databind.ObjectMapper();
        for (String invalid : List.of("0", "\"1\"", "\"OTHER\"")) {
            org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                    json.readValue("{\"sourceType\":" + invalid + "}", WithdrawRequest.class))
                    .isInstanceOf(com.fasterxml.jackson.core.JsonProcessingException.class);
        }
        for (var type : com.pluto.ndi.identity.dto.ApprovalOperationType.values()) {
            var request = json.readValue("{\"sourceType\":\"" + type + "\"}", WithdrawRequest.class);
            assertThat(request.sourceType()).isEqualTo(type);
        }
    }

    @Test void filtersAreConjunctiveAndCaseInsensitive() {
        var row = new UnifiedApproval(UUID.randomUUID(), PROJECT_STAGE, "阶段", "IoT 项目", "推进",
                "广东省", "张三", "集团", Status.PENDING, Instant.EPOCH, null, null, null,
                true, false, View.inbox, null, List.of(), null);
        assertThat(row.matches(PROJECT_STAGE,Status.PENDING," iot ")).isTrue();
        assertThat(row.matches(null,null,"张三")).isTrue();
        assertThat(row.matches(null,null,"广东")).isTrue();
        assertThat(row.matches(AGENT_REVIEW,null,"广东")).isFalse();
        assertThat(row.matches(null,Status.APPROVED,"广东")).isFalse();
    }

    @Test void aggregationIncludesTheLastPartialBatch() {
        var rows = WorkflowPage.loadAll(request -> {
            int size = request.getPageSize();
            int page = request.getPageNumber();
            assertThat(size).isBetween(2, 10_000);
            assertThat(page).isBetween(0, 1);
            var items = page == 0 ? java.util.Collections.nCopies(size, "first") : List.of("last");
            return new PageResponse<>(items, page, size, size + 1L, 2);
        });
        assertThat(rows).startsWith("first").endsWith("last").containsOnlyOnce("last");
    }

    @Test void pagingDoesNotWrapOffsetsOrLoseTotal() {
        var page = WorkflowPage.of(List.of(1,2,3),Integer.MAX_VALUE,100);
        assertThat(page.items()).isEmpty();
        assertThat(page.totalElements()).isEqualTo(3);
    }
}
