-- V90 标杆沿用两主表及 system_audit_event。映射每个产品名或别名单独一行，停用仍占名。
CREATE TABLE digital_product_mapping (
  id BINARY(16) PRIMARY KEY, product_name VARCHAR(200) NOT NULL, target_platform VARCHAR(32) NOT NULL,
  enabled BOOLEAN NOT NULL, remark VARCHAR(500), version_no BIGINT NOT NULL DEFAULT 0,
  created_by BINARY(16) NOT NULL, created_at DATETIME(6) NOT NULL,
  updated_by BINARY(16) NOT NULL, updated_at DATETIME(6) NOT NULL, deleted_at DATETIME(6),
  active_key TINYINT GENERATED ALWAYS AS (IF(deleted_at IS NULL,1,NULL)) STORED,
  UNIQUE KEY uk_mapping_name (product_name,active_key),
  CHECK (target_platform IN ('格物工业互联网平台','工业大数据平台'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO identity_role_permission_default(role_code, permission_key) VALUES
    ('SYSTEM_ADMIN','benchmarks:view'),
    ('SYSTEM_ADMIN','benchmarks:edit'),
    ('SYSTEM_ADMIN','digital_mappings:view'),
    ('SYSTEM_ADMIN','digital_mappings:create'),
    ('SYSTEM_ADMIN','digital_mappings:edit'),
    ('SYSTEM_ADMIN','digital_mappings:delete'),
    ('GROUP_REVIEWER','benchmarks:view'),
    ('GROUP_REVIEWER','benchmarks:edit'),
    ('GROUP_REVIEWER','digital_mappings:view'),
    ('GROUP_REVIEWER','digital_mappings:create'),
    ('GROUP_REVIEWER','digital_mappings:edit'),
    ('GROUP_REVIEWER','digital_mappings:delete');

INSERT INTO identity_role_permission_grant(role_code, permission_key, deleted_at)
SELECT role_code, permission_key, NULL FROM identity_role_permission_default
WHERE role_code IN ('SYSTEM_ADMIN','GROUP_REVIEWER')
  AND permission_key IN ('benchmarks:view','benchmarks:edit','digital_mappings:view',
                         'digital_mappings:create','digital_mappings:edit','digital_mappings:delete');
