-- 角色权限配置 | MySQL 8.4 增量迁移契约。
-- 迁移位于 src/main/resources/db/migration/，当前最高 V79。
-- 拟用 V80__create_identity_role_permissions.sql，开发前重查最高版本，
-- 采用下一个未占用整数。已合入版本只追加新迁移。DDL、identity、permission 均属高危。
-- 在开放 API 前完成 DDL 和默认数据初始化。生产升级测试从上一版本真实存量结构迁移。
-- AccountRole 是角色目录，role_code 采用开放字符串，更新角色目录时同步追加基线和配置头。
-- 用户绑定仍由 identity_user_role 管理。权限配置无角色创建、删除入口。

CREATE TABLE identity_role_permission_config (
    role_code VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    updated_at DATETIME(6) NOT NULL,
    updated_by BINARY(16) NULL,
    PRIMARY KEY (role_code),
    CONSTRAINT ck_identity_role_permission_version CHECK (version BETWEEN 1 AND 9007199254740991)
);

CREATE TABLE identity_role_permission_default (
    role_code VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    permission_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    PRIMARY KEY (role_code, permission_key),
    CONSTRAINT fk_identity_role_permission_default_config
        FOREIGN KEY (role_code) REFERENCES identity_role_permission_config (role_code)
);

CREATE TABLE identity_role_permission_grant (
    role_code VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    permission_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    deleted_at DATETIME(6) NULL,
    PRIMARY KEY (role_code, permission_key),
    CONSTRAINT fk_identity_role_permission_grant_config
        FOREIGN KEY (role_code) REFERENCES identity_role_permission_config (role_code)
);

-- 每个角色都有配置头，包括空授权角色。默认表由版本化迁移维护，管理员不可写。
-- 有效授予只读 deleted_at IS NULL。新增或恢复授权复用同一对键，撤销只更新 deleted_at。
-- 复合主键将整对键限定为一行，因此无需通过 active_key 为历史行避让唯一索引。
-- 角色配置记录跨撤销保留，历史由 system_audit_event 表达。
-- 初始 config.version=1，updated_by=NULL 对外显示“系统初始化”。
-- reset 只读取目标角色的默认集合。普通 PUT/reset 均锁定目标 config 行，锁内比较 version。
-- 版本正确时在同一事务内写入授权差集、递增版本、写更新时间和操作者、调用 AuditWriter。
-- 同版本的多个提交只有一个成功。同值提交也推进版本并审计。审计失败整笔回滚。
-- 审计 resource_type=ROLE_PERMISSION_CONFIG，resource_id=NULL，详情含 roleCode、
-- beforeVersion、afterVersion、addedKeys、removedKeys。事件为 SAVED 或 RESET。
-- 列表以一致性快照读取头和有效授权，始终返回同版本的集合和更新时间。

-- 仅为展示持久化 SESSION 登录时的授权并集。NULL 仅指升级前的旧会话，[] 表示有效空授权。
-- 旧会话首次 me 校验未过期、未撤销及账户状态后，在会话行内用条件更新初始化并返回获胜快照。
-- 不限于进程缓存，服务重启保留登录快照。请求实时授权仅查询当前角色和 grant。
ALTER TABLE identity_user_session
    ADD COLUMN permission_snapshot JSON NULL,
    ADD CONSTRAINT ck_identity_session_permission_snapshot
        CHECK (permission_snapshot IS NULL OR JSON_TYPE(permission_snapshot) = 'ARRAY');

-- 导出任务保存授予导出动作的范围，兼容旧任务 NULL。
-- 多角色叠加时，额外地市范围与省份集合同时保存，下载前按当前授权核对。
ALTER TABLE project_export_task
    ADD COLUMN scope_additional_city_province BINARY(16) NULL,
    ADD COLUMN scope_additional_city BINARY(16) NULL;

