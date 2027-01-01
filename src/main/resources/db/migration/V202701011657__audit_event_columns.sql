-- A 仅尾部追加。旧写入继续显式列名，不回填、不改历史 JSON、不建触发器。
ALTER TABLE system_audit_event
    ADD COLUMN module VARCHAR(48) NULL,
    ADD COLUMN action_type VARCHAR(48) NULL,
    ADD COLUMN result VARCHAR(16) NULL,
    ADD COLUMN summary VARCHAR(512) NULL,
    ADD COLUMN target_label VARCHAR(256) NULL,
    ADD COLUMN client_ip VARCHAR(45) NULL,
    ADD COLUMN actor_name_snapshot VARCHAR(128) NULL,
    ADD COLUMN actor_login_snapshot VARCHAR(100) NULL,
    ADD COLUMN actor_roles_snapshot VARCHAR(1024) NULL,
    ADD COLUMN request_id VARCHAR(128) NULL,
    ALGORITHM=INSTANT;
