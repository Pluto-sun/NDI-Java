package com.pluto.ndi.documents.service;

import com.pluto.ndi.shared.excel.ExportFormat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowable;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;

import com.pluto.ndi.documents.config.StorageProperties;
import com.pluto.ndi.documents.domain.DocumentErrorCode;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@Testcontainers(disabledWithoutDocker = true)
class MinioObjectStorageIT {

    @Container
    static final GenericContainer<?> MINIO = new GenericContainer<>(DockerImageName.parse(
            "netiedge/minio:RELEASE.2025-01-20T14-49-07Z@sha256:e6c282005f6c8496256f8fd07e9a8b82073344c217ea87436d9af888db67eb0e"))
            .withTmpFs(java.util.Map.of("/data", "rw,size=256m"))
            .withCreateContainerCmdModifier(cmd -> cmd.getHostConfig().withAutoRemove(true))
            // Keep the 100 MiB staging object and its sealed copy within the 256 MiB tmpfs.
            .withEnv("MINIO_COMPRESSION_ENABLE", "on")
            .withEnv("MINIO_COMPRESSION_MIME_TYPES", "application/octet-stream")
            .withExposedPorts(9000)
            .withEnv("MINIO_ROOT_USER", "ndi_minio_test")
            .withEnv("MINIO_ROOT_PASSWORD", "ndi_minio_test_password")
            .withCommand("server", "/data", "--console-address", ":9001")
            .waitingFor(Wait.forHttp("/minio/health/live").forPort(9000));

    @Test
    void sealsVerifiedObjectAndIgnoresLaterStagingOverwrite() throws Exception {
        var endpoint = "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000);
        var storage = new MinioObjectStorage(new StorageProperties(
                endpoint, endpoint, "ndi_minio_test", "ndi_minio_test_password", "ndi-it-documents", true, "us-east-1"));
        var http = HttpClient.newHttpClient();
        var key = UUID.randomUUID().toString();
        var stagingKey = "staging/" + key;
        var objectKey = "objects/" + key;
        var original = "%PDF-1.7\n测试文件".getBytes(StandardCharsets.UTF_8);
        var expectedHash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(original));

