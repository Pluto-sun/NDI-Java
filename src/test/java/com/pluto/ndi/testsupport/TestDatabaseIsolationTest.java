package com.pluto.ndi.testsupport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.Banner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.support.GenericApplicationContext;
import org.springframework.core.env.Environment;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

class TestDatabaseIsolationTest {
    // No auto-configuration, JDBC driver, real environment or container. Stand in for eager initializers.
    static class Probe {}

    private void rejected(Map<String, Object> overrides, String reason) {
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
            for (String name : new String[]{"dataSource", "flywayInitializer"}) {
                beans.registerBean(name, Object.class, () -> {
                    attempts.incrementAndGet();
                    return new Object();
                });
            }
        });
        assertThatThrownBy(() -> {
            try (var ignored = app.run("--spring.profiles.active=local")) {}
        }).isInstanceOf(IllegalStateException.class).hasMessageContaining("Untrusted test database").hasMessageContaining(reason);
        assertThat(attempts).hasValue(0);
    }

    @Nested class MissingDynamicProperties {
        @Nested class SecondLevel {
            @Test void missingContainer() { rejected(Map.of(), "expected a TestDatabase URL"); }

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

    @Nested
    @SpringBootTest(classes = Probe.class, webEnvironment = SpringBootTest.WebEnvironment.NONE)
    class WithContainer {
        @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) {
            TestDatabaseIsolation.ENDPOINTS.add(STUB);
            registry.add("spring.datasource.url", () -> STUB);
        }

        @Nested class Inherited {
            @Test void permitsRegisteredEndpoint(@Autowired Environment environment) {
                assertThat(environment.getProperty("spring.datasource.url")).isEqualTo(STUB);
            }
        }
    }
}
