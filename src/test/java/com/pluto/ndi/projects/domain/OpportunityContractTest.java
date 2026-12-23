package com.pluto.ndi.projects.domain;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.projects.controller.ProjectExportRequest;
import com.pluto.ndi.projects.controller.UpdateProjectProfileRequest;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class OpportunityContractTest {
    private final ObjectMapper json = new ObjectMapper();

    @Test void exportDefaultsToActiveAndHonorsExplicitStages() throws Exception {
        assertThat(json.readValue("{}", ProjectExportRequest.class).toQuery().stages())
                .containsExactly(ProjectStage.SOLUTION_EXCHANGE, ProjectStage.BIDDING);
        assertThat(json.readValue("{\"stageMode\":\"all\"}", ProjectExportRequest.class).toQuery().stages()).isEmpty();
        assertThat(json.readValue("{\"stage\":\"TERMINATED\"}", ProjectExportRequest.class).toQuery().stages())
                .containsExactly(ProjectStage.TERMINATED);
        assertThatThrownBy(() -> json.readValue("{\"stage\":\"SIGNED\"}", ProjectExportRequest.class).toQuery())
                .isInstanceOf(BusinessException.class);
    }

    @Test void supportsDocumentedExportEnvelopeAlongsideFlatFilters() throws Exception {
        var request = json.readValue("""
                {"filter":{"industryProduct":"化工版","stage":["LEGACY_SIGNED"]},"selectedFields":["industryProduct"]}
                """, ProjectExportRequest.class);
        assertThat(request.fields()).containsExactly("industryProduct");
        assertThat(request.toQuery().industryProduct()).isEqualTo("化工版");
        assertThat(request.toQuery().stages()).containsExactly(ProjectStage.LEGACY_SIGNED);
    }

    @Test void preSplitPreviewCanBeDecodedWithoutRestoringBenchmarkInput() throws Exception {
        var preview = json.readValue("""
                {"stageCode":"BIDDING","coCreationBenchmark":true}
                """, com.pluto.ndi.projects.service.ProjectImportCandidate.class);
        assertThat(preview.industryProduct()).isNull();
        assertThat(json.valueToTree(preview).has("coCreationBenchmark")).isFalse();
    }

    @Test void profileOnlyCarriesValidatedIndustryProduct() throws Exception {
        var request = json.readValue("""
                {"expectedVersion":1,"coCreationBenchmark":true,"industryProduct":"能源版"}
                """, UpdateProjectProfileRequest.class);
        var command = json.valueToTree(request.toCommand());
        assertThat(command.has("coCreationBenchmark")).isFalse();
        assertThat(command.path("industryProduct").asText()).isEqualTo("能源版");
        assertThatThrownBy(() -> json.readValue("""
                {"expectedVersion":1,"industryProduct":"未定义"}
                """, UpdateProjectProfileRequest.class).toCommand()).isInstanceOf(BusinessException.class);
    }
}
