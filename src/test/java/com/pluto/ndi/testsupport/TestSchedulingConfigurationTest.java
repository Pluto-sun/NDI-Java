package com.pluto.ndi.testsupport;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.scheduling.config.TaskManagementConfigUtils;
import org.springframework.core.env.MapPropertySource;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor;
import java.util.Map;

class TestSchedulingConfigurationTest {
    @Test void removesExplicitSchedulingEvenWhenEnableSchedulingIsPresent() {
        try (var context = context(false)) {
            assertThat(context.containsBean(TaskManagementConfigUtils.SCHEDULED_ANNOTATION_PROCESSOR_BEAN_NAME)).isFalse();
            assertThat(context.getBean(Job.class)).isNotNull();
        }
    }
    @Test void schedulingSpecialistCanOptInLocally() {
        try (var context = context(true)) {
            assertThat(context.getBean(ScheduledAnnotationBeanPostProcessor.class).getScheduledTasks()).hasSize(1);
        }
    }
    private AnnotationConfigApplicationContext context(boolean enabled) {
        var context = new AnnotationConfigApplicationContext();
        context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("test", Map.of("spring.task.scheduling.enabled", enabled)));
        context.register(ConfigurationWithScheduling.class);
        context.refresh();
        return context;
    }
    @Configuration(proxyBeanMethods = false)
    @EnableScheduling
    @Import(TestSchedulingConfiguration.class)
    static class ConfigurationWithScheduling {
        @Bean Job job() { return new Job(); }
    }
    static class Job {
        @Scheduled(fixedDelay = 86400000, initialDelay = 86400000)
        void poll() { throw new AssertionError("Should not execute during this test"); }
    }
}
