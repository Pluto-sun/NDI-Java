package com.pluto.ndi.shared.imports;

import com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement;

/** 单个导入模板字段的生效配置。 */
public record ImportTemplateFieldConfig(
        String fieldKey,
        String label,
        ImportTemplateFieldRequirement requirement,
        boolean enabled,
        boolean locked,
        String customNote,
        @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
        Boolean configuredRequired) {
    public ImportTemplateFieldConfig(String fieldKey, String label, ImportTemplateFieldRequirement requirement, boolean enabled, boolean locked, String customNote) {
        this(fieldKey, label, requirement, enabled, locked, customNote, null);
    }
}
