package com.pluto.ndi.documents.service;

import com.pluto.ndi.documents.util.ArchiveUploadPolicy;
import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

import com.pluto.ndi.documents.config.StorageProperties;
import com.pluto.ndi.documents.domain.DocumentErrorCode;
import com.pluto.ndi.documents.domain.DocumentStatus;
import com.pluto.ndi.documents.domain.entity.DocumentEntity;
import com.pluto.ndi.documents.repository.DocumentRepository;
import com.pluto.ndi.shared.web.BusinessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 文档元数据与对象存储之间的上传闭环。 */
@Service
class DocumentService implements DocumentDirectory {

    private static final long MAX_FILE_BYTES = 20L * 1024 * 1024;
    private static final Pattern SHA256 = Pattern.compile("[0-9a-f]{64}");
    private static final Set<String> ALLOWED_MEDIA_TYPES = Set.of(
            "application/pdf",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "image/png",
            "image/jpeg", "image/webp"
    );

    private final DocumentRepository repository;
    private final ObjectStorage storage;
    private final StorageProperties properties;
    private final Clock clock;

    DocumentService(DocumentRepository repository, ObjectStorage storage, StorageProperties properties, Clock clock) {
        this.repository = repository;
        this.storage = storage;
        this.properties = properties;
        this.clock = clock;
    }

    @Override
    @Transactional
    public UploadIntent beginUpload(String scopeType, UUID scopeId, UUID actorId, UploadCommand command) {
        requireUncontrolled(scopeType);
        return begin(scopeType, scopeId, actorId, command);
    }

    private UploadIntent begin(String scopeType, UUID scopeId, UUID actorId, UploadCommand command) {
        validate(scopeType, scopeId, actorId, command);
        var id = UUID.randomUUID();
        var stagingKey = "staging/" + id;
        var objectKey = "objects/" + id;
        storage.ensureBucket(properties.bucket());
        var uploadUrl = storage.signUpload(properties.bucket(), stagingKey);
        var now = Instant.now(clock);
        repository.save(DocumentEntity.pending(
                id, scopeType, scopeId, command.purposeCode(), properties.bucket(),
                stagingKey, objectKey, command.originalName().trim(), command.mediaType(),
                command.byteSize(), command.sha256Hex().toLowerCase(Locale.ROOT), actorId, now
        ));
        return new UploadIntent(id, "PUT", uploadUrl,
                Map.of("Content-Type", command.mediaType()), now.plusSeconds(600));
    }

