package com.pluto.ndi.administration.service;

import com.pluto.ndi.shared.filter.LiveAgentFields;
import com.pluto.ndi.administration.domain.ListColumnCatalog;
import com.pluto.ndi.administration.mapper.ListColumnConfigurationMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.excel.ListColumnHiddenProvider;
import com.pluto.ndi.shared.filter.ListSortFields;
import com.pluto.ndi.shared.security.SecurityErrorCode;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class ListColumnConfigurationService implements ListColumnHiddenProvider {
    private final IdentityDirectory identity;
    private final ListColumnConfigurationMapper mapper;
    private final AuditWriter audit;

    public ListColumnConfigurationService(IdentityDirectory identity, ListColumnConfigurationMapper mapper, AuditWriter audit) {
        this.identity = identity;
        this.mapper = mapper;
        this.audit = audit;
    }

    public record Fixed(
            List<String> fixedFields,
            List<String> defaultOrder,
            List<String> sortableFields,
            List<String> hiddenFields,
            List<String> defaultHiddenFields,
            List<String> lockedFields,
            long version) {
        public Fixed(List<String> fixedFields) {
            this(fixedFields, List.of(), List.of(), List.of(), List.of(), List.of(), 0);
        }
    }

    public record Configuration(
            ListColumnCatalog id,
            String title,
            List<ListColumnCatalog.Field> fields,
            List<String> fixedFields,
            List<String> defaultOrder,
            List<String> sortableFields,
            List<String> hiddenFields,
            List<String> defaultHiddenFields,
            List<String> lockedFields,
            long version,
            List<String> sortCandidates,
            Map<String, String> unsortableReasons) {}

    public record Catalog(int maxFixed, List<Configuration> lists) {}

    @Transactional(readOnly = true)
    public Fixed read(UUID actor, ListColumnCatalog list) {
        var key = switch (list) {
            case FORMAL_PROJECTS -> "projects";
            case PROJECTS -> "opportunities";
            case REVENUE -> "revenue";
            case PRODUCTION -> "production";
            case BENCHMARKS -> "benchmarks";
            case GEWU_DEVICE -> "capability.gewu_devices";
            case WANGWU -> "capability.wangwu";
            case AGENTS_LIVE -> "capability.agents_live";
            case AGENTS_DEVELOPMENT -> "capability.agents_development";
            case AGENT_REVIEWS -> "capability.agent_reviews";
        };
        if (!identity.hasPermission(actor, key + ":view"))
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        // 现有各列表的业务列共享其行读取权限。字段下线后从结果中过滤。
        return current(list);
    }

    @Transactional(readOnly = true)
    public Catalog manage(UUID actor) {
        requireAdmin(actor);
        return new Catalog(ListColumnCatalog.MAX_FIXED, Arrays.stream(ListColumnCatalog.values())
                .map(this::configuration).toList());
    }

    @Override
    @Transactional(readOnly = true)
    public Set<String> hiddenFields(String listId) {
        if (listId == null || listId.isBlank()) {
            return Set.of();
        }
        try {
            return Set.copyOf(current(ListColumnCatalog.valueOf(listId)).hiddenFields());
        } catch (IllegalArgumentException ignored) {
            return Set.of();
        }
    }

    private static String migrated(ListColumnCatalog list,String field) {
        return list==ListColumnCatalog.FORMAL_PROJECTS && "bizNo".equals(field) ? "contractNo" : field;
    }

    private static List<String> active(List<String> ids) {
        return ids == null ? null : ids.stream().filter(id -> !LiveAgentFields.retired(id)).toList();
    }

    private Fixed current(ListColumnCatalog list) {
        var settings = mapper.settings(list);
        var order = new ArrayList<>(settings.order().stream().map(id->migrated(list,id)).filter(list::contains).distinct().toList());
        list.fields().stream().map(ListColumnCatalog.Field::id).filter(id -> !order.contains(id)).forEach(order::add);
        var hidden = settings.hidden().stream().map(id->migrated(list,id))
                .filter(id -> list.contains(id) && !list.isLocked(id))
                .distinct()
                .toList();
        var hiddenSet = new HashSet<>(hidden);
        var fixed = availableFields(list).stream().filter(id -> !hiddenSet.contains(id)).toList();
        var sortable = settings.sortable().stream().map(id->migrated(list,id)).distinct()
                .filter(ListSortFields.fields(list.name())::containsKey)
                .toList();
        return new Fixed(fixed, List.copyOf(order), sortable, List.copyOf(hidden),
                list.defaultHiddenFields(), list.lockedFields(), settings.version());
    }

    private Configuration configuration(ListColumnCatalog list) {
        var value = current(list);
        return new Configuration(
                list,
                list.title(),
                list.fields(),
                value.fixedFields(),
                value.defaultOrder(),
                value.sortableFields(),
                value.hiddenFields(),
                value.defaultHiddenFields(),
                value.lockedFields(),
                value.version(),
                ListSortFields.fields(list.name()).keySet().stream().sorted().toList(),
                list.unsortableReasons());
    }

    @Transactional
    public Fixed saveAll(UUID actor, ListColumnCatalog list, List<String> fixed, List<String> order,
            List<String> sortable, long version) {
        return saveAll(actor, list, fixed, order, sortable, List.of(), version);
    }

    @Transactional
    public Fixed saveAll(UUID actor, ListColumnCatalog list, List<String> fixed, List<String> order,
            List<String> sortable, List<String> hidden, long version) {
        requireAdmin(actor);
        mapper.lock(list);
        var before = current(list);
        if (before.version() != version) throw new BusinessException(CommonErrorCode.CONFLICT);
        if (list == ListColumnCatalog.AGENTS_LIVE) {
            fixed = active(fixed);
            order = active(order);
            sortable = active(sortable);
            hidden = active(hidden);
        }
        var normalizedHidden = hidden == null ? List.<String>of() : hidden;
        if (order == null || sortable == null || fixed == null || fixed.size() > ListColumnCatalog.MAX_FIXED
                || new HashSet<>(order).size() != order.size() || order.size() != list.fields().size()
                || !order.stream().allMatch(list::contains) || new HashSet<>(fixed).size() != fixed.size()
                || !fixed.stream().allMatch(list::contains)
                || !order.stream().filter(fixed::contains).toList().equals(fixed)
                || new HashSet<>(sortable).size() != sortable.size()
                || !ListSortFields.fields(list.name()).keySet().containsAll(sortable)
                || new HashSet<>(normalizedHidden).size() != normalizedHidden.size()
                || !normalizedHidden.stream().allMatch(list::contains)
                || normalizedHidden.stream().anyMatch(list::isLocked)
                || fixed.stream().anyMatch(normalizedHidden::contains))
            throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        mapper.save(list, fixed);
        mapper.settings(list, order, sortable, normalizedHidden);
        var after = current(list);
        audit.record(actor, "LIST_COLUMN_CONFIGURATION",
                UUID.nameUUIDFromBytes(("list-columns:" + list.name()).getBytes(StandardCharsets.UTF_8)),
                "LIST_CONFIGURATION_UPDATED",
                Map.of("listId", list.name(), "before", before, "after", after));
        return after;
    }

    @Transactional
    public Fixed resetDefault(UUID actor, ListColumnCatalog list, Long version) {
        requireAdmin(actor);
        mapper.lock(list);
        var before = current(list);
        if (version != null && before.version() != version) {
            throw new BusinessException(CommonErrorCode.CONFLICT);
        }
        mapper.save(list, List.of());
        mapper.settings(list, list.defaultOrder(), List.of(), List.of());
        var after = current(list);
        audit.record(actor, "LIST_COLUMN_CONFIGURATION",
                UUID.nameUUIDFromBytes(("list-columns:" + list.name()).getBytes(StandardCharsets.UTF_8)),
                "LIST_CONFIGURATION_RESET",
                Map.of("listId", list.name(), "before", before, "after", after));
        return after;
    }

    private List<String> availableFields(ListColumnCatalog list) {
        return mapper.read(list).stream().map(id->migrated(list,id)).filter(list::contains).distinct().limit(ListColumnCatalog.MAX_FIXED).toList();
    }

    private void requireAdmin(UUID actor) {
        if (identity.findProjectActor(actor).filter(user -> user.enabled()).isEmpty()
                || identity.findProjectUser(actor).filter(user -> user.roleCodes().contains("SYSTEM_ADMIN")).isEmpty())
            throw new BusinessException(SecurityErrorCode.FORBIDDEN);
    }
}
