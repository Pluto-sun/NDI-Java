package com.pluto.ndi.capabilities.archive.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

import com.pluto.ndi.capabilities.archive.mapper.GewuArchiveMapper;
import com.pluto.ndi.documents.service.DocumentDirectory;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectActor;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class GewuArchiveServiceTest {
  private final UUID actor = UUID.randomUUID();
  private final IdentityDirectory identities = mock(IdentityDirectory.class);
  private final GewuArchiveMapper mapper = mock(GewuArchiveMapper.class);
  private final DocumentDirectory documents = mock(DocumentDirectory.class);
  private final GewuArchiveService service =
      new GewuArchiveService(mapper, documents, identities, mock(AuditWriter.class));

  @Test
  void deviceViewerCanListOwnArchivesWithoutDeploymentPermission() {
    when(identities.hasPermission(actor, "capability.gewu_devices:view")).thenReturn(true);
    when(identities.findProjectActor(actor))
        .thenReturn(Optional.of(new ProjectActor(actor, null, null, true)));
    when(identities.findProjectUser(actor))
        .thenReturn(Optional.of(new ProjectUser(actor, "设备用户", null, null, List.of())));
    when(mapper.list(actor, false, 0, 10)).thenReturn(List.of());

    assertThat(service.list(actor, 0, 10).items()).isEmpty();
    verify(mapper).list(actor, false, 0, 10);
  }

  @Test
  void deploymentEditAloneCannotWriteArchives() {
    when(identities.hasPermission(actor, "capability.gewu:edit")).thenReturn(true);

    assertThatThrownBy(() -> service.begin(actor, null)).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> service.complete(actor, UUID.randomUUID()))
        .isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> service.delete(actor, UUID.randomUUID()))
        .isInstanceOf(BusinessException.class);
    verifyNoInteractions(documents, mapper);
    verify(identities, times(3)).hasPermission(actor, "capability.gewu_devices:edit");
  }

  @Test
  void deploymentViewAloneCannotReadArchives() {
    when(identities.hasPermission(actor, "capability.gewu:view")).thenReturn(true);

    assertThatThrownBy(() -> service.list(actor, 0, 10)).isInstanceOf(BusinessException.class);
    assertThatThrownBy(() -> service.download(actor, UUID.randomUUID()))
        .isInstanceOf(BusinessException.class);
    verifyNoInteractions(documents, mapper);
    verify(identities, times(2)).hasPermission(actor, "capability.gewu_devices:view");
  }
}
