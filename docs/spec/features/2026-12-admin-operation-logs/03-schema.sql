-- #52 设计稿。开发时为两个阶段分配各自唯一且递增的 VYYYYMMDDHHMM__<desc>.sql。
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

-- B 保留原时间索引（InnoDB 二级索引含主键 id，可反扫）及资源索引。
-- 乱序补跑先核实 A 已完成，两版本同批交付。等值前缀后按时间、id 稳定分页。
ALTER TABLE system_audit_event
    ADD INDEX ix_audit_module_time (module, occurred_at, id),
    ADD INDEX ix_audit_action_time (action_type, occurred_at, id),
    ADD INDEX ix_audit_result_time (result, occurred_at, id),
    ADD INDEX ix_audit_actor_time (actor_id, occurred_at, id),
    ALGORITHM=INPLACE, LOCK=NONE;

-- MySQL 8.4 两步均需短时元数据锁。预查长事务、行宽与瞬时版本限制，设短会话锁等待。
-- B 扫表，预留临时空间与在线变更日志，低峰监控写延迟和复制积压，禁止降级 COPY。
-- DDL 分步提交，失败核实实际列、索引和 Flyway 状态后处理；应用回退保留扩展及数据。
-- 历史映射、模糊匹配可能扫描，隔离库以 EXPLAIN ANALYZE 验证默认时间窗及清空后成本。
