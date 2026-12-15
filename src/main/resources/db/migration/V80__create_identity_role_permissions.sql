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
