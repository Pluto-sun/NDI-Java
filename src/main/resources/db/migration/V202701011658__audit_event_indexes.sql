-- B 保留原时间索引（InnoDB 二级索引含主键 id，可反扫）及资源索引。
-- 乱序补跑先核实 A 已完成，两版本同批交付。等值前缀后按时间、id 稳定分页。
ALTER TABLE system_audit_event
    ADD INDEX ix_audit_module_time (module, occurred_at, id),
    ADD INDEX ix_audit_action_time (action_type, occurred_at, id),
    ADD INDEX ix_audit_result_time (result, occurred_at, id),
    ADD INDEX ix_audit_actor_time (actor_id, occurred_at, id),
    ALGORITHM=INPLACE, LOCK=NONE;
