package com.pluto.ndi.formal;

import static org.junit.jupiter.api.Assertions.*;
import com.pluto.ndi.formal.dto.FormalData;
import com.pluto.ndi.formal.dto.FormalData.ProductFilter;
import com.pluto.ndi.formal.dto.Products;
import com.pluto.ndi.shared.web.BusinessException;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class FormalRulesTest {
    @Test void legacyBusinessReferenceUsesTheSameCleanLockKey() {
        assertEquals(new com.pluto.ndi.formal.dto.FormalMerge.Ref("CONTRACT","号"),
                new com.pluto.ndi.formal.dto.FormalMerge.Ref("BIZ","　号\t"));
    }

    @Test void conversionCleansBeforeCodePointLimitAndRejectsContradictoryLegacyFlags() {
        var number="𠀀".repeat(100);
        var valid=new com.pluto.ndi.formal.dto.Conversion(0L,null,null,null,null," "+number+"　","组织","来源",
                BigDecimal.TEN,new Products(BigDecimal.TEN,null,null,null),true);
        valid.validateSigning();
        assertEquals("CONTRACT",valid.refType());
        assertEquals(number,valid.refNo());
        assertTrue(valid.bizNoFallback());
        for (String raw:new String[]{null,"　",number+"x"})
            assertThrows(BusinessException.class,()->new com.pluto.ndi.formal.dto.Conversion(0L,null,null,null,
                    null,raw,"组织","来源",BigDecimal.TEN,valid.products(),false).validateSigning());
        assertThrows(BusinessException.class,()->new com.pluto.ndi.formal.dto.Conversion(0L,null,null,null,
                "BIZ","123","组织","来源",BigDecimal.TEN,valid.products(),false).validateSigning());
    }

    @Test void absentProductsRemainDistinctFromExplicitZero() {
        var absent = new Products(null, null, null, null);
        assertNull(absent.total());
        assertNull(com.pluto.ndi.formal.dto.FormalData.ProductAmounts.from(absent));
        assertEquals(BigDecimal.ZERO, new Products(BigDecimal.ZERO, null, null, null).total());
    }

    @Test void normalizesEmptyProductsAndValidatesContract() {
        var products = new Products(BigDecimal.TEN, null, null, null);
        assertEquals(BigDecimal.ZERO, products.gewu());
        assertEquals(BigDecimal.TEN, products.checkedTotal(BigDecimal.TEN));
        assertThrows(BusinessException.class, () -> products.checkedTotal(BigDecimal.ONE));
        assertThrows(BusinessException.class, () -> new Products(null,null,null,null).checkedTotal(BigDecimal.TEN));
        assertThrows(BusinessException.class, () -> new Products(BigDecimal.TEN, BigDecimal.ONE.negate(),null,null)
                .checkedTotal(BigDecimal.TEN));
    }

    @Test void parsesProductFilterWhitelistAndRejectsInvalidOrBlankEntries() {
        assertEquals(Set.of(), ProductFilter.parseAll(null));
        assertEquals(Set.of(), ProductFilter.parseAll(List.of()));
        assertEquals(Set.of(ProductFilter.NET5G), ProductFilter.parseAll(List.of("NET5G")));
        assertEquals(Set.of(ProductFilter.NET5G, ProductFilter.WANGWU),
                ProductFilter.parseAll(List.of("NET5G", "WANGWU", "NET5G")));
        assertEquals(Set.of(ProductFilter.GEWU, ProductFilter.BIG_DATA),
                ProductFilter.parseAll(List.of("GEWU,BIG_DATA")));

        var filter = new FormalData.Filter(null, null, null, null, null, null, null, null, null,
                List.of("NET5G", "BIG_DATA"));
        assertEquals(Set.of(ProductFilter.NET5G, ProductFilter.BIG_DATA), filter.resolvedProducts());
        assertEquals(Set.of(),
                new FormalData.Filter(null, null, null, null, null, null, null, null, null).resolvedProducts());

        for (List<String> invalid : List.of(
                List.of("INVALID"),
                List.of("net5g"),
                List.of(""),
                List.of("   "),
                List.of("NET5G,"),
                List.of("NET5G", ""),
                Arrays.asList("NET5G", null))) {
            assertThrows(BusinessException.class, () -> ProductFilter.parseAll(invalid),
                    "Expected 400 for products=" + invalid);
        }
    }
}