    @Override
    @Transactional
    public UUID storeImage(String scopeType, UUID scopeId, UUID actorId, String mediaType, byte[] content) {
        requireUncontrolled(scopeType);
        var png = java.util.HexFormat.of().parseHex("89504e470d0a1a0a");
        var jpeg = java.util.HexFormat.of().parseHex("ffd8ff");
        var signature = switch (mediaType) {
            case "image/png" -> png;
            case "image/jpeg" -> jpeg;
            default -> throw new BusinessException(DocumentErrorCode.INVALID_UPLOAD);
        };
        if (content.length > MAX_FILE_BYTES || content.length < signature.length
                || !java.util.Arrays.equals(signature, java.util.Arrays.copyOf(content, signature.length)))
            throw new BusinessException(DocumentErrorCode.INVALID_UPLOAD);
        String sha;
        try {
            sha = java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(content));
        } catch (java.security.NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
        var id = UUID.randomUUID();
        var key = "objects/" + id;
        var bucket = properties.bucket();
        var name = mediaType.equals("image/png") ? "Token.png" : "Token.jpg";
        var now = Instant.now(clock);
        var document = DocumentEntity.pending(id, scopeType, scopeId, scopeType, bucket,
                "staging/" + id, key, name, mediaType, content.length, sha, actorId, now);
        // 导入事务回滚时清理已写入的对象。
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                new org.springframework.transaction.support.TransactionSynchronization() {
                    @Override
                    public void afterCompletion(int status) {
                        if (status == STATUS_ROLLED_BACK) storage.remove(bucket, key);
                    }
                });
        document.markAvailable(storage.store(bucket, key, mediaType, content), now);
        repository.save(document);
        return id;
    }

    @Override
    @Transactional
    public DocumentSummary completeUpload(String scopeType, UUID scopeId, UUID actorId, UUID documentId) {
        requireUncontrolled(scopeType);
        var document = repository.findLockedById(documentId)
                .orElseThrow(() -> new BusinessException(DocumentErrorCode.NOT_FOUND));
        requireScope(document, scopeType, scopeId);
        if (!actorId.equals(document.uploadedBy())) {
            throw new BusinessException(DocumentErrorCode.ACCESS_FORBIDDEN);
        }
        return complete(document);
    }

    private DocumentSummary complete(DocumentEntity document) {
        if (document.status() == DocumentStatus.AVAILABLE) {
            return DocumentSummary.from(document);
        }
        if (document.status() == DocumentStatus.DELETED) {
            throw new BusinessException(DocumentErrorCode.NOT_FOUND);
        }
        var etag = storage.sealAndVerify(
                document.bucketName(), document.stagingObjectKey(), document.objectKey(),
                document.byteSize(), document.mediaType(), document.sha256Hex());
        document.markAvailable(etag, Instant.now(clock));
        return DocumentSummary.from(document);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isUsable(String scopeType, UUID scopeId, UUID documentId, String purposeCode) {
        requireUncontrolled(scopeType);
        if (documentId == null) {
            return false;
        }
        return repository.findById(documentId)
                .filter(document -> document.status() == DocumentStatus.AVAILABLE)
                .filter(document -> scopeType.equals(document.scopeType()))
                .filter(document -> scopeId.equals(document.scopeId()))
                .filter(document -> purposeCode.equals(document.purposeCode()))
                .isPresent();
    }

    @Override
    @Transactional(readOnly = true)
    public DownloadIntent download(String scopeType, UUID scopeId, UUID documentId) {
        return downloadNamed(scopeType, scopeId, documentId, null);
    }

    @Override
    @Transactional(readOnly = true)
    public DownloadIntent downloadNamed(String scopeType, UUID scopeId, UUID documentId, String fileName) {
        requireUncontrolled(scopeType);
        if (fileName != null && (fileName.isBlank() || fileName.contains("/") || fileName.contains("\\")
                || fileName.chars().anyMatch(Character::isISOControl)))
            throw new BusinessException(DocumentErrorCode.INVALID_UPLOAD);
        var document = repository.findById(documentId)
                .orElseThrow(() -> new BusinessException(DocumentErrorCode.NOT_FOUND));
        requireScope(document, scopeType, scopeId);
        if (document.status() == DocumentStatus.DELETED) {
            throw new BusinessException(DocumentErrorCode.NOT_FOUND);
        }
        if (document.status() != DocumentStatus.AVAILABLE) {
            throw new BusinessException(DocumentErrorCode.NOT_AVAILABLE);
        }
        return sign(document, fileName);
    }

    private DownloadIntent sign(DocumentEntity document, String fileName) {
        var attachment = storage.signAttachment(document.bucketName(), document.objectKey(),
                fileName == null ? document.originalName() : fileName);
        // 未列入预览白名单的历史类型和压缩包只允许作为附件下载。
        var preview = switch (document.mediaType()) {
            case "application/pdf", "image/png", "image/jpeg", "image/webp" ->
                    storage.signDownload(document.bucketName(), document.objectKey());
            default -> attachment;
        };
        return new DownloadIntent(preview, attachment, Instant.now(clock).plusSeconds(300));
    }

    @Override
    @Transactional(readOnly = true)
    public List<DocumentSummary> listAvailable(String scopeType, UUID scopeId) {
        requireUncontrolled(scopeType);
        return repository.findByScopeTypeAndScopeIdAndStatusOrderByCreatedAtDesc(
                        scopeType, scopeId, DocumentStatus.AVAILABLE)
                .stream().filter(d -> scopeType.equals(d.scopeType())).map(DocumentSummary::from).toList();
    }

    @Override
    @Transactional
    public void delete(String scopeType, UUID scopeId, UUID documentId) {
        requireUncontrolled(scopeType);
        var document = repository.findLockedById(documentId)
                .orElseThrow(() -> new BusinessException(DocumentErrorCode.NOT_FOUND));
        requireScope(document, scopeType, scopeId);
        if (document.status() == DocumentStatus.DELETED) {
            throw new BusinessException(DocumentErrorCode.NOT_FOUND);
        }
        document.markDeleted();
        if (scopeType.startsWith("GEWU_DEVICE_") || scopeType.equals("AGENT_REVIEW_MATERIAL")
                || scopeType.equals("AGENT_TOKEN_SCREENSHOT") || scopeType.equals(ArchiveUploadPolicy.SCOPE))
            cleanupAfterCommit(document);
    }

    @Override
    @Transactional
    public void deleteScope(String scopeType, UUID scopeId) {
        requireUncontrolled(scopeType);
        for (var document : repository.findByScopeTypeAndScopeId(scopeType, scopeId)) {
            if (scopeType.equals(document.scopeType()) && document.status() != DocumentStatus.DELETED) {
                document.markDeleted();
                cleanupAfterCommit(document);
            }
        }
    }

    private static void requireUncontrolled(String type) {
        if (ControlledScope.FEEDBACK_IMAGE.equalsIgnoreCase(type))
            throw new BusinessException(DocumentErrorCode.ACCESS_FORBIDDEN);
    }

    private static void requireBinding(ControlledScope scope, UUID owner, DocumentEntity document) {
        if (!scope.type().equals(document.scopeType()) || !scope.id().equals(document.scopeId())
                || !scope.type().equals(document.purposeCode()) || !owner.equals(document.uploadedBy())
                || document.status() == DocumentStatus.DELETED)
            throw new BusinessException(DocumentErrorCode.NOT_FOUND);
    }

    // 使用当前读，避免等待父行锁之前建立的快照漏掉并发上传。
    private List<DocumentEntity> active(ControlledScope scope, UUID owner) {
        var rows = repository.lockActive(scope.type(), scope.id());
        rows.forEach(row -> requireBinding(scope, owner, row));
        return rows;
    }

    @Override
    @Transactional
    public UploadIntent beginUpload(ControlledScope scope, UploadCommand command, int limit) {
        var owner = scope.owner();
        if (!scope.type().equals(command.purposeCode()) || active(scope, owner).size() >= limit)
            throw new BusinessException(DocumentErrorCode.INVALID_UPLOAD);
        return begin(scope.type(), scope.id(), owner, command);
    }

    @Override
    @Transactional
    public void requireComplete(ControlledScope scope, int limit) {
        var rows = active(scope, scope.owner());
        if (rows.size() > limit || rows.stream().anyMatch(d -> d.status() != DocumentStatus.AVAILABLE))
            throw new BusinessException(DocumentErrorCode.INVALID_UPLOAD);
    }

    private DocumentEntity locked(ControlledScope scope, UUID id) {
        var owner = scope.owner();
        var document = repository.findLockedById(id)
                .orElseThrow(() -> new BusinessException(DocumentErrorCode.NOT_FOUND));
        requireBinding(scope, owner, document);
        return document;
    }

    @Override
    @Transactional
    public DocumentSummary completeUpload(ControlledScope scope, UUID id) {
        return complete(locked(scope, id));
    }

    @Override
    @Transactional
    public void delete(ControlledScope scope, UUID id) {
        var document = locked(scope, id);
        document.markDeleted();
        cleanupAfterCommit(document);
    }

    @Override
    @Transactional
    public void deleteScope(ControlledScope scope) {
        for (var document : active(scope, scope.owner())) {
            document.markDeleted();
            cleanupAfterCommit(document);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<DocumentSummary> listAvailable(ControlledScope scope) {
        var owner = scope.owner();
        return repository.findByScopeTypeAndScopeIdAndStatusOrderByCreatedAtDesc(
                scope.type(), scope.id(), DocumentStatus.AVAILABLE).stream().map(document -> {
                    requireBinding(scope, owner, document);
                    return DocumentSummary.from(document);
                }).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public DownloadIntent download(ControlledScope scope, UUID id) {
        var owner = scope.owner();
        var document = repository.findById(id).filter(d -> d.status() == DocumentStatus.AVAILABLE)
                .orElseThrow(() -> new BusinessException(DocumentErrorCode.NOT_FOUND));
        requireBinding(scope, owner, document);
        return sign(document, null);
    }

    private void cleanupAfterCommit(DocumentEntity document) {
        // 数据库提交前不删除对象，避免业务回滚后仍有效的附件丢失。
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                new org.springframework.transaction.support.TransactionSynchronization() {
                    @Override public void afterCommit() {
                        for (var key : List.of(document.stagingObjectKey(), document.objectKey())) {
                            try { storage.remove(document.bucketName(), key); }
                            catch (RuntimeException failure) {
                                org.slf4j.LoggerFactory.getLogger(DocumentService.class).warn("附件已失效，对象清理失败：{}", document.id());
                            }
                        }
                    }
                });
    }

    private void validate(String scopeType, UUID scopeId, UUID actorId, UploadCommand command) {
        boolean archive = ArchiveUploadPolicy.SCOPE.equals(scopeType);
        if (scopeType == null || scopeType.isBlank() || scopeType.length() > 40 || scopeId == null || actorId == null
                || command == null || command.purposeCode() == null || command.purposeCode().isBlank()
                || command.purposeCode().length() > 40 || command.originalName() == null
                || command.originalName().isBlank() || command.originalName().length() > 255
                || command.originalName().contains("/") || command.originalName().contains("\\")
                || command.originalName().chars().anyMatch(Character::isISOControl)
                || command.mediaType() == null || !(archive ? ArchiveUploadPolicy.MEDIA_TYPE.equals(command.mediaType()) && ArchiveUploadPolicy.acceptsName(command.originalName()) : ALLOWED_MEDIA_TYPES.contains(command.mediaType()))
                || command.byteSize() < 1 || command.byteSize() > (archive ? ArchiveUploadPolicy.MAX_BYTES : MAX_FILE_BYTES)
                || command.sha256Hex() == null
                || !SHA256.matcher(command.sha256Hex().toLowerCase(Locale.ROOT)).matches()) {
            throw new BusinessException(DocumentErrorCode.INVALID_UPLOAD);
        }
    }

    private void requireScope(DocumentEntity document, String scopeType, UUID scopeId) {
        if (!document.scopeType().equals(scopeType) || !document.scopeId().equals(scopeId)) {
            throw new BusinessException(DocumentErrorCode.ACCESS_FORBIDDEN);
        }
    }
}
