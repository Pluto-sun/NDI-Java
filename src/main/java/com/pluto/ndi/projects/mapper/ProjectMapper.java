package com.pluto.ndi.projects.mapper;

import java.util.List;

import com.pluto.ndi.projects.domain.entity.ProjectEntity;
import com.pluto.ndi.projects.service.ProjectDetailSummary;
import com.pluto.ndi.projects.service.ProjectSummary;
import org.springframework.stereotype.Component;

/** 负责项目领域对象与接口摘要之间的转换。 */
@Component
public class ProjectMapper {
    private final com.pluto.ndi.organization.service.OrganizationDirectory organizations;

    public ProjectMapper(com.pluto.ndi.organization.service.OrganizationDirectory organizations) {
        this.organizations = organizations;
    }


    public ProjectSummary toSummary(ProjectEntity project, List<ProjectSummary.CategoryAmount> categories,
            String provinceLeaderName) {
        return toSummary(project,categories,provinceLeaderName,List.of());
    }
    public ProjectSummary toSummary(ProjectEntity project, List<ProjectSummary.CategoryAmount> categories,
            String provinceLeaderName, List<com.pluto.ndi.projects.domain.ProjectResponsiblePerson> people) {
        return new ProjectSummary(
                project.id(),
                project.projectCode(),
                project.projectName(),
                project.customerName(),
                project.industryCode(),
                project.totalAmount(),
                project.currentStageCode(),
                categories,
                project.createdAt(), project.opportunityDate(), project.importanceCode(),
                project.provinceId(), project.cityId(), project.provinceLeaderUserId(), provinceLeaderName,
                project.signingSubjectCode(), project.attributionMonth(), people, project.versionNo(),
                project.coCreationBenchmark(), project.industryProduct(),
                project.cityAccountManagerName(), project.productSupportExpertNames(), project.updatedAt()
        );
    }

    public ProjectDetailSummary toDetail(ProjectEntity project, List<ProjectSummary.CategoryAmount> categories,
            String provinceLeaderName) {
        return toDetail(project,categories,provinceLeaderName,List.of());
    }
    public ProjectDetailSummary toDetail(ProjectEntity project, List<ProjectSummary.CategoryAmount> categories,
            String provinceLeaderName,List<com.pluto.ndi.projects.domain.ProjectResponsiblePerson> people) {
        return toDetail(project, categories, provinceLeaderName, people, false, false, List.of());
    }

    public ProjectDetailSummary toDetail(ProjectEntity project, List<ProjectSummary.CategoryAmount> categories,
            String provinceLeaderName, List<com.pluto.ndi.projects.domain.ProjectResponsiblePerson> people,
            boolean canCollaborate, boolean canEditProfile, List<java.util.Map<String,Object>> linkedProjects) {
        var collaboration = project.collaborationProvinceId();
        return new ProjectDetailSummary(
                project.id(), project.projectCode(), project.provinceId(), project.cityId(),
                project.projectName(), project.customerName(), project.industryCode(), project.customerNeed(),
                project.constructionContentRaw(), project.productPromotionContent(), project.remark(),
                project.totalAmount(), project.contractNo(), project.signedAmount(), project.currentStageCode(),
                project.provinceLeaderUserId(), project.cityAccountManagerName(), project.signingSubjectCode(),
                project.productSupportExpertNames(),
                project.plannedBidMonth(), project.applicationScenarioCodes(),
                project.versionNo(), categories,
                project.createdAt(), project.updatedAt(), project.opportunityDate(), project.importanceCode(),
                project.attributionMonth(), provinceLeaderName, project.supportIndustryExpert(), people, collaboration,
                collaboration == null ? null : organizations.findProvinceNames(List.of(collaboration)).get(collaboration),
                canCollaborate, canEditProfile, project.coCreationBenchmark(), project.industryProduct(), linkedProjects
        );
    }
}
