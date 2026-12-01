ALTER TABLE list_column_configuration
 ADD COLUMN default_order JSON NULL,
 ADD COLUMN sortable_fields JSON NULL,
 ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
