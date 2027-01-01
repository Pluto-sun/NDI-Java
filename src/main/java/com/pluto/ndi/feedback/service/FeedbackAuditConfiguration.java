package com.pluto.ndi.feedback.service;

import com.pluto.ndi.shared.audit.AuditReader;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class FeedbackAuditConfiguration {
    @Bean AuditReader feedbackAuditReader(FeedbackService service) {
        return new AuditReader("SYSTEM_FEEDBACK", service::getAdmin);
    }
}
