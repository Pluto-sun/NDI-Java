-- V87 正式台账与单条审批。签约万元，累计万元保留元分换算精度。
CREATE TABLE formal_project (
  id BINARY(16) PRIMARY KEY, opportunity_id BINARY(16),
  ref_type VARCHAR(12) NOT NULL, ref_no VARCHAR(100) NOT NULL,
  source_org VARCHAR(200) NOT NULL, source_province VARCHAR(100) NOT NULL,
  province_id BINARY(16) NOT NULL, city_id BINARY(16),
  unified_name VARCHAR(200) NOT NULL, name_locked BOOLEAN NOT NULL DEFAULT FALSE,
  opportunity_name VARCHAR(200), contract_name VARCHAR(200), revenue_name VARCHAR(200), report_name VARCHAR(200),
  customer_name VARCHAR(200), customer_need TEXT, owner_name VARCHAR(100), industry_code VARCHAR(3),
  scenario TEXT, sign_entity VARCHAR(200), sign_date DATE,
  contract_amount DECIMAL(18,2) NOT NULL,
  net5g DECIMAL(18,2) NOT NULL, gewu DECIMAL(18,2) NOT NULL,
  big_data DECIMAL(18,2) NOT NULL, wangwu DECIMAL(18,2) NOT NULL,
  revenue_total DECIMAL(24,6) NOT NULL DEFAULT 0,
  revenue_net5g DECIMAL(24,6) NOT NULL DEFAULT 0, revenue_gewu DECIMAL(24,6) NOT NULL DEFAULT 0,
  revenue_big_data DECIMAL(24,6) NOT NULL DEFAULT 0, revenue_wangwu DECIMAL(24,6) NOT NULL DEFAULT 0,
  revenue_status VARCHAR(16) NOT NULL DEFAULT '未计收', revenue_years JSON,
  completion_rate DECIMAL(30,8) GENERATED ALWAYS AS (revenue_total / NULLIF(net5g+gewu+big_data+wangwu,0)) STORED,
  benchmark BOOLEAN NOT NULL DEFAULT FALSE, version_no BIGINT NOT NULL DEFAULT 0,
  created_by BINARY(16) NOT NULL, created_at DATETIME(6) NOT NULL,
  updated_by BINARY(16) NOT NULL, updated_at DATETIME(6) NOT NULL, deleted_at DATETIME(6),
  active_key TINYINT GENERATED ALWAYS AS (IF(deleted_at IS NULL,1,NULL)) STORED,
  UNIQUE KEY uk_formal_ref (ref_type,ref_no,active_key),
  KEY ix_formal_scope (province_id,city_id,deleted_at), KEY ix_formal_signed (sign_date,deleted_at),
  FOREIGN KEY (opportunity_id) REFERENCES project_project(id),
  FOREIGN KEY (province_id) REFERENCES organization_province(id),
  FOREIGN KEY (city_id) REFERENCES organization_city(id),
  CHECK (ref_type IN ('CONTRACT','BIZ') AND CHAR_LENGTH(TRIM(ref_no))>0),
  CHECK (net5g>=0 AND gewu>=0 AND big_data>=0 AND wangwu>=0
    AND net5g+gewu+big_data+wangwu>0 AND net5g+gewu+big_data+wangwu<=contract_amount)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 审批历史永久保留。单条一行；V88 批次复用同一单头及暂存明细。
CREATE TABLE formal_approval (
  id BINARY(16) PRIMARY KEY, kind VARCHAR(16) NOT NULL, status VARCHAR(16) NOT NULL,
  applicant_id BINARY(16) NOT NULL, submitted_at DATETIME(6) NOT NULL,
  reviewer_id BINARY(16), decided_at DATETIME(6), opinion VARCHAR(2000),
  version_no BIGINT NOT NULL DEFAULT 0,
  KEY ix_formal_inbox (status,submitted_at), KEY ix_formal_mine (applicant_id,submitted_at)
) ENGINE=InnoDB;

CREATE TABLE formal_approval_item (
  approval_id BINARY(16) NOT NULL, row_no INT NOT NULL, action_code VARCHAR(16) NOT NULL,
  project_id BINARY(16), base_version BIGINT, ref_type VARCHAR(12) NOT NULL, ref_no VARCHAR(100) NOT NULL,
  before_json JSON, after_json JSON, released_at DATETIME(6),
  pending_key TINYINT GENERATED ALWAYS AS (IF(released_at IS NULL,1,NULL)) STORED,
  PRIMARY KEY (approval_id,row_no), FOREIGN KEY (approval_id) REFERENCES formal_approval(id),
  FOREIGN KEY (project_id) REFERENCES formal_project(id),
  UNIQUE KEY uk_pending_target (project_id,pending_key),
  UNIQUE KEY uk_pending_ref (ref_type,ref_no,pending_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Default and effective authorizations are independent. Preserve opportunity revocations.
INSERT INTO identity_role_permission_default
SELECT role_code, REPLACE(permission_key,'opportunities:', 'projects:')
FROM identity_role_permission_default WHERE permission_key LIKE 'opportunities:%';

INSERT INTO identity_role_permission_grant
SELECT g.role_code, REPLACE(g.permission_key,'opportunities:', 'projects:'), NULL
FROM identity_role_permission_grant g
JOIN identity_role_permission_grant v ON v.role_code=g.role_code
    AND v.permission_key='opportunities:view' AND v.deleted_at IS NULL
WHERE g.permission_key LIKE 'opportunities:%' AND g.deleted_at IS NULL;

INSERT INTO identity_role_permission_default
SELECT DISTINCT role_code, 'approval.formal_project:initiate'
FROM identity_role_permission_default
WHERE role_code NOT IN ('SYSTEM_ADMIN','GROUP_REVIEWER')
  AND permission_key IN ('projects:create','projects:edit','projects:import','projects:delete');

INSERT INTO identity_role_permission_default
VALUES ('SYSTEM_ADMIN','approval.formal_project:approve'),('GROUP_REVIEWER','approval.formal_project:approve');

INSERT INTO identity_role_permission_grant
SELECT DISTINCT g.role_code, 'approval.formal_project:initiate', NULL
FROM identity_role_permission_grant g
JOIN identity_role_permission_grant v ON v.role_code=g.role_code
    AND v.permission_key='approvals:view' AND v.deleted_at IS NULL
WHERE g.role_code NOT IN ('SYSTEM_ADMIN','GROUP_REVIEWER')
  AND g.permission_key IN ('projects:create','projects:edit','projects:import','projects:delete')
  AND g.deleted_at IS NULL;

INSERT INTO identity_role_permission_grant
SELECT role_code, 'approval.formal_project:approve', NULL FROM identity_role_permission_grant
WHERE role_code IN ('SYSTEM_ADMIN','GROUP_REVIEWER') AND permission_key='approvals:view' AND deleted_at IS NULL;
