package com.pluto.ndi.administration.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.shared.imports.ImportTemplateKey;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.nio.ByteBuffer;
import java.util.List;
import java.util.UUID;

@Repository
public class ImportTemplateConfigurationMapper {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public ImportTemplateConfigurationMapper(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public record StoredField(String fieldKey, boolean enabled, String customNote, Boolean configuredRequired) {
        public StoredField(String fieldKey, boolean enabled, String customNote) {
            this(fieldKey, enabled, customNote, null);
        }
    }

    public record StoredConfig(List<StoredField> fields, long version) {}

    public StoredConfig read(ImportTemplateKey key) {
        var rows = jdbc.query(
                "SELECT fields_json, version FROM import_template_configuration WHERE template_key = ?",
                (rs, index) -> new StoredConfig(decode(rs.getString(1)), rs.getLong(2)),
                key.name());
        return rows.isEmpty() ? new StoredConfig(List.of(), 0) : rows.getFirst();
    }

    public StoredConfig lock(ImportTemplateKey key) {
        jdbc.update("""
                INSERT INTO import_template_configuration(template_key, fields_json, version)
                VALUES (?, JSON_ARRAY(), 0)
                ON DUPLICATE KEY UPDATE template_key = template_key
                """, key.name());
        var rows = jdbc.query(
                "SELECT fields_json, version FROM import_template_configuration WHERE template_key = ? FOR UPDATE",
                (rs, index) -> new StoredConfig(decode(rs.getString(1)), rs.getLong(2)),
                key.name());
        return rows.isEmpty() ? new StoredConfig(List.of(), 0) : rows.getFirst();
    }

    public void save(ImportTemplateKey key, List<StoredField> fields, UUID actor) {
        try {
            jdbc.update("""
                    UPDATE import_template_configuration
                    SET fields_json = CAST(? AS JSON),
                        version = version + 1,
                        updated_by = ?
                    WHERE template_key = ?
                    """,
                    json.writeValueAsString(fields),
                    toBytes(actor),
                    key.name());
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("导入模板配置无法序列化", failure);
        }
    }

    private List<StoredField> decode(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        try {
            return json.readValue(raw, new TypeReference<List<StoredField>>() {});
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("导入模板配置无法读取", failure);
        }
    }

    private static byte[] toBytes(UUID id) {
        if (id == null) return null;
        var buffer = ByteBuffer.allocate(16);
        buffer.putLong(id.getMostSignificantBits());
        buffer.putLong(id.getLeastSignificantBits());
        return buffer.array();
    }
}
