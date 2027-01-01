package com.pluto.ndi.administration.service;

import com.pluto.ndi.administration.domain.ListColumnCatalog;
import com.pluto.ndi.administration.mapper.ListColumnConfigurationMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectActor;
import com.pluto.ndi.identity.service.ProjectUser;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.filter.ListSortFields;
import com.pluto.ndi.shared.web.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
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
    void catalogIncludesElevenListsWithValidLockedAndDefaultHiddenFields() {
        assertThat(ListColumnCatalog.values()).hasSize(10);
        assertThat(ListColumnCatalog.values()).contains(ListColumnCatalog.FORMAL_PROJECTS, ListColumnCatalog.BENCHMARKS);
        for (var catalog : ListColumnCatalog.values()) {
            assertThat(catalog.lockedFields()).isNotEmpty();
            assertThat(catalog.lockedFields()).allMatch(catalog::contains);
            assertThat(catalog.defaultHiddenFields()).allMatch(catalog::contains);
            assertThat(catalog.defaultHiddenFields()).doesNotContainAnyElementsOf(catalog.lockedFields());
            assertThat(catalog.fields().stream().map(ListColumnCatalog.Field::id).toList()).doesNotHaveDuplicates();
            assertThat(catalog.defaultHiddenFields()).doesNotHaveDuplicates();
        }
        assertThat(ListColumnCatalog.FORMAL_PROJECTS.defaultHiddenFields()).containsExactly(
                "bizNoFallback", "industry", "owner", "scenario", "signEntity", "signDate",
                "net5g", "gewu", "bigData", "wangwu", "attributionConflict", "autoCreated", "updatedAt");
        assertThat(ListColumnCatalog.PROJECTS.defaultHiddenFields()).containsExactly(
                "projectCode", "networkAmount", "gewuAmount", "bigDataAmount", "wangwuAmount",
                "provinceLeader", "cityAccountManager", "supportExperts", "createdAt", "updatedAt");
        assertThat(ListColumnCatalog.REVENUE.defaultHiddenFields()).hasSize(24)
                .contains("month", "system-category", "business-no", "product-line", "product-line-name",
                        "manager-id", "manager-name", "contract-name", "signature-date",
                        "natural-customer-id", "natural-customer-name", "product-code", "product-name",
                        "industry-l1-code", "industry-l1-name", "industry-l2-code", "industry-l2-name",
                        "industry-l3-code", "industry-l3-name", "industry-l4-code", "industry-l4-name",
                        "is-industrial", "tax-rate", "recognized-project-status");
        assertThat(ListColumnCatalog.PRODUCTION.defaultHiddenFields()).containsExactly("updatedAt");
        assertThat(ListColumnCatalog.BENCHMARKS.defaultHiddenFields()).containsExactly("updatedAt");
        assertThat(ListColumnCatalog.GEWU_DEVICE.defaultHiddenFields()).containsExactly("updated-at");
        assertThat(ListColumnCatalog.AGENTS_LIVE.defaultHiddenFields()).containsExactly("智能体功能简述");
        assertThat(ListColumnCatalog.AGENTS_DEVELOPMENT.defaultHiddenFields()).containsExactly("智能体功能简述");
        assertThat(ListColumnCatalog.WANGWU.defaultHiddenFields()).isEmpty();
        assertThat(ListColumnCatalog.AGENT_REVIEWS.defaultHiddenFields()).isEmpty();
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
        assertThat(formal.defaultHiddenFields()).isEqualTo(ListColumnCatalog.FORMAL_PROJECTS.defaultHiddenFields());
        assertThat(formal.defaultOrder()).startsWith("contractNo","sourceOrg").doesNotContain("bizNo");
        assertThat(formal.lockedFields()).containsExactly("unifiedName");
        assertThat(formal.fixedFields()).containsExactly("unifiedName");
        assertThat(formal.version()).isEqualTo(2);

        // 导出仅剔除管理员 hiddenFields，不包含 defaultHiddenFields
        assertThat(service.hiddenFields("FORMAL_PROJECTS")).containsExactly("contractNo");

        assertThatThrownBy(() -> service.read(userId, ListColumnCatalog.BENCHMARKS))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("ROLE_PERMISSION_FORBIDDEN");
    }

    @Test
    void manageReturnsStaticDefaultHiddenFieldsForAllLists() {
        for (var list : ListColumnCatalog.values()) {
            when(mapper.settings(list))
                    .thenReturn(new ListColumnConfigurationMapper.Settings(list.defaultOrder(), List.of(), List.of(), 0));
            when(mapper.read(list)).thenReturn(List.of());
        }
        var catalog = service.manage(adminId);
        assertThat(catalog.lists()).hasSize(10);
        for (var config : catalog.lists()) {
            assertThat(config.defaultHiddenFields()).isEqualTo(config.id().defaultHiddenFields());
            assertThat(config.hiddenFields()).isEmpty();
            assertThat(config.unsortableReasons()).isEqualTo(config.id().unsortableReasons());
            assertThat(config.sortCandidates()).containsExactlyInAnyOrderElementsOf(
                    ListSortFields.fields(config.id().name()).keySet());
        }
    }

    @Test
    void sortWhitelistAndUnsortableReasonsPartitionEveryCatalogListExactly() {
        for (var catalog : ListColumnCatalog.values()) {
            var allFieldIds = catalog.fields().stream().map(ListColumnCatalog.Field::id).toList();
            var sortableIds = ListSortFields.fields(catalog.name()).keySet();
            var unsortableIds = catalog.unsortableReasons().keySet();

            assertThat(sortableIds).allMatch(catalog::contains);
            assertThat(unsortableIds).allMatch(catalog::contains);
            if (!unsortableIds.isEmpty()) {
                assertThat(sortableIds).doesNotContainAnyElementsOf(unsortableIds);
            }

            var union = new HashSet<String>(sortableIds);
            union.addAll(unsortableIds);
            assertThat(union).containsExactlyInAnyOrderElementsOf(allFieldIds);
            assertThat(ListSortFields.unsortableFields(catalog.name())).containsExactlyInAnyOrderElementsOf(unsortableIds);
            assertThat(catalog.unsortableReasons().values()).allMatch(reason -> reason != null && !reason.isBlank());
        }

        // 4A 不可排序例外清单精确校验
        assertThat(ListColumnCatalog.FORMAL_PROJECTS.unsortableReasons().keySet())
                .containsExactlyInAnyOrder("fourProducts", "scenario");
        assertThat(ListColumnCatalog.PROJECTS.unsortableReasons().keySet())
                .containsExactlyInAnyOrder("category", "owners", "supportExperts");
        assertThat(ListColumnCatalog.REVENUE.unsortableReasons()).isEmpty();
        assertThat(ListColumnCatalog.PRODUCTION.unsortableReasons().keySet())
                .containsExactlyInAnyOrder("category", "introduction", "remark");
        assertThat(ListColumnCatalog.BENCHMARKS.unsortableReasons()).isEmpty();
        assertThat(ListColumnCatalog.GEWU_DEVICE.unsortableReasons().keySet())
                .containsExactlyInAnyOrder("物模型 TDL");
        assertThat(ListColumnCatalog.WANGWU.unsortableReasons()).isEmpty();
        assertThat(ListColumnCatalog.AGENTS_LIVE.unsortableReasons().keySet())
                .containsExactlyInAnyOrder("智能体功能简述");
        assertThat(ListColumnCatalog.AGENTS_DEVELOPMENT.unsortableReasons().keySet())
                .containsExactlyInAnyOrder("智能体功能简述");
        assertThat(ListColumnCatalog.AGENT_REVIEWS.unsortableReasons().keySet())
                .containsExactlyInAnyOrder("评审说明");
    }

    @Test
    void saveAllRejectsUnsortableFieldsInSortableConfiguration() {
        var list = ListColumnCatalog.FORMAL_PROJECTS;
        var order = list.defaultOrder();
        when(mapper.settings(list))
                .thenReturn(new ListColumnConfigurationMapper.Settings(order, List.of(), List.of(), 0));
        when(mapper.read(list)).thenReturn(List.of());

        assertThatThrownBy(() -> service.saveAll(adminId, list, List.of(), order, List.of("fourProducts"), List.of(), 0))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("COMMON_INVALID_ARGUMENT");
        assertThatThrownBy(() -> service.saveAll(adminId, list, List.of(), order, List.of("scenario"), List.of(), 0))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).errorCode().code())
                .isEqualTo("COMMON_INVALID_ARGUMENT");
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

    @Test
    void liveConfigurationAcceptsOldOrderWithoutRestoringRetiredFields() {
        var key = ListColumnCatalog.AGENTS_LIVE;
        var order = new java.util.ArrayList<>(key.fields().stream().map(ListColumnCatalog.Field::id).toList());
        order.add("是否计收");
        order.add("是否在计收表中出现");
        var sortable = List.of("是否在子辉的计收表出现", "计收月份");
        var hidden = List.of("是否同步到计收表");
        when(mapper.settings(key)).thenReturn(new ListColumnConfigurationMapper.Settings(order, sortable, hidden, 2));
        when(mapper.read(key)).thenReturn(List.of("是否计收"));
        var saved = service.saveAll(adminId, key, List.of("是否计收"), order, sortable, hidden, 2);
        assertThat(saved.defaultOrder()).doesNotContain("是否计收", "是否在计收表中出现");
        assertThat(saved.sortableFields()).containsExactly("计收月份");
        assertThat(saved.hiddenFields()).isEmpty();
        assertThat(saved.fixedFields()).isEmpty();
        assertThat(ListSortFields.fields("AGENTS_DEVELOPMENT")).containsKey("是否计收");
    }
}
