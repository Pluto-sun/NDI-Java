package com.pluto.ndi.administration.service;

import com.pluto.ndi.administration.domain.ListColumnCatalog;
import com.pluto.ndi.administration.mapper.ListColumnConfigurationMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectActor;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ListColumnConfigurationServiceTest {
    @Mock private IdentityDirectory identity;
    @Mock private ListColumnConfigurationMapper mapper;
    @Mock private AuditWriter audit;

    private ListColumnConfigurationService service;
    private final UUID adminId = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new ListColumnConfigurationService(identity, mapper, audit);
        var adminActor = new ProjectActor(adminId, null, null, true);
        var adminUser = new ProjectUser(adminId, "管理员", null, null, List.of("SYSTEM_ADMIN"));
        lenient().when(identity.findProjectActor(adminId)).thenReturn(Optional.of(adminActor));
        lenient().when(identity.findProjectUser(adminId)).thenReturn(Optional.of(adminUser));
        var normalActor = new ProjectActor(userId, null, null, true);
        var normalUser = new ProjectUser(userId, "普通用户", null, null, List.of("CITY_REPORTER"));
        lenient().when(identity.findProjectActor(userId)).thenReturn(Optional.of(normalActor));
        lenient().when(identity.findProjectUser(userId)).thenReturn(Optional.of(normalUser));
    }

    @Test
    void catalogIncludesElevenListsWithValidLockedFields() {
        assertThat(ListColumnCatalog.values()).hasSize(11);
        assertThat(ListColumnCatalog.values()).contains(ListColumnCatalog.FORMAL_PROJECTS, ListColumnCatalog.BENCHMARKS);
        for (var catalog : ListColumnCatalog.values()) {
            assertThat(catalog.lockedFields()).isNotEmpty();
            assertThat(catalog.lockedFields()).allMatch(catalog::contains);
        }
    }

    @Test
    void readChecksPermissionForFormalProjectsAndBenchmarks() {
        when(identity.hasPermission(userId, "projects:view")).thenReturn(true);
        when(identity.hasPermission(userId, "benchmarks:view")).thenReturn(false);
        when(mapper.settings(ListColumnCatalog.FORMAL_PROJECTS))
                .thenReturn(new ListColumnConfigurationMapper.Settings(List.of("bizNo","sourceOrg","contractNo"), List.of(), List.of("bizNo", "unifiedName"), 2));
        when(mapper.read(ListColumnCatalog.FORMAL_PROJECTS)).thenReturn(List.of("unifiedName", "bizNo"));

        var formal = service.read(userId, ListColumnCatalog.FORMAL_PROJECTS);
        assertThat(formal.hiddenFields()).containsExactly("contractNo");
        assertThat(formal.defaultOrder()).startsWith("contractNo","sourceOrg").doesNotContain("bizNo");
        assertThat(formal.lockedFields()).containsExactly("unifiedName");
        assertThat(formal.fixedFields()).containsExactly("unifiedName");
        assertThat(formal.version()).isEqualTo(2);

        assertThatThrownBy(() -> service.read(userId, ListColumnCatalog.BENCHMARKS))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("ROLE_PERMISSION_FORBIDDEN");
    }

    @Test
    void saveAllRejectsLockedHiddenConflictAndStaleVersion() {
        var list = ListColumnCatalog.FORMAL_PROJECTS;
        var order = list.defaultOrder();
        when(mapper.settings(list))
                .thenReturn(new ListColumnConfigurationMapper.Settings(order, List.of(), List.of(), 3));
        when(mapper.read(list)).thenReturn(List.of());

        assertThatThrownBy(() -> service.saveAll(userId, list, List.of(), order, List.of(), List.of("bizNo"), 3))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("AUTH_FORBIDDEN");

        assertThatThrownBy(() -> service.saveAll(adminId, list, List.of(), order, List.of(), List.of("bizNo"), 2))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("COMMON_CONFLICT");

        assertThatThrownBy(() -> service.saveAll(adminId, list, List.of(), order, List.of(), List.of("unifiedName"), 3))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("COMMON_INVALID_ARGUMENT");

        assertThatThrownBy(() -> service.saveAll(adminId, list, List.of("bizNo"), order, List.of(), List.of("bizNo"), 3))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("COMMON_INVALID_ARGUMENT");

        assertThatThrownBy(() -> service.saveAll(adminId, list, List.of(), order, List.of(), List.of("unknownField"), 3))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("COMMON_INVALID_ARGUMENT");
    }

    @Test
    void saveAllAndResetDefaultPersistAndAudit() {
        var list = ListColumnCatalog.BENCHMARKS;
        var order = list.defaultOrder();
        when(mapper.settings(list))
                .thenReturn(new ListColumnConfigurationMapper.Settings(order, List.of(), List.of(), 0))
                .thenReturn(new ListColumnConfigurationMapper.Settings(order, List.of(), List.of("customerName"), 1))
                .thenReturn(new ListColumnConfigurationMapper.Settings(order, List.of(), List.of("customerName"), 1))
                .thenReturn(new ListColumnConfigurationMapper.Settings(order, List.of(), List.of(), 2));
        when(mapper.read(list)).thenReturn(List.of(), List.of("name"), List.of("name"), List.of());

        var saved = service.saveAll(adminId, list, List.of("name"), order, List.of(), List.of("customerName"), 0);
        assertThat(saved.fixedFields()).containsExactly("name");
        assertThat(saved.hiddenFields()).containsExactly("customerName");
        assertThat(saved.lockedFields()).containsExactly("name");
        assertThat(saved.version()).isEqualTo(1);
        verify(mapper).settings(list, order, List.of(), List.of("customerName"));
        verify(audit).record(eq(adminId), eq("LIST_COLUMN_CONFIGURATION"), any(), eq("LIST_CONFIGURATION_UPDATED"), any());

        var reset = service.resetDefault(adminId, list, 1L);
        assertThat(reset.fixedFields()).isEmpty();
        assertThat(reset.hiddenFields()).isEmpty();
        assertThat(reset.defaultOrder()).isEqualTo(order);
        assertThat(reset.version()).isEqualTo(2);
        verify(mapper).settings(list, order, List.of(), List.of());
        verify(audit).record(eq(adminId), eq("LIST_COLUMN_CONFIGURATION"), any(), eq("LIST_CONFIGURATION_RESET"), any());
    }
}