-- 两项升级例外经负责人确认：评审草稿和设备明细非管理员的默认删除权收回。
-- 设备没有复合业务唯一键，保留 id 主键，存量 NULL 表示有效；按父项和有效状态访问。
ALTER TABLE capability_gewu_device
    ADD COLUMN deleted_at DATETIME(6) NULL,
    ADD INDEX ix_gewu_device_active_month (deployment_id, deleted_at, metric_month, id);

-- GewuDeviceMapper.delete 改为按 id/父项/版本锁内标记，沿用版本推进、审计和附件清理。
-- GewuDeviceMapper 与 GewuDeviceLedgerService 的详情、列表、导出、汇总及子附件入口均排除已删设备。
-- 评审草稿沿用 V72 的 deleted_at 和有效唯一键，保留 DRAFT 状态检查。
-- 软删不回填掉升级前已物理删除的设备。已有业务记录只在用户发起合法删除后更新。

-- 初始矩阵按一份迁移基线写入。迁移完成才开放权限 API。
-- 角色定义和组织 Scope 见 AccountRole。角色目录无对应配置头视为部署错误。
-- 读/导出：IdentityPermissionService.findReadableProjectScope 与各域 scope/read，评审另用 AgentReviewAccess.hasAccess。
-- 驾驶舱与消息沿用当前已启用角色入口，具体数据与消息归属仍受原查询约束。
-- 项目写入：IdentityPermissionService.canCreateProject、hasProjectCollaborationScope、canUseProjectImport，保留档案更新与协作区别。
-- 计收：RevenueAccessService.create、RevenueSourceService.allowed、RevenueService.directRecognition。
-- 计收发起含接口人认定/认定导入，以及具备来源信息修改资格的省市角色；按子流程区分资格。
-- 排产：ProductionAccessService 的 writers。设备：GewuDeviceService.canMaintain、GewuDeviceLedgerService.writable。
-- 格物/万悟三台账：GewuDeploymentService.requireScope 与 IntelligenceService.scope、各导入服务。
-- 评审：AgentReviewAccess.application/importAccess/reviewers、AgentReviewService.editable/reviewable。
-- 项目审批：IdentityPermissionService.canInitiateMajorChange、canAdvanceProjectStage、findApprovalScope。
-- 计收审批：RevenueService.recognize/decide、RevenueSourceService.update/approve。
-- 默认删除统一 SYSTEM_ADMIN，保留域状态、组织及待审约束。未列条目默认为未授予。

INSERT INTO identity_role_permission_config (role_code, version, updated_at, updated_by)
VALUES
    ('SYSTEM_ADMIN', 1, UTC_TIMESTAMP(6), NULL),
    ('GROUP_REVIEWER', 1, UTC_TIMESTAMP(6), NULL),
    ('DS_TECH', 1, UTC_TIMESTAMP(6), NULL),
    ('DS_INTELLIGENCE', 1, UTC_TIMESTAMP(6), NULL),
    ('GD_DPASS', 1, UTC_TIMESTAMP(6), NULL),
    ('INTERFACE_REVIEWER', 1, UTC_TIMESTAMP(6), NULL),
    ('PROVINCE_REPORTER', 1, UTC_TIMESTAMP(6), NULL),
    ('PROVINCE_DIGITAL_LEADER', 1, UTC_TIMESTAMP(6), NULL),
    ('PROVINCE_INTELLIGENT_LEADER', 1, UTC_TIMESTAMP(6), NULL),
    ('CITY_REPORTER', 1, UTC_TIMESTAMP(6), NULL);

