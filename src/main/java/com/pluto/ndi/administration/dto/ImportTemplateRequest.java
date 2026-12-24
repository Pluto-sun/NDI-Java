package com.pluto.ndi.administration.dto;

import java.util.List;

/** 导入模板字段配置请求体集合。 */
public final class ImportTemplateRequest {
    private ImportTemplateRequest() {}

    public record FieldItem(String fieldKey, Boolean enabled, String customNote) {}

    public record Save(List<FieldItem> fields, Long version) {}

    public record Reset(Long version) {}
}
