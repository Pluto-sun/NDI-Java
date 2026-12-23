package com.pluto.ndi.formal;

import static org.junit.jupiter.api.Assertions.*;
import com.pluto.ndi.formal.dto.Products;
import com.pluto.ndi.shared.web.BusinessException;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class FormalRulesTest {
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
