package com.pluto.ndi.documents.service;

import com.pluto.ndi.documents.config.StorageProperties;
import org.junit.jupiter.api.Test;

import java.net.InetAddress;
import java.net.URI;

import static org.assertj.core.api.Assertions.assertThat;

class MinioObjectStorageSigningTest {

    @Test
    void bindsOldConfigurationWithoutPublicEndpointOrSwitch() {
        var source = new org.springframework.boot.context.properties.source.MapConfigurationPropertySource(
                java.util.Map.of("ndi.storage.endpoint", "http://127.0.0.1:9000",
                        "ndi.storage.access-key", "key", "ndi.storage.secret-key", "secret",
                        "ndi.storage.bucket", "docs"));
        var binder = new org.springframework.boot.context.properties.bind.Binder(source);
        var props = binder.bind("ndi.storage", StorageProperties.class).get();
        assertThat(props.sameOrigin()).isTrue();
        assertThat(new MinioObjectStorage(props).signUpload("docs", "staging/key"))
                .startsWith("/docs/staging/key?");
        source.put("ndi.storage.same-origin", "false");
        source.put("ndi.storage.public-endpoint", "https://files.example");
        assertThat(binder.bind("ndi.storage", StorageProperties.class).get().sameOrigin()).isFalse();
    }

    @Test
    void signsRawBucketPathWithoutPublicEndpoint() {
        var storage = new MinioObjectStorage(new StorageProperties(
                "http://127.0.0.1:19000", "", "key", "secret", "docs.test", false, "eu-west-1"));
        String key = "objects/中 +%?#.pdf";
        for (var url : java.util.List.of(storage.signUpload("docs.test", key),
                storage.signDownload("docs.test", key), storage.signAttachment("docs.test", key, "材料 +%.pdf"))) {
            assertThat(url).startsWith("/docs.test/objects/%E4%B8%AD%20%2B%25%3F%23.pdf?")
                    .contains("X-Amz-Signature=", "%2Feu-west-1%2Fs3%2Faws4_request", "X-Amz-SignedHeaders=host");
        }
        assertThat(storage.signAttachment("docs.test", key, "材料 +%.pdf"))
                .contains("response-content-disposition=", "%25E6%259D%2590");
    }

    @Test
    void defaultsToInternalSigningWhenLegacyEnvironmentOmitsRegion() {
        var props = new StorageProperties("http://127.0.0.1:19000", "https://files.example",
                "key", "secret", "docs", false, "");
        assertThat(new MinioObjectStorage(props).signDownload("docs", "objects/key"))
                .startsWith("/docs/objects/key?").contains("%2Fus-east-1%2Fs3%2Faws4_request");
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> new StorageProperties(
                props.endpoint(), "", "key", "secret", "docs", false, "", false))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void signsUploadAndDownloadWithoutConnectingToPublicEndpoint() throws Exception {
        // 只绑定端口，不监听连接，模拟 Java 无法访问浏览器入口。
        try (var socket = new java.net.Socket()) {
            socket.bind(new java.net.InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0));
            int port = socket.getLocalPort();
            var storage = new MinioObjectStorage(new StorageProperties(
                    "http://127.0.0.1:9000", "http://127.0.0.1:" + port,
                    "test-access", "test-secret", "ndi-documents", false, " us-east-1 ", false));

            var upload = URI.create(storage.signUpload("ndi-documents", "staging/upload"));
            var download = URI.create(storage.signDownload("ndi-documents", "objects/download"));

            assertThat(upload.getPath()).isEqualTo("/ndi-documents/staging/upload");
            assertThat(download.getPath()).isEqualTo("/ndi-documents/objects/download");
            for (var url : java.util.List.of(upload, download)) {
                assertThat(url.getPort()).isEqualTo(port);
                assertThat(url.getQuery()).contains("X-Amz-Signature=", "/us-east-1/s3/aws4_request");
            }
        }
    }
    @Test
    void concurrentEntriesNeverShareAnotherRequestsSigningHost() throws Exception {
        var props = new StorageProperties("http://127.0.0.1:9000", "http://public.example:8010", "a", "b", "ndi-documents", false, "us-east-1", false);
        var resolver = new BrowserStorageEndpointResolver(props,new com.pluto.ndi.documents.config.BrowserStorageProperties(java.util.List.of("http://public.example:8010","http://100.127.25.120:8088")));
        var storage = new MinioObjectStorage(props,resolver);
        try(var workers=java.util.concurrent.Executors.newFixedThreadPool(4)) {
            var futures=new java.util.ArrayList<java.util.concurrent.Future<?>>();
            for(int n=0;n<20;n++) {
                final String host=n%2==0?"public.example:8010":"100.127.25.120:8088";
                futures.add(workers.submit(() -> {
                    var request=new org.springframework.mock.web.MockHttpServletRequest(); request.setScheme("http"); request.addHeader("Host",host);
                    org.springframework.web.context.request.RequestContextHolder.setRequestAttributes(new org.springframework.web.context.request.ServletRequestAttributes(request));
                    try {
                        assertThat(storage.signUpload("ndi-documents","staging/a")).startsWith("http://"+host+"/");
                        assertThat(storage.signDownload("ndi-documents","objects/a")).startsWith("http://"+host+"/");
                        assertThat(storage.signAttachment("ndi-documents","objects/a","材料.zip")).startsWith("http://"+host+"/");
                    } finally { org.springframework.web.context.request.RequestContextHolder.resetRequestAttributes(); }
                }));
            }
            for(var future:futures) future.get();
        }
    }

}
