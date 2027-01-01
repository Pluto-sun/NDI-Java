package com.pluto.ndi.administration.service;

import com.pluto.ndi.shared.filter.LiveAgentFields;
import com.pluto.ndi.administration.domain.ImportTemplateCatalog;
import com.pluto.ndi.administration.dto.ImportTemplateRequest;
import com.pluto.ndi.administration.mapper.ImportTemplateConfigurationMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.imports.ImportTemplateConfig;
import com.pluto.ndi.shared.imports.ImportTemplateFieldConfig;
import com.pluto.ndi.shared.imports.ImportTemplateKey;
import com.pluto.ndi.shared.imports.ImportTemplateProvider;
import com.pluto.ndi.shared.security.SecurityErrorCode;
import com.pluto.ndi.shared.web.BusinessException;
import com.pluto.ndi.shared.web.CommonErrorCode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ImportTemplateConfigurationService implements ImportTemplateProvider {
    private static final String RESOURCE_TYPE = "IMPORT_TEMPLATE_CONFIGURATION";

    private final IdentityDirectory identity;
    private final ImportTemplateConfigurationMapper mapper;
    private final AuditWriter audit;

    public ImportTemplateConfigurationService(
            IdentityDirectory identity,
            ImportTemplateConfigurationMapper mapper,
            AuditWriter audit) {
        this.identity = identity;
        this.mapper = mapper;
        this.audit = audit;
    }

    @Override
    @Transactional(readOnly = true)
    public ImportTemplateConfig activeTemplate(ImportTemplateKey key) {
        return current(key);
    }

    @Transactional(readOnly = true)
    public ImportTemplateConfig readActive(UUID actor, ImportTemplateKey key) {
        authorizeImportRead(actor, key);
        return current(key);
    }

    @Transactional(readOnly = true)
    public List<ImportTemplateConfig> listAll(UUID actor) {
        requireAdmin(actor);
        return Arrays.stream(ImportTemplateKey.values()).map(this::current).toList();
    }

    @Transactional(readOnly = true)
    public ImportTemplateConfig getAdmin(UUID actor, ImportTemplateKey key) {
        requireAdmin(actor);
        return current(key);
    }

    @Transactional
    public ImportTemplateConfig save(
            UUID actor, ImportTemplateKey key, ImportTemplateRequest.Save request) {
        requireAdmin(actor);
        if (request == null || request.version() == null || request.fields() == null) {
            throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        }
        var before = resolve(key, mapper.lock(key));
        if (before.version() != request.version()) {
            throw new BusinessException(CommonErrorCode.CONFLICT);
        }
        var defaultsByKey = defaultFieldMap(key);
        var items = request.fields();
        if (key == ImportTemplateKey.AGENTS_LIVE)
            items = items.stream().filter(item -> item == null || !LiveAgentFields.retired(item.fieldKey())).toList();
        if (items.size() != defaultsByKey.size()) {
            throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        }
        var seen = new HashSet<String>();
        var stored = new ArrayList<ImportTemplateConfigurationMapper.StoredField>(items.size());
        for (var item : items) {
            if (item == null || item.fieldKey() == null || item.enabled() == null) {
                throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
            }
            var spec = defaultsByKey.get(item.fieldKey());
            if (spec == null || !seen.add(item.fieldKey())) {
                throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
            }
            if (spec.locked() && !item.enabled()) {
                throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
            }
            var note = item.customNote() == null ? "" : item.customNote().strip();
            if (note.length() > ImportTemplateCatalog.MAX_NOTE_LENGTH) {
                throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
            }
            boolean configurable = key == ImportTemplateKey.ACCOUNTS && "email".equals(item.fieldKey());
            if (!configurable && item.configuredRequired() != null)
                throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
            stored.add(new ImportTemplateConfigurationMapper.StoredField(
                    item.fieldKey(), item.enabled(), note, item.configuredRequired()));
        }
        var numbers=numberFields(key);
        if (!numbers.isEmpty() && stored.stream().noneMatch(f->numbers.contains(f.fieldKey()) && f.enabled()))
            throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        mapper.save(key, stored, actor);
        var after = current(key);
        audit.record(
                actor,
                RESOURCE_TYPE,
                resourceId(key),
                "IMPORT_TEMPLATE_UPDATED",
                Map.of("templateKey", key.name(), "before", before, "after", after));
        return after;
    }

    @Transactional
    public ImportTemplateConfig resetDefault(UUID actor, ImportTemplateKey key, Long version) {
        requireAdmin(actor);
        var before = resolve(key, mapper.lock(key));
        if (key == ImportTemplateKey.ACCOUNTS && version == null)
            throw new BusinessException(CommonErrorCode.INVALID_ARGUMENT);
        if (version != null && before.version() != version) {
            throw new BusinessException(CommonErrorCode.CONFLICT);
        }
        mapper.save(key, List.of(), actor);
        var after = current(key);
        audit.record(
                actor,
                RESOURCE_TYPE,
                resourceId(key),
                "IMPORT_TEMPLATE_RESET",
                Map.of("templateKey", key.name(), "before", before, "after", after));
        return after;
    }

    private static List<String> numberFields(ImportTemplateKey key) {
        return switch (key) {
            case FORMAL_PROJECTS -> List.of("合同编号","业务编号");
            case REVENUE -> List.of("合同编号","业务号码/项目编号");
            default -> List.of();
        };
    }

    private ImportTemplateConfig current(ImportTemplateKey key) {
        return resolve(key, mapper.read(key));
    }

    private ImportTemplateConfig resolve(ImportTemplateKey key, ImportTemplateConfigurationMapper.StoredConfig stored) {
        var defaultsByKey = defaultFieldMap(key);
        var numbers=numberFields(key);
        boolean bothDisabled=!numbers.isEmpty() && numbers.stream().allMatch(n->stored.fields().stream()
                .anyMatch(f->n.equals(f.fieldKey()) && !f.enabled()));
        var resolved = new ArrayList<ImportTemplateFieldConfig>(defaultsByKey.size());
        var seen = new HashSet<String>();
        for (var saved : stored.fields()) {
            var spec = defaultsByKey.get(saved.fieldKey());
            if (spec == null || !seen.add(saved.fieldKey())) continue;
            boolean enabled = spec.locked() || saved.enabled() || bothDisabled && "合同编号".equals(spec.fieldKey());
            String note = saved.customNote() == null ? spec.customNote() : saved.customNote();
            if (key == ImportTemplateKey.GEWU_DEVICES && List.of(
                    "如填写须与所属部署项目一致", "须精确匹配已有格物部署项目",
                    "先选省分再选地市，须精确匹配已有部署项目").contains(note))
                note = spec.customNote();
            if (numbers.contains(spec.fieldKey()) && (note.isBlank() || List.of(
                    "非纯5G专网项目必填；与业务编号二选一","纯5G专网项目必填；与合同编号二选一",
                    "网络化时必填，文本格式保留前导零","数字化或智能化时必填；网络化可留空").contains(note)))
                note=spec.customNote();
            resolved.add(new ImportTemplateFieldConfig(
                    spec.fieldKey(),
                    spec.label(),
                    spec.requirement(),
                    enabled,
                    spec.locked(),
                    note,
                    key == ImportTemplateKey.ACCOUNTS && "email".equals(spec.fieldKey())
                            ? Boolean.TRUE.equals(saved.configuredRequired()) : null));
        }
        for (var spec : defaultsByKey.values()) {
            if (seen.add(spec.fieldKey())) {
                resolved.add(spec);
            }
        }
        return new ImportTemplateConfig(
                key,
                key.title(),
                key.routeHint(),
                stored.version(),
                List.copyOf(resolved));
    }

    private Map<String, ImportTemplateFieldConfig> defaultFieldMap(ImportTemplateKey key) {
        var map = new LinkedHashMap<String, ImportTemplateFieldConfig>();
        for (var field : ImportTemplateCatalog.defaultFields(key)) {
            map.put(field.fieldKey(), field);
        }
        return map;
    }

    private void authorizeImportRead(UUID actor, ImportTemplateKey key) {
        if (key.adminOnly()) {
            requireAdmin(actor);
            return;
        }
        if (identity.findProjectActor(actor).filter(user -> user.enabled()).isEmpty()) {
            throw new BusinessException(SecurityErrorCode.FORBIDDEN);
        }
        if (!identity.hasPermission(actor, key.importPermission())) {
            throw com.pluto.ndi.identity.service.RolePermissionService.forbidden();
        }
    }

    private void requireAdmin(UUID actor) {
        if (identity.findProjectActor(actor).filter(user -> user.enabled()).isEmpty()
                || identity.findProjectUser(actor)
                        .filter(user -> user.roleCodes().contains("SYSTEM_ADMIN"))
                        .isEmpty()) {
            throw new BusinessException(SecurityErrorCode.FORBIDDEN);
        }
    }

    private static UUID resourceId(ImportTemplateKey key) {
        return UUID.nameUUIDFromBytes(("import-template:" + key.name()).getBytes(StandardCharsets.UTF_8));
    }
}
