package com.pluto.ndi.projects.controller;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import com.pluto.ndi.projects.service.CreateProjectCommand;
import com.pluto.ndi.projects.domain.ProjectNarrative;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 创建项目接口的输入。 */
@com.fasterxml.jackson.annotation.JsonIgnoreProperties({"coCreationBenchmark"})
public record CreateProjectRequest(
        @NotNull(message = "归属省分不得为空") UUID provinceId,
        UUID cityId,
        @NotBlank(message = "项目名称不得为空") @Size(max = 200, message = "项目名称不得超过200个字符") String projectName,
        @Size(max = 200, message = "客户名称不得超过200个字符") String customerName,
        @Size(max = 3, message = "客户所属行业代码不正确") String industryCode,
        @NotBlank(message = "客户需求不得为空") String customerNeed,
        @NotNull(message = "项目总金额不得为空") @DecimalMin(value = "0", message = "项目总金额不得小于0") BigDecimal totalAmount,
        UUID provinceLeaderUserId,
        @Size(max = 100, message = "地市客户经理不得超过100个字符") String cityAccountManagerName,
        @NotEmpty(message = "至少选择一个三化类别") List<@Valid CategoryAmountRequest> categoryAmounts,
        @NotBlank(message = "首条项目进展不得为空") String initialProgress,
        @NotBlank(message = "下一步动作不得为空") String nextAction,
        UUID draftId,
        Boolean confirmNew,
        @Size(max = 2000, message = "重复项目新建原因不得超过2000字") String duplicateReason,
        String signingSubjectCode,
        List<String> productSupportExpertNames,
        String plannedBidMonth,
        List<String> applicationScenarioCodes,
        String constructionContentRaw,
        String productPromotionContent,
        String remark,
        @Size(max = 30, message = "重要性代码不得超过30个字符") String importanceCode,
        @com.fasterxml.jackson.annotation.JsonAlias("progressOwnerName")
        @Size(max = 100, message = "首条进展负责人不得超过100个字符") String initialProgressOwnerName,
        @Size(min=1,max=100) List<@NotBlank @Size(max=100) String> responsiblePersonNames,
        UUID collaborationProvinceId,
        String industryProduct
) {

    CreateProjectCommand toCommand() {
        return new CreateProjectCommand(
                provinceId,
                cityId,
                projectName,
                customerName,
                industryCode,
                customerNeed,
                totalAmount,
                provinceLeaderUserId,
                cityAccountManagerName,
                categoryAmounts.stream()
                        .map(item -> new CreateProjectCommand.CategoryAmount(item.categoryCode(), item.expectedAmount()))
                        .toList(),
                initialProgress,
                nextAction,
                draftId,
                Boolean.TRUE.equals(confirmNew),
                duplicateReason,
                signingSubjectCode,
                productSupportExpertNames,
                plannedBidMonth,
                applicationScenarioCodes,
                new ProjectNarrative(constructionContentRaw, productPromotionContent, remark),
                importanceCode,
                initialProgressOwnerName,
                responsiblePersonNames, collaborationProvinceId, com.pluto.ndi.projects.domain.IndustryProduct.optional(industryProduct)
        );
    }

    /** 已选三化类别及其预计金额。 */
    public record CategoryAmountRequest(
            @NotBlank(message = "三化类别不得为空") String categoryCode,
            @NotNull(message = "三化类别金额不得为空")
            @DecimalMin(value = "0", message = "三化类别金额不得小于0") BigDecimal expectedAmount
    ) {
    }
}
