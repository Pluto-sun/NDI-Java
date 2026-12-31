package com.pluto.ndi.documents.service;

import com.pluto.ndi.shared.excel.ExportFormat;

import com.pluto.ndi.documents.util.ArchiveUploadPolicy;
import java.io.IOException;
import java.io.ByteArrayInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.concurrent.TimeUnit;
import java.util.UUID;

import com.pluto.ndi.documents.config.StorageProperties;
import com.pluto.ndi.documents.domain.DocumentErrorCode;
import com.pluto.ndi.shared.web.BusinessException;
import io.minio.BucketExistsArgs;
import io.minio.CopyObjectArgs;
import io.minio.GetObjectArgs;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.Http;
import io.minio.MakeBucketArgs;
import io.minio.PutObjectArgs;
import io.minio.MinioClient;
import io.minio.StatObjectArgs;
import io.minio.SourceObject;
import io.minio.errors.MinioException;
import io.minio.errors.ErrorResponseException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** 将待上传对象复制到仅由服务端写入的正式对象键，防止预签名链接到期前覆盖已验证内容。 */
@Component
class MinioObjectStorage implements ObjectStorage, ExportFileDirectory {

    private static final Logger LOGGER = LoggerFactory.getLogger(MinioObjectStorage.class);
    private static final long MAX_FILE_BYTES = 20L * 1024 * 1024;

    private final StorageProperties properties;
    private final MinioClient internalClient;
    private final MinioClient publicSigner;
    private final BrowserStorageEndpointResolver endpoints;
    private final java.util.Map<String, MinioClient> browserSigners;

    MinioObjectStorage(StorageProperties properties) {
        this(properties, new BrowserStorageEndpointResolver(properties,
                new com.pluto.ndi.documents.config.BrowserStorageProperties(java.util.List.of())));
    }

    @org.springframework.beans.factory.annotation.Autowired
    MinioObjectStorage(StorageProperties properties, BrowserStorageEndpointResolver endpoints) {
        this.properties = properties;
        this.endpoints = endpoints;
        this.internalClient = signer(properties.endpoint());
        this.publicSigner = properties.sameOrigin() ? internalClient : signer(properties.publicEndpoint());
        var clients = new java.util.LinkedHashMap<String, MinioClient>();
        if (!properties.sameOrigin()) {
            for (String origin : endpoints.approvedOrigins()) clients.put(origin, signer(origin));
        }
        browserSigners = java.util.Map.copyOf(clients);
    }

    private MinioClient signer(String endpoint) {
        var builder = MinioClient.builder().endpoint(endpoint)
                .credentials(properties.accessKey(), properties.secretKey());
        // 固定 Region，签名无需通过浏览器入口探测桶。
        if (properties.signingRegion() != null && !properties.signingRegion().isBlank())
            builder.region(properties.signingRegion().strip());
        return builder.build();
    }

    private String presign(GetPresignedObjectUrlArgs args) throws MinioException {
        // 两种模式均校验入口。默认签名只绑定内部 Host，代理须原样转发路径及查询串。
        String entry = endpoints.endpoint();
        if (!properties.sameOrigin())
            return browserSigners.getOrDefault(entry, publicSigner).getPresignedObjectUrl(args);
        var signed = java.net.URI.create(internalClient.getPresignedObjectUrl(args));
        return signed.getRawPath() + "?" + signed.getRawQuery();
    }

    @Override
    public void ensureBucket(String bucket) {
        try {
            if (internalClient.bucketExists(BucketExistsArgs.builder().bucket(bucket).build())) {
                return;
            }
            if (!properties.autoCreateBucket()) {
                throw new BusinessException(DocumentErrorCode.STORAGE_UNAVAILABLE);
            }
            try {
                internalClient.makeBucket(MakeBucketArgs.builder().bucket(bucket).build());
            } catch (MinioException concurrentCreate) {
                if (!internalClient.bucketExists(BucketExistsArgs.builder().bucket(bucket).build())) {
                    throw concurrentCreate;
                }
            }
        } catch (MinioException exception) {
            throw storageFailure(exception);
        }
    }

    @Override
    public String signUpload(String bucket, String stagingObjectKey) {
        try {
            return presign(GetPresignedObjectUrlArgs.builder()
                    .method(Http.Method.PUT).bucket(bucket).object(stagingObjectKey)
                    .expiry(10, TimeUnit.MINUTES).build());
        } catch (MinioException exception) {
            throw storageFailure(exception);
        }
    }

    @Override
    public String sealAndVerify(
            String bucket, String stagingObjectKey, String objectKey,
            long expectedSize, String expectedMediaType, String expectedSha256
    ) {
        try {
            var staging = internalClient.statObject(StatObjectArgs.builder()
                    .bucket(bucket).object(stagingObjectKey).build());
            if (staging.size() != expectedSize || !expectedMediaType.equals(staging.contentType())) {
                throw new BusinessException(DocumentErrorCode.INTEGRITY_FAILED);
            }
            internalClient.copyObject(CopyObjectArgs.builder()
                    .bucket(bucket).object(objectKey)
                    .source(SourceObject.builder().bucket(bucket).object(stagingObjectKey).build())
                    .build());
            var sealed = internalClient.statObject(StatObjectArgs.builder()
                    .bucket(bucket).object(objectKey).build());
            if (sealed.size() != expectedSize || !expectedMediaType.equals(sealed.contentType())
                    || !expectedSha256.equals(sha256(bucket, objectKey, expectedMediaType))) {
                throw new BusinessException(DocumentErrorCode.INTEGRITY_FAILED);
            }
            return sealed.etag();
        } catch (ErrorResponseException exception) {
            if ("NoSuchKey".equals(exception.errorResponse().code())) {
                throw new BusinessException(DocumentErrorCode.NOT_AVAILABLE);
            }
            throw storageFailure(exception);
        } catch (MinioException | IOException exception) {
            throw storageFailure(exception);
        }
    }

