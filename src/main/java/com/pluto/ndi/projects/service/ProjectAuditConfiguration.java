package com.pluto.ndi.projects.service;

import com.pluto.ndi.projects.repository.ProjectRepository;
import com.pluto.ndi.shared.audit.AuditReader;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class ProjectAuditConfiguration {
    @Bean AuditReader opportunityReader(ProjectService service, ProjectRepository projects) {
        // uk_project_project_code 覆盖软删行。再次精确比较，拒绝宽松排序规则命中和晚于日志创建的对象。
        return new AuditReader("PROJECT", service::findDetail, (code, occurredAt) -> {
            var matches = projects.findTop2ByProjectCode(code);
            if (matches.size() != 1) return null;
            var project = matches.getFirst();
            return code.equals(project.projectCode()) && !project.createdAt().isAfter(occurredAt) ? project.id() : null;
        });
    }
}
