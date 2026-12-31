package com.pluto.ndi.shared.export;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pluto.ndi.administration.domain.ListColumnCatalog;
import com.pluto.ndi.capabilities.IntelligenceController;
import com.pluto.ndi.capabilities.IntelligenceKind;
import com.pluto.ndi.capabilities.device.controller.GewuDeviceLedgerController;
import com.pluto.ndi.capabilities.review.controller.AgentReviewController;
import com.pluto.ndi.formal.service.FormalExport;
import com.pluto.ndi.production.controller.ProductionPlanController;
import com.pluto.ndi.projects.domain.ProjectExportField;
import com.pluto.ndi.revenue.controller.RevenueController;
import com.pluto.ndi.shared.excel.ExportColumnSelector;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.util.LinkedMultiValueMap;

class ExportColumnSelectorTest {

    private static final ExportColumnSelector.Spec SPEC = ExportColumnSelector.Spec.builder(
                    List.of("项目名称", "省分", "地市", "客户名称", "备注"))
            .allowExtra("完成率")
            .alias("project", "项目名称")
            .alias("location", "省分", "地市")
            .alias("customer", "客户名称")
            .alias("remark", "备注")
            .alias("completionRate", "完成率")
            .build();

    @Test
    void returnsDefaultColumnsWhenFieldsOmittedAndFiltersHiddenColumns() {
        assertThat(ExportColumnSelector.select(SPEC, null, Set.of()))
                .containsExactly("项目名称", "省分", "地市", "客户名称", "备注");

        assertThat(ExportColumnSelector.select(SPEC, null, Set.of("location", "remark")))
                .containsExactly("项目名称", "客户名称");
    }

    @Test
    void selectsByAliasOrHeaderNameInExactRequestedOrder() {
        assertThat(ExportColumnSelector.select(SPEC, List.of("customer", "location", "完成率", "项目名称"), Set.of()))
                .containsExactly("客户名称", "省分", "地市", "完成率", "项目名称");
    }

    @Test
    void rejectsUnknownDuplicateEmptyOrHiddenFieldsWithBadRequest() {
        for (var invalid : List.of(
                List.<String>of(),
                List.of("unknown"),
                List.of("project", "project"),
                List.of("project", " "),
                List.of("project", "remark"),
                List.of("项目名称", "备注"),
                List.of("project", "省分"))) {
            assertThatThrownBy(() -> ExportColumnSelector.select(SPEC, invalid, Set.of("remark", "location")))
                    .isInstanceOf(BusinessException.class)
                    .satisfies(ex -> assertThat(((BusinessException) ex).errorCode().status())
                            .isEqualTo(HttpStatus.BAD_REQUEST));
        }
    }

    @Test
    void parsesQueryFieldsAndSelectedFieldsAliases() {
        assertThat(ExportColumnSelector.parseQueryFields(new LinkedMultiValueMap<>())).isNull();

        var withFields = new LinkedMultiValueMap<String, String>();
        withFields.add("fields", "customer,location");
        assertThat(ExportColumnSelector.parseQueryFields(withFields)).containsExactly("customer", "location");

        var withSelectedFields = new LinkedMultiValueMap<String, String>();
        withSelectedFields.add("selectedFields", "project");
        withSelectedFields.add("selectedFields", "customer,remark");
        assertThat(ExportColumnSelector.parseQueryFields(withSelectedFields))
                .containsExactly("project", "customer", "remark");

        var blank = new LinkedMultiValueMap<String, String>();
        blank.add("fields", " ");
        assertThatThrownBy(() -> ExportColumnSelector.parseQueryFields(blank))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void allExportableCatalogFieldsAlignWithExportWhitelistAndKeepDefaultHiddenSelectable() {
        var specs = Map.of(
                ListColumnCatalog.FORMAL_PROJECTS, FormalExport.SPEC,
                ListColumnCatalog.PROJECTS, ProjectExportField.SPEC,
                ListColumnCatalog.REVENUE, RevenueController.EXPORT_SPEC,
                ListColumnCatalog.PRODUCTION, ProductionPlanController.EXPORT_SPEC,
                ListColumnCatalog.GEWU_DEVICE, GewuDeviceLedgerController.EXPORT_SPEC,
                ListColumnCatalog.WANGWU, IntelligenceController.exportSpec(IntelligenceKind.WANGWU),
                ListColumnCatalog.AGENTS_LIVE, IntelligenceController.exportSpec(IntelligenceKind.AGENTS_LIVE),
                ListColumnCatalog.AGENTS_DEVELOPMENT, IntelligenceController.exportSpec(IntelligenceKind.AGENTS_DEVELOPMENT),
                ListColumnCatalog.AGENT_REVIEWS, AgentReviewController.EXPORT_SPEC);

        assertThat(specs).hasSize(9);
        specs.forEach((catalog, spec) -> {
            // 目录中每个字段都能被对应台账导出白名单识别
            for (var field : catalog.fields()) {
                var selected = ExportColumnSelector.select(spec, List.of(field.id()), Set.of());
                assertThat(selected).as("%s.%s", catalog.name(), field.id()).isNotEmpty();
            }
            // 默认折叠字段未进管理员 hiddenFields 时，默认仍保留导出可选
            if (!catalog.defaultHiddenFields().isEmpty()) {
                var selectable = ExportColumnSelector.select(spec, catalog.defaultHiddenFields(), Set.of());
                assertThat(selectable).as("%s defaultHiddenFields", catalog.name()).isNotEmpty();
                var hiddenTarget = catalog.defaultHiddenFields().getFirst();
                assertThatThrownBy(() -> ExportColumnSelector.select(spec, List.of(hiddenTarget), Set.of(hiddenTarget)))
                        .as("%s admin hidden %s", catalog.name(), hiddenTarget)
                        .isInstanceOf(BusinessException.class);
            }
        });
    }

    @Test
    void overlappingAliasesKeepFirstPositionAndNeverRestoreHiddenDefaults() {
        assertThat(ExportColumnSelector.select(SPEC, List.of("地市", "location", "project"), Set.of()))
                .containsExactly("地市", "省分", "项目名称");
        assertThatThrownBy(() -> ExportColumnSelector.select(SPEC, null,
                Set.of("project", "location", "customer", "remark"))).isInstanceOf(BusinessException.class);
    }
}
