package com.pluto.ndi.production.service;

import com.pluto.ndi.shared.audit.AuditReader;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class PlanAuditConfiguration {
    @Bean AuditReader planAuditReader(ProductionPlanService service) {
        return new AuditReader("PRODUCTION_PLAN", service::detail);
    }
}