    @Override
    public String signDownload(String bucket, String objectKey) {
        return signGet(bucket, objectKey, java.util.Map.of());
    }

    @Override
    public String signAttachment(String bucket, String objectKey, String filename) {
        var disposition = org.springframework.http.ContentDisposition.attachment()
                .filename(filename, java.nio.charset.StandardCharsets.UTF_8).build().toString();
        return signGet(bucket, objectKey, java.util.Map.of(
                "response-content-disposition", disposition, "response-content-type", "application/octet-stream"));
    }

    private String signGet(String bucket, String objectKey, java.util.Map<String, String> responseHeaders) {
        try {
            return presign(GetPresignedObjectUrlArgs.builder()
                    .method(Http.Method.GET).bucket(bucket).object(objectKey)
                    .extraQueryParams(responseHeaders)
                    .expiry(5, TimeUnit.MINUTES).build());
        } catch (MinioException exception) {
            throw storageFailure(exception);
        }
    }

    @Override
    public void storeExport(UUID exportId, ExportFormat format, byte[] content) {
        store(properties.bucket(), exportKey(exportId, format), format.mediaType().toString(), content);
    }

    @Override
    public String store(String bucket, String key, String mediaType, byte[] content) {
        ensureBucket(bucket);
        try (var stream = new ByteArrayInputStream(content)) {
            return internalClient.putObject(PutObjectArgs.builder()
                    .bucket(bucket).object(key)
                    .stream(stream, (long) content.length, -1L)
                    .contentType(mediaType).build()).etag();
        } catch (MinioException | IOException exception) {
            throw storageFailure(exception);
        }
    }

    @Override
    public void remove(String bucket, String key) {
        try {
            internalClient.removeObject(io.minio.RemoveObjectArgs.builder().bucket(bucket).object(key).build());
        } catch (MinioException exception) {
            throw storageFailure(exception);
        }
    }

    @Override
    public java.io.InputStream openExport(UUID exportId, ExportFormat format) {
        try {
            return internalClient.getObject(GetObjectArgs.builder()
                    .bucket(properties.bucket()).object(exportKey(exportId, format)).build());
        } catch (ErrorResponseException exception) {
            if ("NoSuchKey".equals(exception.errorResponse().code())) {
                throw new BusinessException(DocumentErrorCode.NOT_AVAILABLE);
            }
            throw storageFailure(exception);
        } catch (MinioException exception) {
            throw storageFailure(exception);
        }
    }

    private String exportKey(UUID exportId, ExportFormat format) {
        return com.pluto.ndi.documents.util.ObjectStorageKeys.projectExport(exportId, format);
    }

    private String sha256(String bucket, String objectKey, String mediaType) throws MinioException, IOException {
        try (var stream = internalClient.getObject(GetObjectArgs.builder().bucket(bucket).object(objectKey).build())) {
            var digest = MessageDigest.getInstance("SHA-256");
            var prefix = stream.readNBytes(512);
            if (!matchesSignature(prefix, mediaType)) {
                throw new BusinessException(DocumentErrorCode.INTEGRITY_FAILED);
            }
            digest.update(prefix);
            var buffer = new byte[8192];
            long total = prefix.length;
            int read;
            while ((read = stream.read(buffer)) != -1) {
                total += read;
                if (total > (ArchiveUploadPolicy.MEDIA_TYPE.equals(mediaType) ? ArchiveUploadPolicy.MAX_BYTES : MAX_FILE_BYTES)) {
                    throw new BusinessException(DocumentErrorCode.INTEGRITY_FAILED);
                }
                digest.update(buffer, 0, read);
            }
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("运行环境缺少 SHA-256 算法", exception);
        }
    }

    private boolean matchesSignature(byte[] prefix, String mediaType) {
        return switch (mediaType) {
            case "application/pdf" -> startsWith(prefix, new int[]{0x25, 0x50, 0x44, 0x46, 0x2D});
            case "image/png" -> startsWith(prefix, new int[]{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A});
            case "image/webp" -> prefix.length >= 16
                    && startsWith(prefix, new int[]{'R', 'I', 'F', 'F'})
                    && startsWith(java.util.Arrays.copyOfRange(prefix, 8, 16),
                            new int[]{'W', 'E', 'B', 'P', 'V', 'P', '8'})
                    && (prefix[15] == ' ' || prefix[15] == 'L' || prefix[15] == 'X');
            case "image/jpeg" -> startsWith(prefix, new int[]{0xFF, 0xD8, 0xFF});
            case "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    "application/vnd.openxmlformats-officedocument.presentationml.presentation" ->
                    startsWith(prefix, new int[]{0x50, 0x4B, 0x03, 0x04});
            case ArchiveUploadPolicy.MEDIA_TYPE -> ArchiveUploadPolicy.signature(prefix);
            default -> false;
        };
    }

    private boolean startsWith(byte[] bytes, int[] signature) {
        if (bytes.length < signature.length) {
            return false;
        }
        for (int index = 0; index < signature.length; index++) {
            if ((bytes[index] & 0xFF) != signature[index]) {
                return false;
            }
        }
        return true;
    }

    private BusinessException storageFailure(Exception cause) {
        LOGGER.error("对象存储操作失败", cause);
        return new BusinessException(DocumentErrorCode.STORAGE_UNAVAILABLE);
    }
}
