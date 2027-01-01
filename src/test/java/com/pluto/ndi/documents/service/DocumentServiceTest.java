package com.pluto.ndi.documents.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.util.UUID;

import com.pluto.ndi.documents.config.StorageProperties;
import com.pluto.ndi.documents.domain.DocumentErrorCode;
import com.pluto.ndi.documents.domain.DocumentStatus;
import com.pluto.ndi.documents.domain.entity.DocumentEntity;
import com.pluto.ndi.documents.repository.DocumentRepository;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.mockito.ArgumentCaptor;

class DocumentServiceTest {

    private final DocumentRepository repository = mock(DocumentRepository.class);
    private final ObjectStorage storage = mock(ObjectStorage.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-10-19T06:00:00Z"), ZoneOffset.UTC);
    private final DocumentService service = new DocumentService(repository, storage,
            new StorageProperties("http://localhost:9000", "http://localhost:9000", "key", "secret", "ndi-documents", true, null),
            clock);

    @Test
    void completesOnlyUploaderOwnedDocumentAndMakesItUsable() {
        var projectId = UUID.randomUUID();
        var actorId = UUID.randomUUID();
        when(storage.signUpload(eq("ndi-documents"), any())).thenReturn("http://upload.example/test");
        var intent = service.beginUpload("PROJECT", projectId, actorId, new UploadCommand(
                "CUSTOMER_SOLUTION", "方案.pdf", "application/pdf", 8, "a".repeat(64)));
        var captor = ArgumentCaptor.forClass(DocumentEntity.class);
        verify(repository).save(captor.capture());
        var document = captor.getValue();
        assertThat(intent.documentId()).isEqualTo(document.id());
        assertThat(intent.requiredHeaders()).containsEntry("Content-Type", "application/pdf");
        assertThat(document.status()).isEqualTo(DocumentStatus.PENDING);

        when(repository.findLockedById(document.id())).thenReturn(Optional.of(document));
        var outsider = catchThrowable(() -> service.completeUpload("PROJECT", projectId, UUID.randomUUID(), document.id()));
        assertThat(outsider).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) outsider).errorCode()).isEqualTo(DocumentErrorCode.ACCESS_FORBIDDEN);

        when(storage.sealAndVerify("ndi-documents", document.stagingObjectKey(), document.objectKey(),
                8, "application/pdf", "a".repeat(64))).thenReturn("etag-test");
        assertThat(service.completeUpload("PROJECT", projectId, actorId, document.id()).status())
                .isEqualTo(DocumentStatus.AVAILABLE);
        when(repository.findById(document.id())).thenReturn(Optional.of(document));
        assertThat(service.isUsable("PROJECT", projectId, document.id(), "CUSTOMER_SOLUTION")).isTrue();
        assertThat(service.isUsable("PROJECT", UUID.randomUUID(), document.id(), "CUSTOMER_SOLUTION")).isFalse();
        assertThat(service.isUsable("PROJECT", projectId, document.id(), "AWARD_NOTICE")).isFalse();
    }

    @Test
    void rejectsUnsupportedOrOversizedUploadBeforeAccessingStorage() {
        var exception = catchThrowable(() -> service.beginUpload("PROJECT", UUID.randomUUID(), UUID.randomUUID(),
                new UploadCommand("GENERAL", "script.exe", "application/x-msdownload", 10, "a".repeat(64))));
        assertThat(exception).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) exception).errorCode()).isEqualTo(DocumentErrorCode.INVALID_UPLOAD);
    }

    @Test
    void historicalActiveContentIsOnlyOfferedAsAttachment() {
        var project = UUID.randomUUID();
        var document = DocumentEntity.pending(UUID.randomUUID(), "PROJECT", project, "GENERAL",
                "ndi-documents", "staging/test", "objects/test", "旧资料.svg", "image/svg+xml",
                3, "a".repeat(64), UUID.randomUUID(), Instant.now(clock));
        document.markAvailable("etag", Instant.now(clock));
        when(repository.findById(document.id())).thenReturn(Optional.of(document));
        when(storage.signAttachment("ndi-documents", "objects/test", "旧资料.svg"))
                .thenReturn("/ndi-documents/objects/test?attachment");
        var intent = service.download("PROJECT", project, document.id());
        assertThat(intent.downloadUrl()).isEqualTo("/ndi-documents/objects/test?attachment");
        assertThat(intent.attachmentUrl()).isEqualTo(intent.downloadUrl());
    }

    @Test
    void softDeletePreventsReadAndUploadCompletion() {
        var projectId = UUID.randomUUID();
        var actorId = UUID.randomUUID();
        var document = DocumentEntity.pending(UUID.randomUUID(), "PROJECT", projectId, "GENERAL",
                "ndi-documents", "staging/test", "objects/test", "资料.pdf", "application/pdf",
                3, "a".repeat(64), actorId, Instant.now(clock));
        document.markAvailable("etag", Instant.now(clock));
        when(repository.findLockedById(document.id())).thenReturn(Optional.of(document));
        when(repository.findById(document.id())).thenReturn(Optional.of(document));

        var wrongScope = catchThrowable(() -> service.delete("PROJECT", UUID.randomUUID(), document.id()));
        assertThat(((BusinessException) wrongScope).errorCode()).isEqualTo(DocumentErrorCode.ACCESS_FORBIDDEN);
        assertThat(document.status()).isEqualTo(DocumentStatus.AVAILABLE);

        service.delete("PROJECT", projectId, document.id());
        assertThat(document.status()).isEqualTo(DocumentStatus.DELETED);
        assertThat(service.isUsable("PROJECT", projectId, document.id(), "GENERAL")).isFalse();
        var download = catchThrowable(() -> service.download("PROJECT", projectId, document.id()));
        assertThat(((BusinessException) download).errorCode()).isEqualTo(DocumentErrorCode.NOT_FOUND);
        var completion = catchThrowable(() -> service.completeUpload("PROJECT", projectId, actorId, document.id()));
        assertThat(((BusinessException) completion).errorCode()).isEqualTo(DocumentErrorCode.NOT_FOUND);
    }
    @Test
    void archiveLargerLimitNeverChangesExistingAttachmentPolicy() {
        var id = UUID.randomUUID(); var actor = UUID.randomUUID();
        var bytes = 100L * 1024 * 1024;
        var command = new UploadCommand("GEWU_ARCHIVE", "资料.zip", "application/octet-stream", bytes, "a".repeat(64));
        assertThat(service.beginUpload("GEWU_ARCHIVE", id, actor, command).requiredHeaders()).containsEntry("Content-Type", "application/octet-stream");
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> service.beginUpload("PROJECT", id, actor, command)).isInstanceOf(BusinessException.class);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> service.beginUpload("PROJECT", id, actor, new UploadCommand("GENERAL", "图.png", "image/png", 20L*1024*1024+1, "a".repeat(64)))).isInstanceOf(BusinessException.class);
    }

    @Test
    void feedbackCannotUseUncontrolledDirectoryEvenWithKnownParent() {
        var id = UUID.randomUUID();
        var type = "FEEDBACK_IMAGE";
        assertThat(catchThrowable(() -> service.listAvailable(type, id))).isInstanceOf(BusinessException.class);
        assertThat(catchThrowable(() -> service.deleteScope(type, id))).isInstanceOf(BusinessException.class);
        assertThat(catchThrowable(() -> service.beginUpload(type, id, id,
                new UploadCommand(type, "x.png", "image/png", 8, "a".repeat(64))))).isInstanceOf(BusinessException.class);
        org.mockito.Mockito.verifyNoInteractions(repository, storage);
    }

    @Test
    void everyControlledOperationRequiresAnAuthorizedOwner() {
        var id = UUID.randomUUID();
        var type = ControlledScope.FEEDBACK_IMAGE;
        var denied = new ControlledScope(type, id, key -> null);
        var command = new UploadCommand(type, "foo.png", "image/png", 8, "a".repeat(64));
        for (var call : List.<ThrowingCallable>of(
                () -> service.beginUpload(denied, command, 5), () -> service.requireComplete(denied, 5),
                () -> service.completeUpload(denied, id), () -> service.delete(denied, id),
                () -> service.deleteScope(denied), () -> service.listAvailable(denied), () -> service.download(denied, id))) {
            assertThat(catchThrowable(call)).isInstanceOfSatisfying(BusinessException.class,
                    ex -> assertThat(ex.errorCode()).isEqualTo(DocumentErrorCode.NOT_FOUND));
        }
        org.mockito.Mockito.verifyNoInteractions(repository, storage);
    }

    @Test
    void wrongPurposeOwnerOrParentCannotReadOrRemoveImage() {
        var actor = UUID.randomUUID();
        var type = ControlledScope.FEEDBACK_IMAGE;
        var id = UUID.randomUUID();
        var scope = new ControlledScope(type, id, key -> actor);
        for (int mismatch = 0; mismatch < 4; mismatch++) {
            var doc = DocumentEntity.pending(UUID.randomUUID(), mismatch == 0 ? "PROJECT" : type,
                    mismatch == 1 ? UUID.randomUUID() : id, mismatch == 2 ? "OTHER" : type,
                    "bucket", "stage", "object", "a.png", "image/png", 8, "a".repeat(64),
                    mismatch == 3 ? UUID.randomUUID() : actor, clock.instant());
            doc.markAvailable("etag", clock.instant());
            when(repository.findById(doc.id())).thenReturn(Optional.of(doc));
            when(repository.findLockedById(doc.id())).thenReturn(Optional.of(doc));
            assertThat(catchThrowable(() -> service.download(scope, doc.id()))).isInstanceOf(BusinessException.class);
            assertThat(catchThrowable(() -> service.delete(scope, doc.id()))).isInstanceOf(BusinessException.class);
            assertThat(doc.status()).isEqualTo(DocumentStatus.AVAILABLE);
        }
        org.mockito.Mockito.verifyNoInteractions(storage);
    }

    @Test
    void singleImageCleanupWaitsForCommitAndContinuesAfterStorageFailure() {
        var actor = UUID.randomUUID();
        var type = ControlledScope.FEEDBACK_IMAGE;
        var id = UUID.randomUUID();
        var scope = new ControlledScope(type, id, key -> actor);
        var doc = DocumentEntity.pending(UUID.randomUUID(), type, id, type, "bucket", "stage", "object",
                "a.webp", "image/webp", 8, "a".repeat(64), actor, clock.instant());
        when(repository.findLockedById(doc.id())).thenReturn(Optional.of(doc));
        org.mockito.Mockito.doThrow(new IllegalStateException()).when(storage).remove("bucket", "stage");
        TransactionSynchronizationManager.initSynchronization();
        try {
            service.delete(scope, doc.id());
            assertThat(doc.status()).isEqualTo(DocumentStatus.DELETED);
            org.mockito.Mockito.verifyNoInteractions(storage);
            var callbacks = TransactionSynchronizationManager.getSynchronizations();
            assertThat(callbacks).hasSize(1);
            callbacks.getFirst().afterCommit();
            verify(storage).remove("bucket", "stage");
            verify(storage).remove("bucket", "object");
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void tokenCleanupOnlyAfterCommit() {
        var token = UUID.randomUUID();
        var type = "AGENT_TOKEN_SCREENSHOT";
        var image = DocumentEntity.pending(UUID.randomUUID(), type, token, type, "bucket",
                "stage", "final", "a.png", "image/png", 8, "a".repeat(64), UUID.randomUUID(), clock.instant());
        image.markAvailable("etag", clock.instant());
        when(repository.findLockedById(image.id())).thenReturn(Optional.of(image));
        TransactionSynchronizationManager.initSynchronization();
        try {
            service.delete(type, token, image.id());
            assertThat(image.status()).isEqualTo(DocumentStatus.DELETED);
            org.mockito.Mockito.verifyNoInteractions(storage);
            TransactionSynchronizationManager.getSynchronizations().forEach(sync -> sync.afterCommit());
            verify(storage).remove("bucket", "stage");
            verify(storage).remove("bucket", "final");
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }
}
