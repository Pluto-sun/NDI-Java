package com.pluto.ndi.administration.dto;

import java.util.List;

/** 导入模板字段配置请求体集合。 */
public final class ImportTemplateRequest {
    private ImportTemplateRequest() {}

    public record FieldItem(String fieldKey, Boolean enabled, String customNote, Boolean configuredRequired) {
        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void rejectUnknown(String name, Object value) {
            throw new IllegalArgumentException("只允许修改导入模板的可配置属性");
        }

        public FieldItem(String fieldKey, Boolean enabled, String customNote) {
            this(fieldKey, enabled, customNote, null);
        }
    }

    public record Save(List<FieldItem> fields, Long version) {}

    public record Reset(Long version) {}
}
