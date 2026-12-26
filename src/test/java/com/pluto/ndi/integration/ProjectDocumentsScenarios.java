package com.pluto.ndi.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import com.pluto.ndi.documents.service.DocumentSummary;
import com.pluto.ndi.documents.service.DownloadIntent;
import com.pluto.ndi.documents.service.UploadCommand;
import com.pluto.ndi.documents.service.UploadIntent;
import com.pluto.ndi.documents.domain.DocumentStatus;
import com.pluto.ndi.identity.service.ProjectInitiatorLevel;
import com.pluto.ndi.projects.domain.ApprovalStatus;
import com.pluto.ndi.projects.domain.MajorChangeType;
import com.pluto.ndi.projects.domain.ProjectErrorCode;
import com.pluto.ndi.projects.domain.ProjectDocumentPurpose;
import com.pluto.ndi.projects.domain.ProjectStage;
import com.pluto.ndi.projects.service.MajorChangeCommand;
import com.pluto.ndi.projects.service.StageAdvanceCommand;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;

abstract class ProjectDocumentsScenarios extends ProjectFixture {

    @Test
    void terminatedProjectRejectsNewAndPendingUploadsButRetainsAvailableDocuments() throws Exception {
        var projectId = createProject();
        var documentId = UUID.randomUUID();
        var command = new UploadCommand("GENERAL", "资料.pdf", "application/pdf", 3, "0".repeat(64));
        when(documentDirectory.beginUpload(eq("PROJECT"), eq(projectId), eq(cityUserId), any(UploadCommand.class)))
                .thenReturn(new UploadIntent(documentId, "PUT", "https://storage.example/upload", Map.of(),
                        Instant.now().plusSeconds(600)));
        assertThat(projectDocumentService.beginUpload(cityUserId, projectId, ProjectDocumentPurpose.GENERAL,
                command).documentId()).isEqualTo(documentId);

        var termination = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.TERMINATE, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户终止项目", null, null, null));
        approvalService.decide(provinceUserId, termination.id(), true, null);
        var newUpload = catchThrowable(() -> projectDocumentService.beginUpload(cityUserId, projectId,
                ProjectDocumentPurpose.GENERAL, command));
        assertThat(((BusinessException) newUpload).errorCode()).isEqualTo(ProjectErrorCode.TERMINATED_READ_ONLY);
        var finishPending = catchThrowable(() -> projectDocumentService.completeUpload(cityUserId, projectId, documentId));
        assertThat(((BusinessException) finishPending).errorCode()).isEqualTo(ProjectErrorCode.TERMINATED_READ_ONLY);
        verify(documentDirectory, never()).completeUpload("PROJECT", projectId, cityUserId, documentId);

        var available = new DocumentSummary(UUID.randomUUID(), projectId, "GENERAL", "历史资料.pdf",
                "application/pdf", 3, "0".repeat(64), DocumentStatus.AVAILABLE, Instant.now());
        when(documentDirectory.listAvailable("PROJECT", projectId)).thenReturn(List.of(available));
        when(documentDirectory.download("PROJECT", projectId, available.id()))
                .thenReturn(new DownloadIntent("https://storage.example/download", "https://storage.example/attachment", Instant.now().plusSeconds(300)));
        assertThat(projectDocumentService.listAvailable(interfaceUserId, projectId)).containsExactly(available);
        assertThat(projectDocumentService.download(interfaceUserId, projectId, available.id()).downloadUrl())
                .isEqualTo("https://storage.example/download");

        mockMvc.perform(get("/api/v1/projects/{projectId}/documents", projectId)
                        .header("X-NDI-Actor-Id", interfaceUserId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(available.id().toString()));
        mockMvc.perform(get("/api/v1/projects/{projectId}/documents/{documentId}/download-url",
                        projectId, available.id())
                        .header("X-NDI-Actor-Id", interfaceUserId.toString()))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/projects/{projectId}/documents/uploads", projectId)
                        .header("X-NDI-Actor-Id", cityUserId.toString())
                        .contentType("application/json")
                        .content("""
                                {"purpose":"GENERAL","originalName":"资料.pdf","mediaType":"application/pdf",
                                 "byteSize":3,"sha256Hex":"%s"}
                                """.formatted("0".repeat(64))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROJECT_TERMINATED_READ_ONLY"));
        mockMvc.perform(post("/api/v1/projects/{projectId}/documents/{documentId}/complete", projectId, documentId)
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isConflict());
        verify(documentDirectory).beginUpload(eq("PROJECT"), eq(projectId), eq(cityUserId), any(UploadCommand.class));
    }

    @Test
    void documentDeletionChecksPermissionAndProtectsApprovalEvidence() throws Exception {
        var projectId = createProject();
        var generalId = createAvailableDocument(projectId, "GENERAL");
        var solutionId = createAvailableDocument(projectId, "CUSTOMER_SOLUTION");
        var nationalReader = UUID.randomUUID();
        addUserInProvince(nationalReader, null, null, "GROUP_REVIEWER");
        when(documentDirectory.listAvailable("PROJECT", projectId)).thenReturn(List.of(
                new DocumentSummary(generalId, projectId, "GENERAL", "资料.pdf", "application/pdf",
                        3, "0".repeat(64), DocumentStatus.AVAILABLE, Instant.now())));
        assertThat(projectDocumentService.listAvailable(nationalReader, projectId)).hasSize(1);
        mockMvc.perform(delete("/api/v1/projects/{projectId}/documents/{documentId}", projectId, generalId)
                        .header("X-NDI-Actor-Id", nationalReader.toString()))
                .andExpect(status().isForbidden());

        when(documentDirectory.isUsable("PROJECT", projectId, solutionId, "CUSTOMER_SOLUTION")).thenReturn(true);
        stageService.submit(cityUserId, projectId, new StageAdvanceCommand(
                ProjectInitiatorLevel.CITY, ProjectStage.BIDDING, interfaceUserId,
                LocalDate.now(ZoneId.of("Asia/Shanghai")), solutionId, null, null, null, null, "2026-01"));
        mockMvc.perform(delete("/api/v1/projects/{projectId}/documents/{documentId}", projectId, solutionId)
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROJECT_DOCUMENT_IN_USE"));
        mockMvc.perform(delete("/api/v1/projects/{projectId}/documents/{documentId}", projectId, generalId)
                        .header("X-NDI-Actor-Id", cityUserId.toString()))
                .andExpect(status().isOk());
        verify(documentDirectory).delete("PROJECT", projectId, generalId);
    }

    @Test
    void uploadCompletionAndTerminationAreSerializedByProjectLock() throws Exception {
        var projectId = createProject();
        var documentId = UUID.randomUUID();
        var termination = approvalService.submitMajorChange(cityUserId, projectId, new MajorChangeCommand(
                MajorChangeType.TERMINATE, ProjectInitiatorLevel.CITY, provinceUserId,
                "客户终止项目", null, null, null));
        var completionEntered = new CountDownLatch(1);
        var releaseCompletion = new CountDownLatch(1);
        var decisionStarted = new CountDownLatch(1);
        when(documentDirectory.completeUpload("PROJECT", projectId, cityUserId, documentId)).thenAnswer(invocation -> {
            completionEntered.countDown();
            if (!releaseCompletion.await(10, TimeUnit.SECONDS)) {
                throw new IllegalStateException("等待完成上传超时");
            }
            return new DocumentSummary(documentId, projectId, "GENERAL", "资料.pdf", "application/pdf",
                    3, "0".repeat(64), DocumentStatus.AVAILABLE, Instant.now());
        });

        try (var executor = Executors.newFixedThreadPool(2)) {
            var completion = executor.submit(() -> projectDocumentService.completeUpload(cityUserId, projectId, documentId));
            assertThat(completionEntered.await(10, TimeUnit.SECONDS)).isTrue();
            var decision = executor.submit(() -> {
                decisionStarted.countDown();
                return approvalService.decide(provinceUserId, termination.id(), true, null);
            });
            assertThat(decisionStarted.await(10, TimeUnit.SECONDS)).isTrue();
            assertThat(decision.isDone()).isFalse();
            releaseCompletion.countDown();
            assertThat(completion.get(10, TimeUnit.SECONDS).status()).isEqualTo(DocumentStatus.AVAILABLE);
            assertThat(decision.get(10, TimeUnit.SECONDS).status()).isEqualTo(ApprovalStatus.APPROVED);
        } finally {
            releaseCompletion.countDown();
        }
        assertThat(projectRepository.findById(projectId).orElseThrow().currentStageCode())
                .isEqualTo(ProjectStage.TERMINATED.name());
    }
}
