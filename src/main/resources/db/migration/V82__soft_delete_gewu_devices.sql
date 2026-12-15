ALTER TABLE capability_gewu_device
    ADD COLUMN deleted_at DATETIME(6) NULL,
    ADD INDEX ix_gewu_device_active_month (deployment_id, deleted_at, metric_month, id);
