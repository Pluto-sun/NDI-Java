CREATE TABLE import_template_configuration (
    template_key VARCHAR(48) NOT NULL,
    fields_json JSON NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    updated_by BINARY(16) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (template_key),
    CONSTRAINT ck_import_template_configuration_fields_array CHECK (JSON_TYPE(fields_json) = 'ARRAY')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
