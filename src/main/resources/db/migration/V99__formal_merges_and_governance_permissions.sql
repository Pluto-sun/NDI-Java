-- Backfill formal project sub-page permissions (projects.merges:* and projects.governance:*)
-- into defaults and active grants idempotently without overriding explicit revocations.
INSERT INTO identity_role_permission_default (role_code, permission_key)
SELECT v.role_code, perm.permission_key
FROM (
    SELECT DISTINCT role_code
    FROM identity_role_permission_default
    WHERE permission_key = 'projects:view'
) v
JOIN (
    SELECT 'projects.merges:view' AS permission_key
    UNION ALL
    SELECT 'projects.governance:view'
) perm ON TRUE
ON DUPLICATE KEY UPDATE permission_key = identity_role_permission_default.permission_key;

INSERT INTO identity_role_permission_default (role_code, permission_key)
SELECT e.role_code, perm.permission_key
FROM (
    SELECT DISTINCT d_edit.role_code
    FROM identity_role_permission_default d_edit
    JOIN identity_role_permission_default d_view
      ON d_view.role_code = d_edit.role_code
     AND d_view.permission_key = 'projects:view'
    WHERE d_edit.permission_key = 'projects:edit'
) e
JOIN (
    SELECT 'projects.merges:edit' AS permission_key
    UNION ALL
    SELECT 'projects.governance:edit'
) perm ON TRUE
ON DUPLICATE KEY UPDATE permission_key = identity_role_permission_default.permission_key;

CREATE TEMPORARY TABLE v99_formal_subpage_additions AS
SELECT g_view.role_code, perm.permission_key
FROM identity_role_permission_grant g_view
CROSS JOIN (
    SELECT 'projects.merges:view' AS permission_key
    UNION ALL
    SELECT 'projects.governance:view'
) perm
LEFT JOIN identity_role_permission_grant current_grant
  ON current_grant.role_code = g_view.role_code
 AND current_grant.permission_key = perm.permission_key
WHERE g_view.permission_key = 'projects:view'
  AND g_view.deleted_at IS NULL
  AND current_grant.role_code IS NULL
UNION ALL
SELECT g_edit.role_code, perm.permission_key
FROM identity_role_permission_grant g_edit
JOIN identity_role_permission_grant g_view
  ON g_view.role_code = g_edit.role_code
 AND g_view.permission_key = 'projects:view'
 AND g_view.deleted_at IS NULL
CROSS JOIN (
    SELECT 'projects.merges:edit' AS permission_key
    UNION ALL
    SELECT 'projects.governance:edit'
) perm
LEFT JOIN identity_role_permission_grant current_grant
  ON current_grant.role_code = g_edit.role_code
 AND current_grant.permission_key = perm.permission_key
LEFT JOIN identity_role_permission_grant revoked_view
  ON revoked_view.role_code = g_edit.role_code
 AND revoked_view.permission_key = REPLACE(perm.permission_key, ':edit', ':view')
 AND revoked_view.deleted_at IS NOT NULL
WHERE g_edit.permission_key = 'projects:edit'
  AND g_edit.deleted_at IS NULL
  AND current_grant.role_code IS NULL
  AND revoked_view.role_code IS NULL;

INSERT INTO identity_role_permission_grant (role_code, permission_key)
SELECT role_code, permission_key FROM v99_formal_subpage_additions;

INSERT INTO system_audit_event (id, actor_id, event_type, resource_type, resource_id, detail, occurred_at)
SELECT UUID_TO_BIN(UUID()), NULL, 'MIGRATED', 'ROLE_PERMISSION_CONFIG', NULL,
       JSON_OBJECT('migration', 'V99', 'roleCode', role_code,
                   'addedKeys', JSON_ARRAYAGG(permission_key), 'removedKeys', JSON_ARRAY()),
       UTC_TIMESTAMP(6)
FROM v99_formal_subpage_additions
GROUP BY role_code;

DROP TEMPORARY TABLE v99_formal_subpage_additions;
