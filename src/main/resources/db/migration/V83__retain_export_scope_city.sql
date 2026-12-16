ALTER TABLE project_export_task
    ADD COLUMN scope_additional_city_province BINARY(16) NULL,
    ADD COLUMN scope_additional_city BINARY(16) NULL;
