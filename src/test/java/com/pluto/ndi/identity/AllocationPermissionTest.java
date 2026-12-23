package com.pluto.ndi.identity;

import com.pluto.ndi.identity.domain.RolePermissionKey;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AllocationPermissionTest {
    @Test void configurableWithIndependentViewDependencies() {
        var keys = List.of("benchmarks:edit","benchmarks:view","digital_mappings:create",
                "digital_mappings:delete","digital_mappings:edit","digital_mappings:view");
        assertEquals(keys, RolePermissionKey.validate(keys));
        for (String key : keys) if (!key.endsWith(":view"))
            assertThrows(BusinessException.class, () -> RolePermissionKey.validate(List.of(key)));
    }
}
