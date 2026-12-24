package com.pluto.ndi.workflow;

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
    @Test void filtersAreConjunctiveAndCaseInsensitive() {
        var row = new UnifiedApproval(UUID.randomUUID(), PROJECT_STAGE, "阶段", "IoT 项目", "推进",
                "广东省", "张三", "集团", Status.PENDING, Instant.EPOCH, null, null, null,
                true, View.inbox, null, List.of(), null);
        assertThat(row.matches(PROJECT_STAGE,Status.PENDING," iot ")).isTrue();
        assertThat(row.matches(null,null,"张三")).isTrue();
        assertThat(row.matches(null,null,"广东")).isTrue();
        assertThat(row.matches(AGENT_REVIEW,null,"广东")).isFalse();
        assertThat(row.matches(null,Status.APPROVED,"广东")).isFalse();
    }

    @Test void pagingDoesNotWrapOffsetsOrLoseTotal() {
        var page = WorkflowPage.of(List.of(1,2,3),Integer.MAX_VALUE,100);
        assertThat(page.items()).isEmpty();
        assertThat(page.totalElements()).isEqualTo(3);
    }
}
