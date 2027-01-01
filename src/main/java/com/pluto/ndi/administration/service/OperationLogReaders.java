package com.pluto.ndi.administration.service;

import com.pluto.ndi.capabilities.IntelligenceKind;
import com.pluto.ndi.capabilities.IntelligenceService;
import com.pluto.ndi.capabilities.review.service.AgentReviewService;
import com.pluto.ndi.formal.service.FormalService;
import com.pluto.ndi.revenue.service.RevenueService;
import com.pluto.ndi.shared.audit.AuditReader;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class OperationLogReaders {
    @Bean AuditReader formalReader(FormalService service) {
        return new AuditReader("FORMAL_PROJECT", service::detail);
    }

    @Bean AuditReader revenueReader(RevenueService service) {
        return new AuditReader("REVENUE_ENTRY", service::detail);
    }

    @Bean AuditReader reviewReader(AgentReviewService service) {
        return new AuditReader("AGENT_REVIEW", service::detail);
    }

    @Bean AuditReader wangwuReader(IntelligenceService service) {
        return intelligence(service, IntelligenceKind.WANGWU);
    }

    @Bean AuditReader liveReader(IntelligenceService service) {
        return intelligence(service, IntelligenceKind.AGENTS_LIVE);
    }

    @Bean AuditReader developmentReader(IntelligenceService service) {
        return intelligence(service, IntelligenceKind.AGENTS_DEVELOPMENT);
    }

    private AuditReader intelligence(IntelligenceService service, IntelligenceKind kind) {
        return new AuditReader(kind.name(), (actor, id) -> service.detail(actor, kind, id, false));
    }
}
