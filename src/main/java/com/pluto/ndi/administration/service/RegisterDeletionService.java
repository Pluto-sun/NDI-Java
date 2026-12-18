package com.pluto.ndi.administration.service;

import com.pluto.ndi.administration.dto.RegisterDeletion.Register;
import com.pluto.ndi.administration.dto.RegisterDeletion.Selected;
import com.pluto.ndi.capabilities.CapabilityRecordDeletion;
import com.pluto.ndi.capabilities.GewuDeploymentService;
import com.pluto.ndi.capabilities.IntelligenceKind;
import com.pluto.ndi.capabilities.IntelligenceService;
import com.pluto.ndi.production.ProductionRecordDeletion;
import com.pluto.ndi.projects.ProjectRecordDeletion;
import com.pluto.ndi.revenue.RevenueRecordDeletion;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.ErrorCode;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RegisterDeletionService {
    private final RevenueRecordDeletion revenue;
    private final ProductionRecordDeletion production;
    private final ProjectRecordDeletion projects;
    private final GewuDeploymentService gewu;
    private final IntelligenceService intelligence;
    private final CapabilityRecordDeletion capability;

    public RegisterDeletionService(RevenueRecordDeletion revenue, ProductionRecordDeletion production,
                                   ProjectRecordDeletion projects, GewuDeploymentService gewu,
                                   IntelligenceService intelligence, CapabilityRecordDeletion capability) {
        this.revenue = revenue;
        this.production = production;
        this.projects = projects;
        this.gewu = gewu;
        this.intelligence = intelligence;
        this.capability = capability;
    }

    @Transactional
    public int delete(UUID actor, Register register, List<Selected> records) {
        if (records.stream().map(Selected::id).distinct().count() != records.size())
            throw new BusinessException(new DeletionError(HttpStatus.BAD_REQUEST,
                    "BATCH_DELETE_INVALID", "选中的记录不能重复"));
        for (var record : records.stream().sorted(Comparator.comparing(Selected::id)).toList()) {
            if (!deleteOne(actor, register, record)) {
                throw new BusinessException(new DeletionError(HttpStatus.CONFLICT,
                        "BATCH_DELETE_PENDING", "存在待审批的记录，请先处理审批"));
            }
        }
        return records.size();
    }

    private boolean deleteOne(UUID actor, Register register, Selected record) {
        switch (register) {
            case PROJECTS -> { return projects.deleteUnlessPending(actor, record.id(), record.version()); }
            case REVENUE -> { return revenue.deleteUnlessPending(actor, record.id(), record.version()); }
            case PRODUCTION -> production.delete(actor, record.id(), record.version());
            case GEWU -> gewu.delete(actor, record.id(), record.version());
            case GEWU_DEVICE -> capability.deleteDevice(actor, record.id(), record.version());
            case WANGWU, AGENTS_LIVE, AGENTS_DEVELOPMENT ->
                    intelligence.delete(actor, IntelligenceKind.valueOf(register.name()), record.id(), record.version());
            case AGENT_REVIEWS -> { return capability.deleteReviewUnlessPending(actor, record.id(), record.version()); }
        }
        return true;
    }

    public record DeletionError(HttpStatus status, String code, String message) implements ErrorCode {
        @Override
        public String title() { return message; }
    }
}
