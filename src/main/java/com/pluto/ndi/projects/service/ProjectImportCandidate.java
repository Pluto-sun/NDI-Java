package com.pluto.ndi.projects.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.pluto.ndi.projects.domain.ProjectNarrative;

/** Excel 预检后的标准化数据；源文件原貌另存于导入审计行。 */
@com.fasterxml.jackson.annotation.JsonIgnoreProperties({"coCreationBenchmark"})
public record ProjectImportCandidate(
        UUID provinceId, UUID cityId, String projectName, String customerName,
        String industryCode, String customerNeed, BigDecimal totalAmount,
        UUID provinceLeaderUserId, String cityAccountManagerName,
        String signingSubjectCode, String stageCode, List<CategoryAmount> categories, List<Progress> progress,
        Instant occurredAt, List<String> productSupportExpertNames,
        String plannedBidMonth, List<String> applicationScenarioCodes,
        ProjectNarrative narrative, String contractNo, BigDecimal signedAmount,
        com.pluto.ndi.projects.domain.ProjectImportAttributes importAttributes,
        List<String> responsiblePersonNames, String legacyProvinceLeaderName, UUID collaborationProvinceId,
        String industryProduct) {
    public ProjectImportCandidate(UUID provinceId, UUID cityId, String projectName, String customerName,
        String industryCode, String customerNeed, BigDecimal totalAmount,
        UUID provinceLeaderUserId, String cityAccountManagerName,
        String signingSubjectCode, String stageCode, List<CategoryAmount> categories, List<Progress> progress,
        Instant occurredAt, List<String> productSupportExpertNames,
        String plannedBidMonth, List<String> applicationScenarioCodes,
        ProjectNarrative narrative, String contractNo, BigDecimal signedAmount,
        com.pluto.ndi.projects.domain.ProjectImportAttributes importAttributes,
        List<String> responsiblePersonNames, String legacyProvinceLeaderName, UUID collaborationProvinceId) {
        this(provinceId, cityId, projectName, customerName, industryCode, customerNeed, totalAmount, provinceLeaderUserId, cityAccountManagerName, signingSubjectCode, stageCode, categories, progress, occurredAt, productSupportExpertNames, plannedBidMonth, applicationScenarioCodes, narrative, contractNo, signedAmount, importAttributes, responsiblePersonNames, legacyProvinceLeaderName, collaborationProvinceId, null);
    }

    public record CategoryAmount(String code, BigDecimal amount) { }
    public record Progress(Instant occurredAt, String content, String nextAction) { }
}
