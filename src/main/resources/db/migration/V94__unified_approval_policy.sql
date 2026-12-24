CREATE TABLE approval_policy_config (
    id TINYINT NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    updated_at DATETIME(6) NOT NULL,
    updated_by BINARY(16) NULL,
    PRIMARY KEY (id),
    CONSTRAINT ck_approval_policy_config_singleton CHECK (id = 1),
    CONSTRAINT ck_approval_policy_config_version CHECK (version BETWEEN 1 AND 9007199254740991)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE approval_policy_rule (
    operation_type VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    initiator_role_code VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    mode VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    target_type VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NULL,
    PRIMARY KEY (operation_type, initiator_role_code),
    CONSTRAINT ck_approval_policy_rule_mode CHECK (mode IN ('EXEMPT', 'REQUIRED')),
    CONSTRAINT ck_approval_policy_rule_target_type CHECK (
        (mode = 'EXEMPT' AND target_type IS NULL)
        OR (mode = 'REQUIRED' AND target_type IN ('ROLE', 'ACCOUNT'))
    )
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE approval_policy_target (
    id BINARY(16) NOT NULL,
    operation_type VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    initiator_role_code VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    target_type VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    target_role_code VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    target_account_id BINARY(16) NULL,
    PRIMARY KEY (id),
    KEY idx_approval_policy_target_rule (operation_type, initiator_role_code),
    KEY idx_approval_policy_target_account (target_account_id),
    CONSTRAINT fk_approval_policy_target_rule
        FOREIGN KEY (operation_type, initiator_role_code)
        REFERENCES approval_policy_rule (operation_type, initiator_role_code)
        ON DELETE CASCADE,
    CONSTRAINT fk_approval_policy_target_account
        FOREIGN KEY (target_account_id)
        REFERENCES identity_user_account (id),
    CONSTRAINT ck_approval_policy_target_payload CHECK (
        (target_type = 'ROLE' AND target_role_code IS NOT NULL AND target_account_id IS NULL)
        OR (target_type = 'ACCOUNT' AND target_account_id IS NOT NULL AND target_role_code IS NULL)
    )
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

ALTER TABLE project_approval_request
    ADD COLUMN approver_policy_json JSON NULL;

ALTER TABLE revenue_recognition_request
    ADD COLUMN approver_policy_json JSON NULL;

ALTER TABLE capability_agent_review
    ADD COLUMN approver_policy_json JSON NULL;

ALTER TABLE formal_approval
    ADD COLUMN approver_policy_json JSON NULL;

INSERT INTO approval_policy_config (id, version, updated_at, updated_by)
VALUES (1, 1, UTC_TIMESTAMP(6), NULL);

INSERT INTO approval_policy_rule (operation_type, initiator_role_code, mode, target_type)
WITH operations (operation_type) AS (
    SELECT 'PROJECT_STAGE'
    UNION ALL SELECT 'PROJECT_CITY_CHANGE'
    UNION ALL SELECT 'PROJECT_PROVINCE_CHANGE'
    UNION ALL SELECT 'REVENUE_RECOGNITION'
    UNION ALL SELECT 'AGENT_REVIEW'
    UNION ALL SELECT 'FORMAL_PROJECT'
),
roles (role_code) AS (
    SELECT 'SYSTEM_ADMIN'
    UNION ALL SELECT 'GROUP_REVIEWER'
    UNION ALL SELECT 'DS_TECH'
    UNION ALL SELECT 'DS_INTELLIGENCE'
    UNION ALL SELECT 'GD_DPASS'
    UNION ALL SELECT 'INTERFACE_REVIEWER'
    UNION ALL SELECT 'PROVINCE_REPORTER'
    UNION ALL SELECT 'PROVINCE_DIGITAL_LEADER'
    UNION ALL SELECT 'PROVINCE_INTELLIGENT_LEADER'
    UNION ALL SELECT 'CITY_REPORTER'
)
SELECT
    o.operation_type,
    r.role_code,
    CASE
        WHEN r.role_code = 'SYSTEM_ADMIN' THEN 'EXEMPT'
        WHEN o.operation_type = 'FORMAL_PROJECT' AND r.role_code = 'GROUP_REVIEWER' THEN 'EXEMPT'
        WHEN o.operation_type = 'REVENUE_RECOGNITION' AND EXISTS (
            SELECT 1 FROM identity_role_permission_grant g
            WHERE g.role_code = r.role_code
              AND g.permission_key = 'revenue:direct_recognize'
              AND g.deleted_at IS NULL
        ) THEN 'EXEMPT'
        ELSE 'REQUIRED'
    END AS mode,
    CASE
        WHEN r.role_code = 'SYSTEM_ADMIN' THEN NULL
        WHEN o.operation_type = 'FORMAL_PROJECT' AND r.role_code = 'GROUP_REVIEWER' THEN NULL
        WHEN o.operation_type = 'REVENUE_RECOGNITION' AND EXISTS (
            SELECT 1 FROM identity_role_permission_grant g
            WHERE g.role_code = r.role_code
              AND g.permission_key = 'revenue:direct_recognize'
              AND g.deleted_at IS NULL
        ) THEN NULL
        ELSE 'ROLE'
    END AS target_type
FROM operations o
CROSS JOIN roles r;

INSERT INTO approval_policy_target (id, operation_type, initiator_role_code, target_type, target_role_code, target_account_id)
WITH op_approve_keys (operation_type, approve_key) AS (
    SELECT 'PROJECT_STAGE', 'approval.project_stage:approve'
    UNION ALL SELECT 'PROJECT_CITY_CHANGE', 'approval.project_city_change:approve'
    UNION ALL SELECT 'PROJECT_PROVINCE_CHANGE', 'approval.project_province_change:approve'
    UNION ALL SELECT 'REVENUE_RECOGNITION', 'approval.revenue_recognition:approve'
    UNION ALL SELECT 'AGENT_REVIEW', 'approval.agent_review:approve'
    UNION ALL SELECT 'FORMAL_PROJECT', 'approval.formal_project:approve'
)
SELECT
    UUID_TO_BIN(UUID()),
    r.operation_type,
    r.initiator_role_code,
    'ROLE',
    g.role_code,
    NULL
FROM approval_policy_rule r
JOIN op_approve_keys k ON k.operation_type = r.operation_type
JOIN identity_role_permission_grant g
    ON g.permission_key = k.approve_key
   AND g.deleted_at IS NULL
WHERE r.mode = 'REQUIRED'
  AND r.target_type = 'ROLE';

INSERT INTO approval_policy_target (id, operation_type, initiator_role_code, target_type, target_role_code, target_account_id)
SELECT
    UUID_TO_BIN(UUID()),
    r.operation_type,
    r.initiator_role_code,
    'ROLE',
    'SYSTEM_ADMIN',
    NULL
FROM approval_policy_rule r
WHERE r.mode = 'REQUIRED'
  AND r.target_type = 'ROLE'
  AND NOT EXISTS (
      SELECT 1 FROM approval_policy_target t
      WHERE t.operation_type = r.operation_type
        AND t.initiator_role_code = r.initiator_role_code
  );

DELETE FROM identity_role_permission_grant
WHERE permission_key IN (
    'approval.project_stage:initiate',
    'approval.project_stage:approve',
    'approval.project_city_change:initiate',
    'approval.project_city_change:approve',
    'approval.project_province_change:initiate',
    'approval.project_province_change:approve',
    'approval.revenue_recognition:initiate',
    'approval.revenue_recognition:approve',
    'approval.agent_review:initiate',
    'approval.agent_review:approve',
    'approval.formal_project:initiate',
    'approval.formal_project:approve',
    'revenue:direct_recognize'
);

DELETE FROM identity_role_permission_default
WHERE permission_key IN (
    'approval.project_stage:initiate',
    'approval.project_stage:approve',
    'approval.project_city_change:initiate',
    'approval.project_city_change:approve',
    'approval.project_province_change:initiate',
    'approval.project_province_change:approve',
    'approval.revenue_recognition:initiate',
    'approval.revenue_recognition:approve',
    'approval.agent_review:initiate',
    'approval.agent_review:approve',
    'approval.formal_project:initiate',
    'approval.formal_project:approve',
    'revenue:direct_recognize'
);
