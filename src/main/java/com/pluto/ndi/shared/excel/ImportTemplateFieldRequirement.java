package com.pluto.ndi.shared.excel;

/** 导入模板字段必填级别及对应三色表头视觉规范。 */
public enum ImportTemplateFieldRequirement {
    REQUIRED("必填"),
    CONDITIONAL("条件必填"),
    OPTIONAL("选填");

    private final String label;

    ImportTemplateFieldRequirement(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }
}
