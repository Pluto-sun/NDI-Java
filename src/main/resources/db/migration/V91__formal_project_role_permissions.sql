-- Reset uses defaults. Live grants are independent and may contain explicit revocations.
INSERT INTO identity_role_permission_default (role_code, permission_key) VALUES
    ('GROUP_REVIEWER', 'projects:edit'),
    ('GROUP_REVIEWER', 'projects:delete'),
    ('SYSTEM_ADMIN', 'projects:create'),
    ('SYSTEM_ADMIN', 'projects:edit')
ON DUPLICATE KEY UPDATE permission_key = identity_role_permission_default.permission_key;

-- V86 renamed legacy grants (including tombstones). V87 copied active rows only.
-- Never reactivate a formal grant or infer access when the role lacks formal view.
CREATE TEMPORARY TABLE v91_formal_additions AS
SELECT d.role_code, d.permission_key
FROM identity_role_permission_default d
JOIN identity_role_permission_grant v ON v.role_code = d.role_code
    AND v.permission_key = 'projects:view' AND v.deleted_at IS NULL
LEFT JOIN identity_role_permission_grant current_grant ON current_grant.role_code = d.role_code
    AND current_grant.permission_key = d.permission_key
LEFT JOIN identity_role_permission_grant legacy ON legacy.role_code = d.role_code
    AND legacy.permission_key = REPLACE(d.permission_key, 'projects:', 'opportunities:')
WHERE current_grant.role_code IS NULL AND legacy.deleted_at IS NULL
    AND ((d.role_code = 'GROUP_REVIEWER' AND d.permission_key IN ('projects:edit', 'projects:delete'))
      OR (d.role_code = 'SYSTEM_ADMIN' AND d.permission_key IN ('projects:create', 'projects:edit')));

INSERT INTO identity_role_permission_grant (role_code, permission_key)
SELECT role_code, permission_key FROM v91_formal_additions;

INSERT INTO system_audit_event (id, actor_id, event_type, resource_type, resource_id, detail, occurred_at)
SELECT UUID_TO_BIN(UUID()), NULL, 'MIGRATED', 'ROLE_PERMISSION_CONFIG', NULL,
       JSON_OBJECT('migration', 'V91', 'roleCode', role_code,
                   'addedKeys', JSON_ARRAYAGG(permission_key), 'removedKeys', JSON_ARRAY()), UTC_TIMESTAMP(6)
FROM v91_formal_additions GROUP BY role_code;

DROP TEMPORARY TABLE v91_formal_additions;
