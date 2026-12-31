package com.pluto.ndi.projects.dto;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.pluto.ndi.projects.controller.ProjectExportRequest;
import com.pluto.ndi.shared.excel.ExportFormat;
import jakarta.validation.Valid;
import java.io.IOException;

/** 仅导出请求严格检查重复键和显式 null，原筛选与选列仍交给既有请求对象校验。 */
@JsonDeserialize(using = ProjectExportSubmission.Reader.class)
public record ProjectExportSubmission(@Valid ProjectExportRequest request, ExportFormat format) {
    public static final class Reader extends JsonDeserializer<ProjectExportSubmission> {
        @Override
        public ProjectExportSubmission deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            var mapper = (ObjectMapper) parser.getCodec();
            ObjectNode body = mapper.readerFor(ObjectNode.class)
                    .with(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY).readValue(parser);
            var raw = body.remove("format");
            var format = raw == null ? ExportFormat.CSV : ExportFormat.parse(raw.textValue());
            var fields = body.has("fields") ? body.get("fields") : body.get("selectedFields");
            if ((body.has("fields") && body.has("selectedFields")) || (fields != null && !fields.isArray())) {
                return context.reportInputMismatch(ProjectExportSubmission.class, "导出字段无效");
            }
            return new ProjectExportSubmission(mapper.treeToValue(body, ProjectExportRequest.class), format);
        }
    }
}
