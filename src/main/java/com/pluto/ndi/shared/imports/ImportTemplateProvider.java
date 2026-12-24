package com.pluto.ndi.shared.imports;

/** 供各业务模块读取管理员配置的生效导入模板。 */
public interface ImportTemplateProvider {
    ImportTemplateConfig activeTemplate(ImportTemplateKey key);
}
