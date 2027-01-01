package com.pluto.ndi.shared.filter;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import java.util.List;

/** 排序白名单每次执行时重新读取，配置撤销后旧链接自动回到默认。 */
@Service
public class ListSorting {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    public ListSorting(JdbcTemplate jdbc, ObjectMapper json) { this.jdbc = jdbc; this.json = json; }
    public String expression(String list, String field, String direction) {
        if ("AGENTS_LIVE".equals(list) && LiveAgentFields.retired(field)) return null;
        if (field == null || field.isBlank()) {
            if (direction != null && !direction.isBlank()) {
                throw ListFilters.invalid();
            }
            return null;
        }
        if (direction == null || !List.of("ASC", "DESC").contains(direction)) {
            throw ListFilters.invalid();
        }
        var expression = ListSortFields.fields(list).get(field);
        if (expression == null) {
            if (ListSortFields.unsortableFields(list).contains(field)) {
                return null;
            }
            throw ListFilters.invalid();
        }
        var stored = jdbc.query("SELECT sortable_fields FROM list_column_configuration WHERE list_id=?",
                (rs, row) -> rs.getString(1) == null ? "[]" : rs.getString(1), list);
        try {
            var allowed = stored.isEmpty() ? List.<String>of()
                    : json.readValue(stored.getFirst(), new TypeReference<List<String>>() {});
            return allowed.contains(field) ? expression : null;
        } catch (java.io.IOException failure) {
            throw new IllegalStateException("排序配置无法读取", failure);
        }
    }
    public String sql(String list, String field, String direction, String fallback, String id) {
        var expression = expression(list, field, direction);
        return expression == null ? fallback : "(" + expression + " IS NULL) ASC," + expression + " " + direction + "," + id + " ASC";
    }
}
