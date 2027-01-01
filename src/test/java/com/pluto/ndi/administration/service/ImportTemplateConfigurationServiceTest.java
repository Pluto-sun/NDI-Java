package com.pluto.ndi.administration.service;

import com.pluto.ndi.administration.domain.ImportTemplateCatalog;
import com.pluto.ndi.administration.dto.ImportTemplateRequest;
import com.pluto.ndi.administration.mapper.ImportTemplateConfigurationMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectActor;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement;
import com.pluto.ndi.shared.imports.ImportTemplateKey;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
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
class ImportTemplateConfigurationServiceTest {
    @Mock private IdentityDirectory identity;
    @Mock private ImportTemplateConfigurationMapper mapper;
    @Mock private AuditWriter audit;

    private ImportTemplateConfigurationService service;
    private final UUID adminId = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new ImportTemplateConfigurationService(identity, mapper, audit);
        lenient().when(mapper.lock(any())).thenAnswer(invocation -> mapper.read(invocation.getArgument(0)));
        lenient().when(identity.findProjectActor(adminId)).thenReturn(Optional.of(new ProjectActor(adminId, null, null, true)));
        lenient().when(identity.findProjectUser(adminId)).thenReturn(Optional.of(new ProjectUser(adminId, "管理员", null, null, List.of("SYSTEM_ADMIN"))));
        lenient().when(identity.findProjectActor(userId)).thenReturn(Optional.of(new ProjectActor(userId, null, null, true)));
        lenient().when(identity.findProjectUser(userId)).thenReturn(Optional.of(new ProjectUser(userId, "填报人", null, null, List.of("CITY_REPORTER"))));
    }

    @Test
    void atLeastOneNumberColumnMustRemainEnabled() {
        for (var key : List.of(ImportTemplateKey.FORMAL_PROJECTS, ImportTemplateKey.REVENUE)) {
            when(mapper.read(key)).thenReturn(new ImportTemplateConfigurationMapper.StoredConfig(List.of(), 3));
            var items=ImportTemplateCatalog.defaultFields(key).stream()
                    .map(f->new ImportTemplateRequest.FieldItem(f.fieldKey(),
                            !List.of("合同编号","业务编号","业务号码/项目编号").contains(f.fieldKey()),f.customNote())).toList();
            assertThatThrownBy(()->service.save(adminId,key,new ImportTemplateRequest.Save(items,3L)))
                    .isInstanceOf(BusinessException.class);
        }
    }

    @Test
    void catalogCoversAllTemplatesWithRequiredLockedFields() {
        assertThat(ImportTemplateKey.values()).hasSize(11);
        for (var key : ImportTemplateKey.values()) {
            var fields = ImportTemplateCatalog.defaultFields(key);
            assertThat(fields).as(key.name()).isNotEmpty();
            assertThat(fields).allSatisfy(field -> {
                assertThat(field.enabled()).isTrue();
                assertThat(field.locked()).isEqualTo(key.name().equals("ACCOUNTS") || field.requirement() == ImportTemplateFieldRequirement.REQUIRED);
            });
        }
    }

    @Test
    void readActiveChecksImportPermissionAndAdminOnlyTemplates() {
        when(mapper.read(any())).thenReturn(new ImportTemplateConfigurationMapper.StoredConfig(List.of(), 0));
        when(identity.hasPermission(userId, "projects:import")).thenReturn(true);
        when(identity.hasPermission(userId, "revenue:import")).thenReturn(false);

        var formal = service.readActive(userId, ImportTemplateKey.FORMAL_PROJECTS);
        assertThat(formal.templateKey()).isEqualTo(ImportTemplateKey.FORMAL_PROJECTS);

        assertThatThrownBy(() -> service.readActive(userId, ImportTemplateKey.REVENUE))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("ROLE_PERMISSION_FORBIDDEN");

        assertThatThrownBy(() -> service.readActive(userId, ImportTemplateKey.HISTORICAL_SNAPSHOTS))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("AUTH_FORBIDDEN");

        var snapshot = service.readActive(adminId, ImportTemplateKey.HISTORICAL_SNAPSHOTS);
        assertThat(snapshot.templateKey()).isEqualTo(ImportTemplateKey.HISTORICAL_SNAPSHOTS);
    }

    @Test
    void saveRejectsNonAdminStaleVersionLockedHiddenAndOversizedNote() {
        var key = ImportTemplateKey.WANGWU;
        var defaults = ImportTemplateCatalog.defaultFields(key);
        when(mapper.read(key)).thenReturn(new ImportTemplateConfigurationMapper.StoredConfig(List.of(), 3));

        var validItems = defaults.stream()
                .map(f -> new ImportTemplateRequest.FieldItem(f.fieldKey(), true, f.customNote()))
                .toList();

        assertThatThrownBy(() -> service.save(userId, key, new ImportTemplateRequest.Save(validItems, 3L)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("AUTH_FORBIDDEN");

        assertThatThrownBy(() -> service.save(adminId, key, new ImportTemplateRequest.Save(validItems, 2L)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("COMMON_CONFLICT");

        var hideRequired = new ArrayList<>(validItems);
        hideRequired.set(0, new ImportTemplateRequest.FieldItem(defaults.getFirst().fieldKey(), false, ""));
        assertThatThrownBy(() -> service.save(adminId, key, new ImportTemplateRequest.Save(hideRequired, 3L)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("COMMON_INVALID_ARGUMENT");

        var longNote = new ArrayList<>(validItems);
        longNote.set(0, new ImportTemplateRequest.FieldItem(defaults.getFirst().fieldKey(), true, "a".repeat(201)));
        assertThatThrownBy(() -> service.save(adminId, key, new ImportTemplateRequest.Save(longNote, 3L)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("COMMON_INVALID_ARGUMENT");
    }

    @Test
    void saveAndResetRecordAuditEvents() {
        var key = ImportTemplateKey.WANGWU;
        var defaults = ImportTemplateCatalog.defaultFields(key);
        var saved = defaults.stream()
                .map(f -> new ImportTemplateConfigurationMapper.StoredField(
                        f.fieldKey(), !"部署版本".equals(f.fieldKey()), "自定义说明"))
                .toList();
        when(mapper.read(key))
                .thenReturn(new ImportTemplateConfigurationMapper.StoredConfig(List.of(), 0))
                .thenReturn(new ImportTemplateConfigurationMapper.StoredConfig(saved, 1))
                .thenReturn(new ImportTemplateConfigurationMapper.StoredConfig(saved, 1))
                .thenReturn(new ImportTemplateConfigurationMapper.StoredConfig(List.of(), 2));

        var requestItems = defaults.stream()
                .map(f -> new ImportTemplateRequest.FieldItem(
                        f.fieldKey(), !"部署版本".equals(f.fieldKey()), "自定义说明"))
                .toList();
        var updated = service.save(adminId, key, new ImportTemplateRequest.Save(requestItems, 0L));
        assertThat(updated.version()).isEqualTo(1);
        assertThat(updated.enabledFields()).noneMatch(f -> f.fieldKey().equals("部署版本"));
        verify(audit).record(eq(adminId), eq("IMPORT_TEMPLATE_CONFIGURATION"), any(), eq("IMPORT_TEMPLATE_UPDATED"), any());

        var reset = service.resetDefault(adminId, key, 1L);
        assertThat(reset.version()).isEqualTo(2);
        assertThat(reset.enabledFields()).hasSize(defaults.size());
        verify(audit).record(eq(adminId), eq("IMPORT_TEMPLATE_CONFIGURATION"), any(), eq("IMPORT_TEMPLATE_RESET"), any());
    }

    @Test
    void savedDeviceTemplateReplacesOldMatchingHintsButKeepsCustomText() {
        var key = ImportTemplateKey.GEWU_DEVICES;
        var saved = List.of(
                new ImportTemplateConfigurationMapper.StoredField("项目名称", true, "须精确匹配已有格物部署项目", null),
                new ImportTemplateConfigurationMapper.StoredField("所属行业", true, "保留行业自定义说明", null));
        when(mapper.read(key)).thenReturn(new ImportTemplateConfigurationMapper.StoredConfig(saved, 1));
        var fields = service.activeTemplate(key).fields();
        assertThat(fields.getFirst().customNote()).contains("自动建档");
        assertThat(fields.get(1).customNote()).isEqualTo("保留行业自定义说明");
    }

    @Test void accountsOnlyEmailCanBeConfiguredRequired() {
        var key = ImportTemplateKey.ACCOUNTS;
        when(mapper.read(key)).thenReturn(new ImportTemplateConfigurationMapper.StoredConfig(List.of(), 0));
        assertThatThrownBy(() -> service.readActive(userId,key)).isInstanceOf(BusinessException.class);
        var fields = service.readActive(adminId,key).fields();
        assertThat(fields).hasSize(6);
        for (var target : fields) {
            var items = fields.stream().map(f -> new ImportTemplateRequest.FieldItem(f.fieldKey(),
                    true, "自定义", f == target ? true : null)).toList();
            var request = new ImportTemplateRequest.Save(items,0L);
            if (target.fieldKey().equals("email")) service.save(adminId,key,request);
            else assertThatThrownBy(() -> service.save(adminId,key,request)).isInstanceOf(BusinessException.class);
            var hidden = fields.stream().map(f -> new ImportTemplateRequest.FieldItem(f.fieldKey(),f != target,"")).toList();
            assertThatThrownBy(() -> service.save(adminId,key,new ImportTemplateRequest.Save(hidden,0L)))
                    .isInstanceOf(BusinessException.class);
        }
        assertThatThrownBy(() -> service.resetDefault(adminId,key,null)).isInstanceOf(BusinessException.class);
        verify(mapper).save(eq(key),org.mockito.ArgumentMatchers.argThat(saved ->
                saved.stream().anyMatch(f -> f.fieldKey().equals("email") && Boolean.TRUE.equals(f.configuredRequired()))),
                eq(adminId));
    }

    @Test
    void liveTemplateDiscardsObsoleteSavedAndSubmittedFields() {
        var key = ImportTemplateKey.AGENTS_LIVE;
        var legacy = new ImportTemplateConfigurationMapper.StoredField("是否计收", true, "旧配置", null);
        when(mapper.read(key)).thenReturn(new ImportTemplateConfigurationMapper.StoredConfig(List.of(legacy), 2));
        var fields = new java.util.ArrayList<>(service.activeTemplate(key).fields().stream()
                .map(f -> new ImportTemplateRequest.FieldItem(f.fieldKey(), true, "")).toList());
        fields.add(new ImportTemplateRequest.FieldItem("是否同步到计收表", false, ""));
        var result = service.save(adminId, key, new ImportTemplateRequest.Save(fields, 2L));
        assertThat(result.fields()).extracting(f -> f.fieldKey()).contains("计收月份")
                .doesNotContain("是否计收", "是否在计收表中出现", "是否同步到计收表");
    }
}
