package com.pluto.ndi.identity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.pluto.ndi.identity.domain.RolePermissionError;
import com.pluto.ndi.identity.domain.RolePermissionKey;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.List;
import org.junit.jupiter.api.Test;

class RolePermissionKeyTest {
    @Test
    void existingSessionRetainsDeviceAndCockpitPermissionsWithoutRetiredKeys() {
        var snapshot = List.of("capability.gewu:view", "capability.gewu_devices:view", "cockpit.gewu:view");
        var identity = new com.pluto.ndi.identity.dto.CurrentIdentity(null, snapshot);
        assertEquals(List.of("capability.gewu_devices:view", "cockpit.gewu:view"), identity.permissions());
        assertEquals(3, snapshot.size());
    }


    @Test
    void supportsFormalMergeAndGovernancePermissionKeysWithIndependentViewDependency() {
        var valid = List.of(
                "projects.governance:edit",
                "projects.governance:view",
                "projects.merges:edit",
                "projects.merges:view");
        assertEquals(valid, RolePermissionKey.validate(valid));

        // Same-domain :view is mandatory; projects:view alone must not satisfy sub-domain :edit.
        assertEquals(
                RolePermissionError.VIEW_REQUIRED,
                assertThrows(
                                BusinessException.class,
                                () -> RolePermissionKey.validate(List.of("projects:view", "projects.merges:edit")))
                        .errorCode());
        assertEquals(
                RolePermissionError.VIEW_REQUIRED,
                assertThrows(
                                BusinessException.class,
                                () -> RolePermissionKey.validate(List.of("projects:view", "projects.governance:edit")))
                        .errorCode());
    }

    @Test
    void everyConfigurableActionKeyHasMatchingViewKeyAndFullSetValidates() {
        var all = RolePermissionKey.configurableKeys();
        assertTrue(all.stream().noneMatch(key -> key.startsWith("capability.gewu:")));
        assertTrue(all.containsAll(List.of("capability.gewu_devices:import", "capability.gewu_devices:delete",
                "capability.gewu_devices:edit", "capability.gewu_devices:export", "cockpit.gewu:view")));
        assertTrue(all.contains("projects.merges:view"));
        assertTrue(all.contains("projects.merges:edit"));
        assertTrue(all.contains("projects.governance:view"));
        assertTrue(all.contains("projects.governance:edit"));

        for (String key : all) {
            int sep = key.indexOf(':');
            assertTrue(sep > 0 && sep < key.length() - 1, () -> "Malformed permission key: " + key);
            if (!key.endsWith(":view")) {
                String expectedView = key.substring(0, sep) + ":view";
                assertTrue(all.contains(expectedView), () -> "Missing view key for " + key);
            }
        }
        assertEquals(all.size(), RolePermissionKey.validate(all).size());
    }

    @Test
    void rejectsUnknownOrDuplicateKeys() {
        assertEquals(
                RolePermissionError.INVALID_KEY,
                assertThrows(BusinessException.class, () -> RolePermissionKey.validate(List.of("projects.merges:delete")))
                        .errorCode());
        assertEquals(
                RolePermissionError.INVALID_KEY,
                assertThrows(
                                BusinessException.class,
                                () -> RolePermissionKey.validate(List.of("projects.merges:view", "projects.merges:view")))
                        .errorCode());
    }
}
