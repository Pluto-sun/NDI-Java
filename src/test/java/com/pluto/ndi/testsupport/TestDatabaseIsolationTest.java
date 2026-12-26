package com.pluto.ndi.testsupport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.Banner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.support.GenericApplicationContext;
import org.springframework.core.env.Environment;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

class TestDatabaseIsolationTest {
    // No auto-configuration, JDBC driver, real environment or container. Stand in for eager initializers.
    static class Probe {}

    @Test void permitsContextWithoutDatabaseBeans() {
        try (var context = new GenericApplicationContext()) {
            context.setEnvironment(new MockEnvironment().withProperty("spring.datasource.url", "jdbc:stub:external"));
            new TestDatabaseIsolation().initialize(context);
            context.registerBean(Probe.class);
            context.refresh();
            assertThat(context.getBean(Probe.class)).isNotNull();
        }
    }

    private void rejected(Map<String, Object> overrides, String reason) {
        rejected(overrides, reason, Map.of("dataSource", Object.class, "flywayInitializer", Object.class));
    }

    private void rejected(Map<String, Object> overrides, String reason, Map<String, Class<?>> definitions) {
        var environment = new MockEnvironment();
        environment.getPropertySources().addFirst(new SystemEnvironmentPropertySource("systemEnvironment", overrides));
        var attempts = new AtomicInteger();
        var app = new SpringApplication(Probe.class);
        app.setEnvironment(environment);
        app.setWebApplicationType(WebApplicationType.NONE);
        app.setBannerMode(Banner.Mode.OFF);
        app.setLogStartupInfo(false);
        app.addInitializers(context -> {
            var beans = (GenericApplicationContext) context;
            definitions.forEach((name, type) -> {
                beans.registerBean(name, type, () -> {
                    attempts.incrementAndGet();
                    throw new AssertionError("Unexpected initialization of " + name);
                });
            });
        });
        assertThatThrownBy(() -> {
            try (var ignored = app.run("--spring.profiles.active=local")) {}
        }).isInstanceOf(IllegalStateException.class).hasMessageContaining("Untrusted test database").hasMessageContaining(reason);
        assertThat(attempts).hasValue(0);
    }

    @Nested class MissingDynamicProperties {
        @Test void customDataSourceWithoutFlyway() {
            rejected(Map.of("SPRING_DATASOURCE_URL", "jdbc:stub:external", "SPRING_FLYWAY_ENABLED", "false"),
                    "expected a TestDatabase URL", Map.of("businessPool", DataSource.class));
        }

        @Nested class SecondLevel {
            @Test void missingContainer() { rejected(Map.of(), "expected a TestDatabase URL"); }

            @Test void standaloneFlywayWithoutDataSource() {
                rejected(Map.of("SPRING_FLYWAY_URL", "jdbc:stub:external"),
                        "expected a TestDatabase URL", Map.of("migration", Flyway.class));
            }

            @Test void environmentRedirectsBusinessPoolWithoutFlyway() {
                rejected(Map.of("SPRING_DATASOURCE_URL", "jdbc:stub:external", "SPRING_FLYWAY_ENABLED", "false"),
                        "expected a TestDatabase URL");
            }
        }
    }

    private static final String STUB = "jdbc:stub:isolated";

    @AfterAll static void cleanup() {
        TestDatabaseIsolation.ENDPOINTS.remove(STUB);
    }

    @Test void independentFlywayUrl() {
        TestDatabaseIsolation.ENDPOINTS.add(STUB);
        rejected(Map.of("SPRING_DATASOURCE_URL", STUB, "SPRING_FLYWAY_URL", "jdbc:stub:external"),
                "spring.flyway.url");
    }

    @Test void hikariOverridesContainerUrl() {
        TestDatabaseIsolation.ENDPOINTS.add(STUB);
        rejected(Map.of("SPRING_DATASOURCE_URL", STUB, "SPRING_DATASOURCE_HIKARI_JDBCURL", "jdbc:stub:external"),
                "spring.datasource.hikari.jdbc-url");
    }

    static class RegisteredPool {
        @Bean
        DriverManagerDataSource businessPool(Environment environment) {
            return new DriverManagerDataSource(environment.getRequiredProperty("spring.datasource.url"));
        }
    }

    @Nested
    @SpringBootTest(classes = RegisteredPool.class, webEnvironment = SpringBootTest.WebEnvironment.NONE)
    class WithContainer {
        @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) {
            TestDatabaseIsolation.ENDPOINTS.add(STUB);
            registry.add("spring.datasource.url", () -> STUB);
        }

        @Test void bindsRegisteredPool(@Autowired DriverManagerDataSource pool) {
            assertThat(pool.getUrl()).isEqualTo(STUB);
        }

        @Nested class Inherited {
            @Test void permitsRegisteredEndpoint(@Autowired Environment environment) {
                assertThat(environment.getProperty("spring.datasource.url")).isEqualTo(STUB);
            }
        }
    }
}
