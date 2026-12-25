package com.pluto.ndi.projects.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** 项目创建和列表查询共用的摘要输出。 */
public record ProjectSummary(
        UUID id,
        String projectCode,
        String projectName,
        String customerName,
        String industryCode,
        BigDecimal totalAmount,
        String currentStageCode,
        List<CategoryAmount> categoryAmounts,
        Instant createdAt,
        Instant opportunityDate,
        String importanceCode,
        UUID provinceId,
        UUID cityId,
        UUID provinceLeaderUserId,
        String provinceLeaderName,
        String signingSubjectCode,
        LocalDate attributionMonth,
        List<com.pluto.ndi.projects.domain.ProjectResponsiblePerson> responsiblePersons,
        long version,
        boolean coCreationBenchmark,
        String industryProduct,
        String cityAccountManagerName,
        List<String> productSupportExpertNames,
        Instant updatedAt) {
    @com.fasterxml.jackson.annotation.JsonProperty("currentStage")
    public String currentStage() { return currentStageCode; }

    public ProjectSummary(UUID id,
        String projectCode,
        String projectName,
        String customerName,
        String industryCode,
        BigDecimal totalAmount,
        String currentStageCode,
        List<CategoryAmount> categoryAmounts,
        Instant createdAt,
        Instant opportunityDate,
        String importanceCode,
        UUID provinceId,
        UUID cityId,
        UUID provinceLeaderUserId,
        String provinceLeaderName,
        String signingSubjectCode,
        LocalDate attributionMonth,
        List<com.pluto.ndi.projects.domain.ProjectResponsiblePerson> responsiblePersons,
        long version,
        boolean coCreationBenchmark,
        String industryProduct) {
        this(id, projectCode, projectName, customerName, industryCode, totalAmount, currentStageCode,
                categoryAmounts, createdAt, opportunityDate, importanceCode, provinceId, cityId,
                provinceLeaderUserId, provinceLeaderName, signingSubjectCode, attributionMonth,
                responsiblePersons, version, coCreationBenchmark, industryProduct, null, null, null);
    }

    public ProjectSummary(UUID id,
        String projectCode,
        String projectName,
        String customerName,
        String industryCode,
        BigDecimal totalAmount,
        String currentStageCode,
        List<CategoryAmount> categoryAmounts,
        Instant createdAt,
        Instant opportunityDate,
        String importanceCode,
        UUID provinceId,
        UUID cityId,
        UUID provinceLeaderUserId,
        String provinceLeaderName,
        String signingSubjectCode,
        LocalDate attributionMonth,
        List<com.pluto.ndi.projects.domain.ProjectResponsiblePerson> responsiblePersons,
        long version) {
        this(id, projectCode, projectName, customerName, industryCode, totalAmount, currentStageCode, categoryAmounts, createdAt, opportunityDate, importanceCode, provinceId, cityId, provinceLeaderUserId, provinceLeaderName, signingSubjectCode, attributionMonth, responsiblePersons, version, false, null, null, null, null);
    }


    public ProjectSummary {
        categoryAmounts = List.copyOf(categoryAmounts);
        responsiblePersons = responsiblePersons==null ? List.of() : List.copyOf(responsiblePersons);
        productSupportExpertNames = productSupportExpertNames==null ? List.of() : List.copyOf(productSupportExpertNames);
    }

    public ProjectSummary(UUID id,String projectCode,String projectName,String customerName,String industryCode,
            BigDecimal totalAmount,String currentStageCode,List<CategoryAmount> categoryAmounts,Instant createdAt,
            Instant opportunityDate,String importanceCode,UUID provinceId,UUID cityId,UUID provinceLeaderUserId,
            String provinceLeaderName,String signingSubjectCode,LocalDate attributionMonth) {
        this(id,projectCode,projectName,customerName,industryCode,totalAmount,currentStageCode,categoryAmounts,
            createdAt,opportunityDate,importanceCode,provinceId,cityId,provinceLeaderUserId,provinceLeaderName,
            signingSubjectCode,attributionMonth,List.of(),0);
    }

    public ProjectSummary(UUID id, String projectCode, String projectName, String customerName, String industryCode,
            BigDecimal totalAmount, String currentStageCode, List<CategoryAmount> categoryAmounts, Instant createdAt,
            Instant opportunityDate, String importanceCode) {
        this(id, projectCode, projectName, customerName, industryCode, totalAmount, currentStageCode,
                categoryAmounts, createdAt, opportunityDate, importanceCode, null, null, null, null, "PROVINCE_SIGN", null);
    }

    public ProjectSummary(UUID id, String projectCode, String projectName, String customerName, String industryCode,
            BigDecimal totalAmount, String currentStageCode, List<CategoryAmount> categoryAmounts, Instant createdAt,
            Instant opportunityDate) {
        this(id, projectCode, projectName, customerName, industryCode, totalAmount, currentStageCode,
                categoryAmounts, createdAt, opportunityDate, "NORMAL");
    }

    public ProjectSummary(UUID id, String projectCode, String projectName, String customerName, String industryCode,
            BigDecimal totalAmount, String currentStageCode, List<CategoryAmount> categoryAmounts, Instant createdAt) {
        this(id, projectCode, projectName, customerName, industryCode, totalAmount, currentStageCode, categoryAmounts, createdAt, null);
    }

    /** 用于展示的三化类别金额。 */
    public record CategoryAmount(String categoryCode, BigDecimal expectedAmount) {
    }
}
