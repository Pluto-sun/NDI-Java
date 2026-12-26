package com.pluto.ndi.formal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.formal.mapper.FormalMergeMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

class FormalSnapshotArchitectureTest {
    private static final String TABLE = "formal_merge_snapshot";

    @Test void migrationNeedsNoTrigger() throws Exception {
        var ddl = Files.readString(Path.of("src/main/resources/db/migration/V1__baseline.sql"));
        assertTrue(ddl.contains("CREATE TABLE `formal_merge_snapshot`"));
        assertFalse(ddl.toLowerCase(Locale.ROOT).matches("(?s).*\\bcreate\\s+trigger\\b.*"));
    }

    @Test void onlyMergeWriterAndHistoryQueriesMayReferenceSnapshots() throws Exception {
        var root = Path.of("src/main/java");
        var mapper = root.resolve("com/pluto/ndi/formal/mapper");
        try (var files = Files.walk(root)) {
            for (var file : files.filter(p -> p.toString().endsWith(".java")).toList()) {
                var source = Files.readString(file).toLowerCase(Locale.ROOT);
                // Hibernate can derive this table name from an entity without an explicit @Table.
                assertFalse(source.matches("(?s).*\\bclass\\s+formalmergesnapshot\\b.*"), file.toString());
                if (!source.contains(TABLE)) continue;
                if (file.equals(mapper.resolve("FormalMergeMapper.java"))) {
                    assertEquals(source.indexOf(TABLE), source.lastIndexOf(TABLE), "Only one snapshot insert");
                } else {
                    assertEquals(mapper.resolve("FormalHistoryMapper.java"), file);
                    for (var sql : source.split("\"")) {
                        if (sql.contains(TABLE)) {
                            assertTrue(sql.stripLeading().startsWith("select "), sql);
                            assertFalse(sql.matches("(?s).*(;|\\b(update|delete|replace|insert|truncate)\\b).*"), sql);
                        }
                    }
                }
            }
        }
    }

    @Test void snapshotIssuesOnePlainInsertWithBoundImages() {
        var jdbc = mock(NamedParameterJdbcTemplate.class);
        when(jdbc.update(anyString(), anyMap())).thenReturn(1);
        var id = UUID.randomUUID();
        new FormalMergeMapper(jdbc, new ObjectMapper()).snapshot(id, Map.of("v", 1), Map.of("v", 2));
        var statement = ArgumentCaptor.forClass(String.class);
        verify(jdbc).update(statement.capture(), eq(Map.of(
                "id", id.toString(), "before", "{\"v\":1}", "after", "{\"v\":2}")));
        verifyNoMoreInteractions(jdbc);
        var sql = statement.getValue().strip().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        assertTrue(sql.startsWith("insert into formal_merge_snapshot(merge_id,before_json,after_json,metadata_json) select "), sql);
        assertFalse(sql.matches(".*(;|\\b(update|delete|replace|ignore|duplicate|truncate)\\b).*"), sql);
    }
}
