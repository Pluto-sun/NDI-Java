-- 设计增量。实施前复查目标 main 和在途 Flyway 版本，顺延最新号，随后用同一解析器做版本化 Java 回填。
ALTER TABLE formal_project
    ADD COLUMN source_province_id BINARY(16) NULL,
    ADD COLUMN source_city_id BINARY(16) NULL,
    ADD INDEX ix_formal_source_province_active (source_province_id, active_key),
    ADD INDEX ix_formal_source_city_active (source_city_id, active_key);
