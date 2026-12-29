ALTER TABLE formal_project
    ADD COLUMN source_province_id BINARY(16) NULL,
    ADD COLUMN source_city_id BINARY(16) NULL,
    ADD INDEX ix_formal_source_province_active (source_province_id, active_key),
    ADD INDEX ix_formal_source_city_active (source_city_id, active_key);
