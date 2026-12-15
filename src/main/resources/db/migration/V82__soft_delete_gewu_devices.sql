-- V80 默认仅 SYSTEM_ADMIN 拥有删除权，收回排产单删、智能体评审草稿及格物设备旧默认删除权。
ALTER TABLE capability_gewu_device
    ADD COLUMN deleted_at DATETIME(6) NULL,
    ADD INDEX ix_gewu_device_active_month (deployment_id, deleted_at, metric_month, id);
