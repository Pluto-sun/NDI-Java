package com.pluto.ndi.shared.imports;

import com.pluto.ndi.shared.excel.ImportTemplateFieldRequirement;

/** 单个导入模板字段的生效配置。 */
public record ImportTemplateFieldConfig(
        String fieldKey,
        String label,
        ImportTemplateFieldRequirement requirement,
        boolean enabled,
        boolean locked,
        String customNote) {}
