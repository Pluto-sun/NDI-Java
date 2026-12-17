package com.pluto.ndi.capabilities;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectDataScope;
import com.pluto.ndi.organization.service.OrganizationDirectory;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class CapabilityImportDayTest {
    private final UUID actor = UUID.randomUUID();
    private final IdentityDirectory identities = mock(IdentityDirectory.class);
    private final OrganizationDirectory organizations = mock(OrganizationDirectory.class);
    private final GewuDeploymentService deployments =
            new GewuDeploymentService(identities, organizations, null, null, null, null);

    @ParameterizedTest
    @ValueSource(strings = {"2026/05", "202605", "2026-02-29", "2026/04/31", "2026-05/20", "2026.05.20", "--"})
    void invalidDayIsReportedAlongsideMissingRequiredFields(String raw) {
        var scope = Optional.of(new ProjectDataScope(ProjectDataScope.Level.NATIONAL, null));
        when(identities.findPermissionScope(actor, "capability.gewu:import")).thenReturn(scope);
        when(identities.findPermissionScope(actor, "capability.wangwu:import")).thenReturn(scope);
        var input = new GewuDeploymentService.Input(null, null, Map.of("设备接入日期", raw));
        assertThatThrownBy(() -> deployments.validate(actor, input))
                .isInstanceOf(BusinessException.class).hasMessageContaining("设备接入日期");

        var service = new IntelligenceService(deployments, organizations, null, null, null, null, null);
        var version = new IntelligenceService.Input(null, Map.of("版本更新日期", raw));
        assertThatThrownBy(() -> service.validate(actor, IntelligenceKind.WANGWU, version))
                .isInstanceOf(BusinessException.class).hasMessageContaining("版本更新日期");
    }
}
