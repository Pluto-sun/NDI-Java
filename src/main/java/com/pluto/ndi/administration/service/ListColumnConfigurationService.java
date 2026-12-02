package com.pluto.ndi.administration.service;

import com.pluto.ndi.administration.domain.ListColumnCatalog;
import com.pluto.ndi.administration.mapper.ListColumnConfigurationMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.production.ProductionListAccess;
import com.pluto.ndi.revenue.RevenueListAccess;
import com.pluto.ndi.shared.security.SecurityErrorCode;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ListColumnConfigurationService {
    private final IdentityDirectory identity;
    private final ProductionListAccess production;
    private final RevenueListAccess revenue;
    private final ListColumnConfigurationMapper mapper;
    private final AuditWriter audit;

    public ListColumnConfigurationService(IdentityDirectory identity, ProductionListAccess production,
            RevenueListAccess revenue, ListColumnConfigurationMapper mapper, AuditWriter audit) {
        this.identity = identity;
        this.production = production;
        this.revenue = revenue;
        this.mapper = mapper;
        this.audit = audit;
    }

    public record Fixed(List<String> fixedFields, List<String> defaultOrder, List<String> sortableFields, long version) {
        public Fixed(List<String> fixedFields) { this(fixedFields, List.of(), List.of(), 0); }
    }
    public record Configuration(ListColumnCatalog id, String title, List<ListColumnCatalog.Field> fields,
                                List<String> fixedFields, List<String> defaultOrder, List<String> sortableFields, long version, List<String> sortCandidates) {}
    public record Catalog(int maxFixed, List<Configuration> lists) {}

    @Transactional(readOnly = true)
    public Fixed read(UUID actor, ListColumnCatalog list) {
        switch (list) {
            case AGENT_REVIEWS -> {
                if(identity.findProjectActor(actor).filter(a -> a.enabled()).isEmpty() || identity.findProjectUser(actor).filter(u -> u.roleCodes().stream().anyMatch(r -> java.util.Set.of("SYSTEM_ADMIN","DS_INTELLIGENCE","INTERFACE_REVIEWER","PROVINCE_REPORTER","PROVINCE_DIGITAL_LEADER","PROVINCE_INTELLIGENT_LEADER").contains(r))).isEmpty())
                    throw new BusinessException(SecurityErrorCode.FORBIDDEN);
            }
            case REVENUE -> revenue.requireListRead(actor);
            case PRODUCTION -> production.requireListRead(actor);
            default -> identity.findProjectActor(actor)
                    .flatMap(identity::findReadableProjectScope)
                    .orElseThrow(() -> new BusinessException(SecurityErrorCode.FORBIDDEN));
        }
        // 现有各列表的业务列共享其行读取权限。字段下线后从结果中过滤。
        return current(list);
    }

    @Transactional(readOnly = true)
    public Catalog manage(UUID actor) {
        requireAdmin(actor);
        return new Catalog(ListColumnCatalog.MAX_FIXED, Arrays.stream(ListColumnCatalog.values())
                .map(list -> configuration(list)).toList());
    }

    private Fixed current(ListColumnCatalog list) {
        var settings = mapper.settings(list);
        var order = new java.util.ArrayList<>(settings.order().stream().filter(list::contains).distinct().toList());
        list.fields().stream().map(ListColumnCatalog.Field::id).filter(id -> !order.contains(id)).forEach(order::add);
        return new Fixed(availableFields(list), List.copyOf(order), settings.sortable().stream()
                .filter(com.pluto.ndi.shared.filter.ListSortFields.fields(list.name())::containsKey).toList(), settings.version());
    }
    private Configuration configuration(ListColumnCatalog list) {
        var value = current(list);
        return new Configuration(list, list.title(), list.fields(), value.fixedFields(), value.defaultOrder(),
                value.sortableFields(), value.version(), com.pluto.ndi.shared.filter.ListSortFields.fields(list.name()).keySet().stream().sorted().toList());
    }

    @Transactional
    public Fixed saveAll(UUID actor, ListColumnCatalog list, List<String> fixed, List<String> order,
            List<String> sortable, long version) {
        requireAdmin(actor);
        var previous = mapper.lock(list);
        var before = current(list);
        if (before.version() != version) throw new BusinessException(CommonErrorCode.CONFLICT);
        if (order == null || sortable == null || fixed == null || fixed.size() > ListColumnCatalog.MAX_FIXED
                || new HashSet<>(order).size() != order.size() || order.size() != list.fields().size()
                || !order.stream().allMatch(list::contains) || new HashSet<>(fixed).size() != fixed.size()
                || !fixed.stream().allMatch(list::contains)
                || !order.stream().filter(fixed::contains).toList().equals(fixed)
                || new HashSet<>(sortable).size() != sortable.size()
                || !com.pluto.ndi.shared.filter.ListSortFields.fields(list.name()).keySet().containsAll(sortable))
            throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        mapper.save(list, fixed);
        mapper.settings(list, order, sortable);
        var after = current(list);
        audit.record(actor, "LIST_COLUMN_CONFIGURATION",
                UUID.nameUUIDFromBytes(("list-columns:" + list.name()).getBytes(StandardCharsets.UTF_8)), "LIST_CONFIGURATION_UPDATED",
                Map.of("listId", list.name(), "before", before, "after", after));
        return after;
    }

    private List<String> availableFields(ListColumnCatalog list) {
        return mapper.read(list).stream().filter(list::contains).distinct().limit(ListColumnCatalog.MAX_FIXED).toList();
    }

    private void requireAdmin(UUID actor) {
        if (identity.findProjectActor(actor).filter(user -> user.enabled()).isEmpty()
                || identity.findProjectUser(actor).filter(user -> user.roleCodes().contains("SYSTEM_ADMIN")).isEmpty())
            throw new BusinessException(SecurityErrorCode.FORBIDDEN);
    }
}