INSERT INTO identity_role_permission_default (role_code, permission_key)
WITH grant_bundles (role_codes, permission_keys) AS (
    SELECT NULL,
        JSON_ARRAY('projects:view', 'projects:export')
    UNION ALL SELECT NULL,
        JSON_ARRAY('revenue:view', 'revenue:export')
    UNION ALL SELECT NULL,
        JSON_ARRAY('production:view', 'production:export')
    UNION ALL SELECT NULL,
        JSON_ARRAY('capability.gewu:view', 'capability.gewu:export')
    UNION ALL SELECT NULL,
        JSON_ARRAY('capability.gewu_devices:view', 'capability.gewu_devices:export')
    UNION ALL SELECT NULL,
        JSON_ARRAY('capability.wangwu:view', 'capability.wangwu:export')
    UNION ALL SELECT NULL,
        JSON_ARRAY('capability.agents_live:view', 'capability.agents_live:export')
    UNION ALL SELECT NULL,
        JSON_ARRAY('capability.agents_development:view', 'capability.agents_development:export')
    UNION ALL SELECT NULL,
        JSON_ARRAY('cockpit.projects:view', 'cockpit.revenue:view', 'cockpit.scheduling:view', 'cockpit.gewu:view', 'cockpit.wangwu:view', 'approvals:view', 'notifications:view')
    UNION ALL SELECT JSON_ARRAY('GROUP_REVIEWER', 'DS_TECH', 'INTERFACE_REVIEWER', 'PROVINCE_REPORTER', 'PROVINCE_DIGITAL_LEADER', 'PROVINCE_INTELLIGENT_LEADER', 'CITY_REPORTER'),
        JSON_ARRAY('projects:create')
    UNION ALL SELECT JSON_ARRAY('INTERFACE_REVIEWER', 'PROVINCE_REPORTER', 'PROVINCE_DIGITAL_LEADER', 'PROVINCE_INTELLIGENT_LEADER', 'CITY_REPORTER'),
        JSON_ARRAY('projects:edit')
    UNION ALL SELECT JSON_ARRAY('SYSTEM_ADMIN', 'GROUP_REVIEWER', 'DS_TECH', 'INTERFACE_REVIEWER', 'PROVINCE_REPORTER', 'PROVINCE_DIGITAL_LEADER', 'PROVINCE_INTELLIGENT_LEADER', 'CITY_REPORTER'),
        JSON_ARRAY('projects:import')
    UNION ALL SELECT JSON_ARRAY('SYSTEM_ADMIN', 'GROUP_REVIEWER', 'DS_TECH', 'INTERFACE_REVIEWER'),
        JSON_ARRAY('revenue:create', 'revenue:import')
    UNION ALL SELECT JSON_ARRAY('SYSTEM_ADMIN', 'GROUP_REVIEWER', 'INTERFACE_REVIEWER', 'PROVINCE_REPORTER', 'PROVINCE_DIGITAL_LEADER', 'PROVINCE_INTELLIGENT_LEADER', 'CITY_REPORTER'),
        JSON_ARRAY('revenue:edit')
    UNION ALL SELECT JSON_ARRAY('SYSTEM_ADMIN', 'GROUP_REVIEWER'),
        JSON_ARRAY('revenue:direct_recognize')
    UNION ALL SELECT JSON_ARRAY('SYSTEM_ADMIN', 'GROUP_REVIEWER', 'DS_TECH', 'INTERFACE_REVIEWER', 'PROVINCE_REPORTER', 'PROVINCE_DIGITAL_LEADER', 'PROVINCE_INTELLIGENT_LEADER', 'CITY_REPORTER'),
        JSON_ARRAY('production:create', 'production:edit', 'production:import')
    UNION ALL SELECT NULL,
        JSON_ARRAY('capability.gewu:create', 'capability.gewu:edit', 'capability.gewu:import')
    UNION ALL SELECT NULL,
        JSON_ARRAY('capability.wangwu:create', 'capability.wangwu:edit', 'capability.wangwu:import')
    UNION ALL SELECT NULL,
        JSON_ARRAY('capability.agents_live:create', 'capability.agents_live:edit', 'capability.agents_live:import')
    UNION ALL SELECT NULL,
        JSON_ARRAY('capability.agents_development:create', 'capability.agents_development:edit', 'capability.agents_development:import')
    UNION ALL SELECT JSON_ARRAY('SYSTEM_ADMIN', 'GROUP_REVIEWER', 'INTERFACE_REVIEWER', 'PROVINCE_REPORTER', 'PROVINCE_DIGITAL_LEADER', 'PROVINCE_INTELLIGENT_LEADER', 'CITY_REPORTER'),
        JSON_ARRAY('capability.gewu_devices:edit', 'capability.gewu_devices:import')
    UNION ALL SELECT JSON_ARRAY('SYSTEM_ADMIN', 'DS_INTELLIGENCE', 'INTERFACE_REVIEWER', 'PROVINCE_REPORTER', 'PROVINCE_DIGITAL_LEADER', 'PROVINCE_INTELLIGENT_LEADER'),
        JSON_ARRAY('capability.agent_reviews:view', 'capability.agent_reviews:export')
    UNION ALL SELECT JSON_ARRAY('INTERFACE_REVIEWER'),
        JSON_ARRAY('capability.agent_reviews:create', 'capability.agent_reviews:edit')
    UNION ALL SELECT JSON_ARRAY('SYSTEM_ADMIN', 'INTERFACE_REVIEWER'),
        JSON_ARRAY('capability.agent_reviews:import')
    UNION ALL SELECT JSON_ARRAY('PROVINCE_REPORTER', 'PROVINCE_DIGITAL_LEADER', 'PROVINCE_INTELLIGENT_LEADER', 'CITY_REPORTER'),
        JSON_ARRAY('approval.project_stage:initiate')
    UNION ALL SELECT JSON_ARRAY('INTERFACE_REVIEWER'),
        JSON_ARRAY('approval.project_stage:approve')
    UNION ALL SELECT JSON_ARRAY('CITY_REPORTER'),
        JSON_ARRAY('approval.project_city_change:initiate')
    UNION ALL SELECT JSON_ARRAY('PROVINCE_REPORTER', 'PROVINCE_DIGITAL_LEADER', 'PROVINCE_INTELLIGENT_LEADER'),
        JSON_ARRAY('approval.project_city_change:approve')
    UNION ALL SELECT JSON_ARRAY('PROVINCE_REPORTER', 'PROVINCE_DIGITAL_LEADER', 'PROVINCE_INTELLIGENT_LEADER'),
        JSON_ARRAY('approval.project_province_change:initiate')
    UNION ALL SELECT JSON_ARRAY('INTERFACE_REVIEWER'),
        JSON_ARRAY('approval.project_province_change:approve')
    UNION ALL SELECT JSON_ARRAY('INTERFACE_REVIEWER', 'PROVINCE_REPORTER', 'PROVINCE_DIGITAL_LEADER', 'PROVINCE_INTELLIGENT_LEADER', 'CITY_REPORTER'),
        JSON_ARRAY('approval.revenue_recognition:initiate')
    UNION ALL SELECT JSON_ARRAY('GROUP_REVIEWER'),
        JSON_ARRAY('approval.revenue_recognition:approve')
    UNION ALL SELECT JSON_ARRAY('INTERFACE_REVIEWER'),
        JSON_ARRAY('approval.agent_review:initiate')
    UNION ALL SELECT JSON_ARRAY('DS_INTELLIGENCE'),
        JSON_ARRAY('approval.agent_review:approve')
    UNION ALL SELECT JSON_ARRAY('SYSTEM_ADMIN'),
        JSON_ARRAY('projects:delete', 'revenue:delete', 'production:delete', 'capability.gewu:delete', 'capability.gewu_devices:delete', 'capability.wangwu:delete', 'capability.agents_live:delete', 'capability.agents_development:delete', 'capability.agent_reviews:delete')
)
SELECT c.role_code, k.permission_key
FROM identity_role_permission_config c
JOIN grant_bundles b
    ON b.role_codes IS NULL OR JSON_CONTAINS(b.role_codes, JSON_QUOTE(c.role_code))
CROSS JOIN JSON_TABLE(b.permission_keys, '$[*]' COLUMNS (
    permission_key VARCHAR(64) PATH '$'
)) AS k;

INSERT INTO identity_role_permission_grant (role_code, permission_key, deleted_at)
SELECT role_code, permission_key, NULL FROM identity_role_permission_default;
