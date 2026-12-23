package com.pluto.ndi.projects.util;

import java.util.*;

/** 区分列映射完整性与行内值校验，条件必填只针对当前文件实际涉及的业务。 */
public final class ProjectImportMappingRules {
    public static final Set<String> REQUIRED = Set.copyOf(ProjectExcelReader.requiredHeaders());

    private ProjectImportMappingRules() {}

    public static List<String> missing(
            Map<String, String> mapping, List<ProjectExcelReader.ExcelRow> rows) {
        var missing = new TreeSet<String>();
        missing.addAll(com.pluto.ndi.shared.imports.ImportWorkflow.missing(mapping, REQUIRED));
        if (ProjectImportAmounts.fields().stream().noneMatch(field -> mapped(mapping, field)))
            missing.add("至少一项三化预计金额");
        return List.copyOf(missing);
    }

    private static boolean mapped(Map<String, String> mapping, String field) {
        return mapping.get(field) != null && !mapping.get(field).isBlank();
    }
}