        storage.ensureBucket("ndi-it-documents");
        var uploadUrl = storage.signUpload("ndi-it-documents", stagingKey);
        var upload = HttpRequest.newBuilder(URI.create(endpoint).resolve(uploadUrl))
                .header("Content-Type", "application/pdf")
                .PUT(HttpRequest.BodyPublishers.ofByteArray(original)).build();
        assertThat(http.send(upload, HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(200);

        assertThat(storage.sealAndVerify("ndi-it-documents", stagingKey, objectKey,
                original.length, "application/pdf", expectedHash)).isNotBlank();
        var downloadUrl = storage.signDownload("ndi-it-documents", objectKey);
        assertThat(http.send(HttpRequest.newBuilder(URI.create(endpoint).resolve(downloadUrl)).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray()).body()).isEqualTo(original);

        var filename = "原始材料 01.pdf";
        var attachment = http.send(HttpRequest.newBuilder(URI.create(endpoint).resolve(
                storage.signAttachment("ndi-it-documents", objectKey, filename))).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray());
        assertThat(attachment.statusCode()).isEqualTo(200);
        assertThat(attachment.body()).isEqualTo(original);
        var disposition = org.springframework.http.ContentDisposition.parse(
                attachment.headers().firstValue("Content-Disposition").orElseThrow());
        assertThat(disposition.isAttachment()).isTrue();
        assertThat(disposition.getFilename()).isEqualTo(filename);

        var overwritten = HttpRequest.newBuilder(URI.create(endpoint).resolve(uploadUrl))
                .header("Content-Type", "application/pdf")
                .PUT(HttpRequest.BodyPublishers.ofString("替换内容")).build();
        assertThat(http.send(overwritten, HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(200);
        var replacement = "替换内容".getBytes(StandardCharsets.UTF_8);
        var replacementHash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(replacement));
        var invalidContent = catchThrowable(() -> storage.sealAndVerify(
                "ndi-it-documents", stagingKey, "objects/invalid-" + key,
                replacement.length, "application/pdf", replacementHash));
        assertThat(invalidContent).isInstanceOf(BusinessException.class);
        assertThat(((BusinessException) invalidContent).errorCode()).isEqualTo(DocumentErrorCode.INTEGRITY_FAILED);
        assertThat(http.send(HttpRequest.newBuilder(URI.create(endpoint).resolve(downloadUrl)).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray()).body()).isEqualTo(original);
    }

    @Test
    void readsServerGeneratedCsvThroughInternalEndpoint() throws Exception {
        var endpoint = "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000);
        var storage = new MinioObjectStorage(new StorageProperties(
                endpoint, "http://127.0.0.1:1", "ndi_minio_test", "ndi_minio_test_password", "ndi-it-exports", true, null));
        var exportId = UUID.randomUUID();
        var content = "\uFEFF项目编号\r\nNDI-1\r\n".getBytes(StandardCharsets.UTF_8);

        storage.storeCsv(exportId, content);
        try (var stream = storage.openCsv(exportId)) {
            assertThat(stream.readAllBytes()).isEqualTo(content);
        }
        assertThatThrownBy(() -> storage.openExport(exportId, ExportFormat.XLSX))
                .isInstanceOfSatisfying(BusinessException.class,
                        error -> assertThat(error.errorCode()).isEqualTo(DocumentErrorCode.NOT_AVAILABLE));
        var workbook = ExportFormat.XLSX.render(java.util.List.of("项目编号"), java.util.List.of());
        storage.storeExport(exportId, ExportFormat.XLSX, workbook);
        try (var stream = storage.openExport(exportId, ExportFormat.XLSX)) {
            assertThat(stream.readAllBytes()).isEqualTo(workbook);
        }
        try (var stream = storage.openCsv(exportId)) {
            assertThat(stream.readAllBytes()).isEqualTo(content);
        }
        assertThatThrownBy(() -> storage.openCsv(UUID.randomUUID()))
                .isInstanceOfSatisfying(BusinessException.class,
                        error -> assertThat(error.errorCode()).isEqualTo(DocumentErrorCode.NOT_AVAILABLE));
    }
    @Test
    void archivesVerifyFullHundredMebibytesWithoutOldTwentyMebibyteLimit() throws Exception {
        var endpoint = "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000);
        var storage = new MinioObjectStorage(new StorageProperties(endpoint, endpoint, "ndi_minio_test", "ndi_minio_test_password", "ndi-it-documents", true, "us-east-1"));
        var path = java.nio.file.Files.createTempFile("ndi-archive-limit-", ".zip");
        long payload = 100L*1024*1024 - 100;
        byte[] block = new byte[8192];
        var crc = new java.util.zip.CRC32();
        for (long left=payload;left>0;) { int count=(int)Math.min(left, block.length); crc.update(block,0,count); left-=count; }
        try {
            try(var zip = new java.util.zip.ZipOutputStream(java.nio.file.Files.newOutputStream(path))) {
                var entry=new java.util.zip.ZipEntry("a"); entry.setMethod(java.util.zip.ZipEntry.STORED); entry.setSize(payload); entry.setCrc(crc.getValue()); zip.putNextEntry(entry);
                for(long left=payload;left>0;) { int count=(int)Math.min(left,block.length);zip.write(block,0,count);left-=count; }
                zip.closeEntry();
            }
            assertThat(java.nio.file.Files.size(path)).isEqualTo(100L*1024*1024);
            var digest=MessageDigest.getInstance("SHA-256");
            try(var stream=java.nio.file.Files.newInputStream(path)) { int n;while((n=stream.read(block))!=-1) digest.update(block,0,n); }
            var hash=HexFormat.of().formatHex(digest.digest());
            storage.ensureBucket("ndi-it-documents");
            var key="staging/"+UUID.randomUUID(); var target="objects/"+UUID.randomUUID();
            var response=HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create(endpoint).resolve(storage.signUpload("ndi-it-documents",key))).header("Content-Type","application/octet-stream").PUT(HttpRequest.BodyPublishers.ofFile(path)).build(),HttpResponse.BodyHandlers.discarding());
            assertThat(response.statusCode()).isEqualTo(200);
            assertThat(storage.sealAndVerify("ndi-it-documents",key,target,java.nio.file.Files.size(path),"application/octet-stream",hash)).isNotBlank();
            storage.remove("ndi-it-documents",key);storage.remove("ndi-it-documents",target);
        } finally { java.nio.file.Files.deleteIfExists(path); }
    }

