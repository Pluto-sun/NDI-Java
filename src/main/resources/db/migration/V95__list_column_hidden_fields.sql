ALTER TABLE list_column_configuration
    ADD COLUMN hidden_fields JSON NULL,
    ADD CONSTRAINT ck_list_column_configuration_hidden_array CHECK (hidden_fields IS NULL OR JSON_TYPE(hidden_fields) = 'ARRAY');
