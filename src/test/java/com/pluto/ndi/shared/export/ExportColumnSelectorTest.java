package com.pluto.ndi.shared.export;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pluto.ndi.shared.excel.ExportColumnSelector;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.List;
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
}
