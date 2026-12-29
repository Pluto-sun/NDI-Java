package com.pluto.ndi.documents.config;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** 对象存储连接配置；生产凭据由环境变量提供。 */
@Validated
@ConfigurationProperties(prefix = "ndi.storage")
public record StorageProperties(
        @NotBlank String endpoint,
        String publicEndpoint,
        @NotBlank String accessKey,
        @NotBlank String secretKey,
        @NotBlank String bucket,
        boolean autoCreateBucket,
        String signingRegion,
        @org.springframework.boot.context.properties.bind.DefaultValue("true") boolean sameOrigin
) {
    @org.springframework.boot.context.properties.bind.ConstructorBinding
    public StorageProperties {
        if (!sameOrigin && (publicEndpoint == null || publicEndpoint.isBlank()))
            throw new IllegalArgumentException("绝对链接模式必须配置 NDI_MINIO_PUBLIC_ENDPOINT");
        if (sameOrigin && (signingRegion == null || signingRegion.isBlank())) signingRegion = "us-east-1";
    }

    public StorageProperties(String endpoint, String publicEndpoint, String accessKey, String secretKey,
                             String bucket, boolean autoCreateBucket, String signingRegion) {
        this(endpoint, publicEndpoint, accessKey, secretKey, bucket, autoCreateBucket, signingRegion, true);
    }
}
