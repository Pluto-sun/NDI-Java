DELETE FROM identity_role_permission_grant
WHERE permission_key IN (
    'capability.gewu:create', 'capability.gewu:delete', 'capability.gewu:edit',
    'capability.gewu:export', 'capability.gewu:import', 'capability.gewu:view'
);
DELETE FROM identity_role_permission_default
WHERE permission_key IN (
    'capability.gewu:create', 'capability.gewu:delete', 'capability.gewu:edit',
    'capability.gewu:export', 'capability.gewu:import', 'capability.gewu:view'
);
