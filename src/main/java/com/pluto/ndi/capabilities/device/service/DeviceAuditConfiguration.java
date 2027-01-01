package com.pluto.ndi.capabilities.device.service;

import com.pluto.ndi.shared.audit.AuditReader;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class DeviceAuditConfiguration {
    @Bean AuditReader deviceAuditReader(GewuDeviceLedgerService service) {
        return new AuditReader("GEWU_DEVICE", service::view);
    }
}
