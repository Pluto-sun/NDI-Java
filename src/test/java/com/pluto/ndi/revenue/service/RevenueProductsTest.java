package com.pluto.ndi.revenue.service;

import com.pluto.ndi.formal.service.FormalProductRules;
import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class RevenueProductsTest {
    @Test void activeMappingsOverrideNamesAndOnlyThreeCategoriesContribute() {
        var totals = new RevenueProducts(new FormalProductRules(Map.of(
                "格物反向", "工业大数据平台", "指定", "格物工业互联网平台")));
        totals.add("数字化", "格物反向", BigDecimal.TEN);
        totals.add("数字化", "指定", BigDecimal.ONE);
        totals.add("数字化", "格物未映射", new BigDecimal("-0.999999999999999"));
        totals.add("数字化", null, BigDecimal.ONE);
        totals.add(null, "格物", BigDecimal.TEN);
        totals.add("其他", "指定", BigDecimal.TEN);
        totals.add("网络化", null, BigDecimal.TEN);
        totals.add("智能化", null, BigDecimal.ONE.negate());
        var values = totals.view();
        assertThat(values.gewu()).isEqualByComparingTo("0.0000000000000000001");
        assertThat(values.bigData()).isEqualByComparingTo("0.0011");
        assertThat(values.net5g()).isEqualByComparingTo("0.001");
        assertThat(values.wangwu()).isEqualByComparingTo("-0.0001");
    }
}
