-- V88 上传预检草稿。确认锁行，结果绑定原请求以便重试，审批明细不依赖草稿生命周期。
CREATE TABLE formal_import_preview (
  id BINARY(16) PRIMARY KEY, actor_id BINARY(16) NOT NULL, version_no BIGINT NOT NULL DEFAULT 0,
  rows_json JSON NOT NULL, result_json JSON, expires_at DATETIME(6) NOT NULL,
  created_at DATETIME(6) NOT NULL, deleted_at DATETIME(6), KEY ix_preview_expiry (expires_at)
) ENGINE=InnoDB;
