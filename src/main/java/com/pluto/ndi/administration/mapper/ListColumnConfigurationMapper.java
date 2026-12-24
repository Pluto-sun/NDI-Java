package com.pluto.ndi.administration.mapper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.administration.domain.ListColumnCatalog;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public class ListColumnConfigurationMapper {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public ListColumnConfigurationMapper(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public List<String> read(ListColumnCatalog list) {
        return select(list, false);
    }

    public List<String> lock(ListColumnCatalog list) {
        // 首次配置也需要行锁，确保并发写入的审计前值准确。
        jdbc.update("""
                INSERT INTO list_column_configuration(list_id, fixed_fields) VALUES (?, JSON_ARRAY())
                ON DUPLICATE KEY UPDATE list_id = list_id
                """, list.name());
        return select(list, true);
    }

    private List<String> select(ListColumnCatalog list, boolean lock) {
        var rows = jdbc.query("SELECT fixed_fields FROM list_column_configuration WHERE list_id = ?"
                        + (lock ? " FOR UPDATE" : ""),
                (rs, row) -> decode(rs.getString(1)), list.name());
        return rows.isEmpty() ? List.of() : rows.getFirst();
    }

    public void save(ListColumnCatalog list, List<String> fields) {
        try {
            jdbc.update("UPDATE list_column_configuration SET fixed_fields = CAST(? AS JSON) WHERE list_id = ?",
                    json.writeValueAsString(fields), list.name());
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("固定列配置无法序列化", failure);
        }
    }

    public record Settings(List<String> order, List<String> sortable, List<String> hidden, long version) {}

    public Settings settings(ListColumnCatalog list) {
        var values = jdbc.query(
                "SELECT default_order, sortable_fields, hidden_fields, version FROM list_column_configuration WHERE list_id = ?",
                (rs, index) -> new Settings(
                        rs.getString(1) == null ? List.of() : decode(rs.getString(1)),
                        rs.getString(2) == null ? List.of() : decode(rs.getString(2)),
                        rs.getString(3) == null ? List.of() : decode(rs.getString(3)),
                        rs.getLong(4)),
                list.name());
        return values.isEmpty() ? new Settings(List.of(), List.of(), List.of(), 0) : values.getFirst();
    }

    public void settings(ListColumnCatalog list, List<String> order, List<String> sortable, List<String> hidden) {
        try {
            jdbc.update("""
                    UPDATE list_column_configuration
                    SET default_order = CAST(? AS JSON),
                        sortable_fields = CAST(? AS JSON),
                        hidden_fields = CAST(? AS JSON),
                        version = version + 1
                    WHERE list_id = ?
                    """,
                    json.writeValueAsString(order),
                    json.writeValueAsString(sortable),
                    json.writeValueAsString(hidden),
                    list.name());
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("列表配置无法序列化", failure);
        }
    }

    private List<String> decode(String value) {
        try {
            return json.readValue(value, new TypeReference<List<String>>() {});
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("固定列配置无法读取", failure);
        }
    }
}
