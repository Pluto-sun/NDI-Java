package com.pluto.ndi.revenue.service;

import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.util.LinkedMultiValueMap;
import static org.assertj.core.api.Assertions.*;

class RevenueDeletionTest {
    @ParameterizedTest
    @CsvSource({
        "category, '数字化,智能化,网络化'",
        "state, 'PENDING,UNRECOGNIZED,RECOGNIZED,CHANGE_PENDING'"
    })
    void allOptionsCannotAuthorizeAnUnfilteredDeletion(String key, String options) {
        var query = new LinkedMultiValueMap<String, String>();
        query.add("page", "1");
        query.add("size", "10");
        query.add("search", "  ");
        for (var option : options.split(",")) query.add(key, option);
        assertThatThrownBy(() -> RevenueDeletionService.filter(query))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("请至少应用一个有效筛选条件");
    }

    @Test
    void requireRealFiltersAndPreserveBothMonthDimensions() {
        var query = new LinkedMultiValueMap<String, String>();
        query.add("organization", "　 ");
        query.add("search", " ");
        query.add("page", "3");
        query.add("category", "数字化,智能化,网络化");
        assertThatThrownBy(() -> RevenueDeletionService.filter(query)).isInstanceOf(BusinessException.class);
        query.add("month", "202610");
        query.add("feeMonth", "202609");
        var f = RevenueDeletionService.filter(query);
        assertThat(f.months()).containsExactly("2026-10");
        assertThat(f.feeMonths()).containsExactly("2026-09");
        assertThat(f.page()).isZero();
    }
}
