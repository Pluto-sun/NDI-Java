package com.pluto.ndi.shared.imports;

import java.util.List;

/** 业务导入模板生效配置视图。 */
public record ImportTemplateConfig(
        ImportTemplateKey templateKey,
        String title,
        String routeHint,
        long version,
        List<ImportTemplateFieldConfig> fields) {

    public List<ImportTemplateFieldConfig> enabledFields() {
        return fields.stream().filter(ImportTemplateFieldConfig::enabled).toList();
    }
}
