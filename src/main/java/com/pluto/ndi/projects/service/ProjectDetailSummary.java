package com.pluto.ndi.projects.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** 项目主档详情，进展与里程碑通过各自分页接口读取。 */
public record ProjectDetailSummary(
        UUID id,
        String projectCode,
        UUID provinceId,
        UUID cityId,
        String projectName,
        String customerName,
        String industryCode,
        String customerNeed,
        String constructionContentRaw,
        String productPromotionContent,
        String remark,
        BigDecimal totalAmount,
        String contractNo,
        BigDecimal signedAmount,
        String currentStageCode,
        UUID provinceLeaderUserId,
        String cityAccountManagerName,
        String signingSubjectCode,
        List<String> productSupportExpertNames,
        LocalDate plannedBidMonth,
        List<String> applicationScenarioCodes,
        long versionNo,
        List<ProjectSummary.CategoryAmount> categoryAmounts,
        Instant createdAt,
        Instant updatedAt,
        Instant opportunityDate,
        String importanceCode,
        LocalDate attributionMonth,
        String provinceLeaderName,
        String supportIndustryExpert,
        List<com.pluto.ndi.projects.domain.ProjectResponsiblePerson> responsiblePersons,
        UUID collaborationProvinceId,
        String collaborationProvinceName,
        boolean canCollaborate,
        boolean canEditProfile,
        boolean coCreationBenchmark, String industryProduct, List<java.util.Map<String,Object>> linkedProjects) {
    @com.fasterxml.jackson.annotation.JsonProperty("currentStage")
    public String currentStage() { return currentStageCode; }
    @com.fasterxml.jackson.annotation.JsonProperty("version")
    public long version() { return versionNo; }

    public ProjectDetailSummary(UUID id,
        String projectCode,
        UUID provinceId,
        UUID cityId,
        String projectName,
        String customerName,
        String industryCode,
        String customerNeed,
        String constructionContentRaw,
        String productPromotionContent,
        String remark,
        BigDecimal totalAmount,
        String contractNo,
        BigDecimal signedAmount,
        String currentStageCode,
        UUID provinceLeaderUserId,
        String cityAccountManagerName,
        String signingSubjectCode,
        List<String> productSupportExpertNames,
        LocalDate plannedBidMonth,
        List<String> applicationScenarioCodes,
        long versionNo,
        List<ProjectSummary.CategoryAmount> categoryAmounts,
        Instant createdAt,
        Instant updatedAt,
        Instant opportunityDate,
        String importanceCode,
        LocalDate attributionMonth,
        String provinceLeaderName,
        String supportIndustryExpert,
        List<com.pluto.ndi.projects.domain.ProjectResponsiblePerson> responsiblePersons,
        UUID collaborationProvinceId,
        String collaborationProvinceName,
        boolean canCollaborate,
        boolean canEditProfile) {
        this(id, projectCode, provinceId, cityId, projectName, customerName, industryCode, customerNeed, constructionContentRaw, productPromotionContent, remark, totalAmount, contractNo, signedAmount, currentStageCode, provinceLeaderUserId, cityAccountManagerName, signingSubjectCode, productSupportExpertNames, plannedBidMonth, applicationScenarioCodes, versionNo, categoryAmounts, createdAt, updatedAt, opportunityDate, importanceCode, attributionMonth, provinceLeaderName, supportIndustryExpert, responsiblePersons, collaborationProvinceId, collaborationProvinceName, canCollaborate, canEditProfile, false, null, List.of());
    }

    public ProjectDetailSummary {
        categoryAmounts = List.copyOf(categoryAmounts);
        productSupportExpertNames = List.copyOf(productSupportExpertNames);
        applicationScenarioCodes = List.copyOf(applicationScenarioCodes);
    }
}
