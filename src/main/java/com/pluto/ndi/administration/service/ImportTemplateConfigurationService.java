package com.pluto.ndi.administration.service;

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
        mapper.lock(key);
        var before = current(key);
        if (before.version() != request.version()) {
            throw new BusinessException(CommonErrorCode.CONFLICT);
        }
        var defaultsByKey = defaultFieldMap(key);
        var items = request.fields();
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
            stored.add(new ImportTemplateConfigurationMapper.StoredField(item.fieldKey(), item.enabled(), note));
        }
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
        mapper.lock(key);
        var before = current(key);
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

    private ImportTemplateConfig current(ImportTemplateKey key) {
        var stored = mapper.read(key);
        var defaultsByKey = defaultFieldMap(key);
        var resolved = new ArrayList<ImportTemplateFieldConfig>(defaultsByKey.size());
        var seen = new HashSet<String>();
        for (var saved : stored.fields()) {
            var spec = defaultsByKey.get(saved.fieldKey());
            if (spec == null || !seen.add(saved.fieldKey())) continue;
            boolean enabled = spec.locked() || saved.enabled();
            String note = saved.customNote() == null ? spec.customNote() : saved.customNote();
            resolved.add(new ImportTemplateFieldConfig(
                    spec.fieldKey(),
                    spec.label(),
                    spec.requirement(),
                    enabled,
                    spec.locked(),
                    note));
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