    @Test
    void legacyRegisteredEntriesUploadAndDownloadSameObjectThroughRealProxyWithoutRewritingSignature() throws Exception {
        try(var network=org.testcontainers.containers.Network.newNetwork();
            var backend=new GenericContainer<>(DockerImageName.parse("netiedge/minio:RELEASE.2025-01-20T14-49-07Z"))
                .withTmpFs(java.util.Map.of("/data", "rw,size=256m"))
                .withCreateContainerCmdModifier(cmd -> cmd.getHostConfig().withAutoRemove(true))
                .withNetwork(network).withNetworkAliases("file-backend").withExposedPorts(9000)
                .withEnv("MINIO_ROOT_USER","ndi_dual_test").withEnv("MINIO_ROOT_PASSWORD","ndi_dual_test_password")
                .withCommand("server","/data").waitingFor(Wait.forHttp("/minio/health/live").forPort(9000));
            var proxy=new GenericContainer<>(DockerImageName.parse("nginx:1.26.1")).withNetwork(network).withExposedPorts(8088,8010)) {
            backend.start();
            String conf="events {} http { server { listen 8088; listen 8010; location / { proxy_pass http://file-backend:9000; proxy_set_header Host $http_host; } } }";
            proxy.withCopyToContainer(org.testcontainers.images.builder.Transferable.of(conf),"/etc/nginx/nginx.conf");
            proxy.start();
            String first="http://"+proxy.getHost()+":"+proxy.getMappedPort(8088);
            String second="http://"+proxy.getHost()+":"+proxy.getMappedPort(8010);
            var props=new StorageProperties("http://"+backend.getHost()+":"+backend.getMappedPort(9000),first,"ndi_dual_test","ndi_dual_test_password","ndi-documents",true,"us-east-1",false);
            var storage=new MinioObjectStorage(props,new BrowserStorageEndpointResolver(props,new com.pluto.ndi.documents.config.BrowserStorageProperties(java.util.List.of(first,second))));
            storage.ensureBucket("ndi-documents");
            byte[] body="%PDF-1.7\n双入口验收".getBytes(StandardCharsets.UTF_8);
            String key="staging/"+UUID.randomUUID(), object="objects/"+UUID.randomUUID();
            String digest=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(body));
            var http=HttpClient.newHttpClient();
            String upload=withEntry(first,()->storage.signUpload("ndi-documents",key));
            assertThat(upload).startsWith(first+"/");
            assertThat(http.send(HttpRequest.newBuilder(URI.create(upload)).header("Content-Type","application/pdf").PUT(HttpRequest.BodyPublishers.ofByteArray(body)).build(),HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(200);
            storage.sealAndVerify("ndi-documents",key,object,body.length,"application/pdf",digest);
            for(String entry:java.util.List.of(first,second)) {
                String link=withEntry(entry,()->storage.signAttachment("ndi-documents",object,"原始材料.pdf"));
                assertThat(link).startsWith(entry+"/");
                var response=http.send(HttpRequest.newBuilder(URI.create(link)).GET().build(),HttpResponse.BodyHandlers.ofByteArray());
                assertThat(response.statusCode()).isEqualTo(200);assertThat(response.body()).isEqualTo(body);
            }
            String firstGet=withEntry(first,()->storage.signDownload("ndi-documents",object));
            String tampered=second+firstGet.substring(first.length());
            assertThat(http.send(HttpRequest.newBuilder(URI.create(tampered)).GET().build(),HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(403);
        }
    }

    private String withEntry(String entry, java.util.function.Supplier<String> action) {
        var uri=URI.create(entry);var request=new org.springframework.mock.web.MockHttpServletRequest();
        request.setScheme(uri.getScheme());request.addHeader("Host",uri.getRawAuthority());request.setRemoteAddr("127.0.0.1");
        org.springframework.web.context.request.RequestContextHolder.setRequestAttributes(new org.springframework.web.context.request.ServletRequestAttributes(request));
        try { return action.get(); } finally { org.springframework.web.context.request.RequestContextHolder.resetRequestAttributes(); }
    }

}
