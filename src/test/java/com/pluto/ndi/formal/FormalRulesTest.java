package com.pluto.ndi.formal;

import static org.junit.jupiter.api.Assertions.*;
import com.pluto.ndi.formal.dto.Products;
import com.pluto.ndi.shared.web.BusinessException;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class FormalRulesTest {
    @Test void legacyBusinessReferenceUsesTheSameCleanLockKey() {
        assertEquals(new com.pluto.ndi.formal.dto.FormalMerge.Ref("CONTRACT","号"),
                new com.pluto.ndi.formal.dto.FormalMerge.Ref("BIZ","　号\t"));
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
}
