ALTER TABLE project_project ADD COLUMN industry_product VARCHAR(16) NULL,
  ADD CONSTRAINT ck_opportunity_product CHECK (industry_product IN
    ('能源版','化工版','电子版','轻工版','矿山版','汽车版','装备版','钢铁版','其他'));

UPDATE project_project SET current_stage_code = 'LEGACY_SIGNED'
WHERE current_stage_code IN ('SIGNED', 'COLLECTION');

-- Preserve customized grants, including revoked rows, independently of defaults.
UPDATE identity_role_permission_default
SET permission_key = REPLACE(permission_key, 'projects:', 'opportunities:')
WHERE permission_key IN ('projects:view','projects:create','projects:edit','projects:delete','projects:import','projects:export');
UPDATE identity_role_permission_grant
SET permission_key = REPLACE(permission_key, 'projects:', 'opportunities:')
WHERE permission_key IN ('projects:view','projects:create','projects:edit','projects:delete','projects:import','projects:export');

-- Never allow a pre-split snapshot to authorize the new formal ledger.
UPDATE identity_user_session SET revoked_at = UTC_TIMESTAMP(6)
WHERE revoked_at IS NULL AND JSON_SEARCH(permission_snapshot, 'one', 'projects:%') IS NOT NULL;
