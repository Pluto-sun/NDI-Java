package com.pluto.ndi.testsupport;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationInitializer;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;

/** Independent of test class inheritance. Never start a container just to validate an endpoint. */
public final class TestDatabaseIsolation implements ApplicationContextInitializer<ConfigurableApplicationContext> {
    static final Set<String> ENDPOINTS = ConcurrentHashMap.newKeySet();

    @Override
    public void initialize(ConfigurableApplicationContext context) {
        // DynamicPropertySource is installed by Spring Test during context customization.
        // Check after customization but before DataSource or Flyway bean creation.
        context.addBeanFactoryPostProcessor(factory -> {
            // Inspect definitions after configuration parsing, without initializing FactoryBeans.
            // Keep conventional names guarded even when a factory hides the product type.
            if (!factory.containsBean("dataSource") && !factory.containsBean("flyway")
                    && !factory.containsBean("flywayInitializer")
                    && factory.getBeanNamesForType(DataSource.class, true, false).length == 0
                    && factory.getBeanNamesForType(Flyway.class, true, false).length == 0
                    && factory.getBeanNamesForType(FlywayMigrationInitializer.class, true, false).length == 0) {
                return;
            }
            var binder = Binder.get(context.getEnvironment());
            String url = binder.bind("spring.datasource.url", String.class).orElse("");
            if (!ENDPOINTS.contains(url)) {
                throw new IllegalStateException("Untrusted test database: expected a TestDatabase URL");
            }
            // Flyway must reuse the application pool. Hikari binds its own properties
            // after Boot has populated it from spring.datasource.url.
            for (String key : List.of("spring.flyway.url", "spring.datasource.jndi-name",
                    "spring.datasource.type", "spring.datasource.driver-class-name",
                    "spring.datasource.hikari.jdbc-url", "spring.datasource.hikari.driver-class-name",
                    "spring.datasource.hikari.data-source-class-name", "spring.datasource.hikari.data-source-jndi",
                    "spring.jpa.properties.hibernate.connection.url",
                    "spring.jpa.properties.jakarta.persistence.jdbc.url")) {
                if (binder.bind(key, String.class).isBound()) {
                    throw new IllegalStateException("Untrusted test database override: " + key);
                }
            }
            if (binder.bind("spring.datasource.hikari.data-source-properties", Map.class).isBound()
                    || binder.bind("spring.flyway.jdbc-properties", Map.class).isBound()) {
                throw new IllegalStateException("Untrusted test database connection properties");
            }
        });
    }
}
