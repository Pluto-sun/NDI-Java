package com.pluto.ndi.testsupport;

import com.pluto.ndi.identity.service.IdentityBootstrapService;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.scheduling.config.TaskManagementConfigUtils;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;

/** Shared migrated schema and properties; committed database writes are reset before every test. */
public abstract class ApplicationMySqlIT extends SharedMySqlIT {
    protected static final TestDatabase MYSQL = migratedDatabase();
    private static final GenericContainer<?> STORAGE = startStorage();
    private static final io.minio.MinioClient STORAGE_CLIENT = io.minio.MinioClient.builder()
            .endpoint("http://" + STORAGE.getHost() + ":" + STORAGE.getMappedPort(9000))
            .credentials("ndi_test_admin", "ndi_test_password").build();
    @Autowired private IdentityBootstrapService bootstrap;
    @Autowired private ApplicationContext context;

    private static TestDatabase migratedDatabase() {
        var database = isolatedDatabase("application_it");
        Flyway.configure().outOfOrder(true).dataSource(database.getJdbcUrl(), database.getUsername(), database.getPassword()).load().migrate();
        database.captureBaseline();
        System.out.println("IT_BASELINE_MIGRATED application_it");
        return database;
    }
    private static GenericContainer<?> startStorage() {
        var storage = new GenericContainer<>("netiedge/minio:RELEASE.2025-01-20T14-49-07Z")
                .withTmpFs(Map.of("/data", "rw,size=256m"))
                .withCreateContainerCmdModifier(cmd -> cmd.getHostConfig().withAutoRemove(true))
                .withEnv("MINIO_ROOT_USER", "ndi_test_admin").withEnv("MINIO_ROOT_PASSWORD", "ndi_test_password")
                .withCommand("server /data").withExposedPorts(9000)
                .waitingFor(Wait.forHttp("/minio/health/live").forPort(9000));
        storage.start(); // Ryuk owns shutdown and container/volume cleanup after all cached Spring contexts have closed.
        return storage;
    }
    // 测试夹具无 Web 代理，用同一签名主机解析根路径。
    protected static java.net.URI storageUri(String path) {
        return java.net.URI.create("http://" + STORAGE.getHost() + ":" + STORAGE.getMappedPort(9000)).resolve(path);
    }

    @DynamicPropertySource
    static void sharedProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", MYSQL::getJdbcUrl);
        registry.add("spring.datasource.username", MYSQL::getUsername);
        registry.add("spring.datasource.password", MYSQL::getPassword);
        registry.add("spring.flyway.enabled", () -> false);
        registry.add("ndi.storage.endpoint", () -> "http://" + STORAGE.getHost() + ":" + STORAGE.getMappedPort(9000));
        registry.add("ndi.storage.public-endpoint", () -> "http://" + STORAGE.getHost() + ":" + STORAGE.getMappedPort(9000));
        registry.add("ndi.storage.access-key", () -> "ndi_test_admin");
        registry.add("ndi.storage.secret-key", () -> "ndi_test_password");
        registry.add("ndi.storage.auto-create-bucket", () -> true);
    }
    @BeforeEach
    void isolateCommittedData(org.junit.jupiter.api.TestInfo test) {
        if (context.containsBean(TaskManagementConfigUtils.SCHEDULED_ANNOTATION_PROCESSOR_BEAN_NAME)) {
            throw new IllegalStateException("Ordinary IT must not run background scheduled jobs");
        }
        MYSQL.restoreBaseline();
        resetStorage();
        bootstrap.initialize();
        context.getBean(com.pluto.ndi.projects.service.ProjectMonthlySnapshotService.class).initialize();
        System.out.println("IT_DATA_RESET " + test.getDisplayName());
    }
    private static void resetStorage() {
        var client = STORAGE_CLIENT;
        try {
            for (var bucket : client.listBuckets()) {
                for (var result : client.listObjects(io.minio.ListObjectsArgs.builder().bucket(bucket.name()).recursive(true).build())) {
                    client.removeObject(io.minio.RemoveObjectArgs.builder().bucket(bucket.name()).object(result.get().objectName()).build());
                }
            }
        } catch (Exception exception) { throw new IllegalStateException("Cannot isolate test storage", exception); }
    }

}
