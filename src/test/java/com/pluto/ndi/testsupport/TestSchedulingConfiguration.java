package com.pluto.ndi.testsupport;

import org.springframework.beans.BeansException;
import org.springframework.beans.factory.config.ConfigurableListableBeanFactory;
import org.springframework.beans.factory.support.BeanDefinitionRegistry;
import org.springframework.beans.factory.support.BeanDefinitionRegistryPostProcessor;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.EnvironmentAware;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.config.TaskManagementConfigUtils;
import org.springframework.core.env.Environment;

/** Explicit @EnableScheduling bypasses Boot's scheduling properties; disable registration in tests. */
@TestConfiguration(proxyBeanMethods = false)
public class TestSchedulingConfiguration {
    @Bean
    static SchedulingSwitch integrationSchedulingSwitch() { return new SchedulingSwitch(); }

    static final class SchedulingSwitch implements BeanDefinitionRegistryPostProcessor, EnvironmentAware {
        private Environment environment;
        @Override public void setEnvironment(Environment environment) { this.environment = environment; }
        @Override public void postProcessBeanDefinitionRegistry(BeanDefinitionRegistry registry) throws BeansException {
            if (!environment.getProperty("spring.task.scheduling.enabled", Boolean.class, false)
                    && registry.containsBeanDefinition(TaskManagementConfigUtils.SCHEDULED_ANNOTATION_PROCESSOR_BEAN_NAME)) {
                registry.removeBeanDefinition(TaskManagementConfigUtils.SCHEDULED_ANNOTATION_PROCESSOR_BEAN_NAME);
            }
        }
        @Override public void postProcessBeanFactory(ConfigurableListableBeanFactory factory) { }
    }
}
