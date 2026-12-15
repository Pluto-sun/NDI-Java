ALTER TABLE identity_user_session
    ADD COLUMN permission_snapshot JSON NULL,
    ADD CONSTRAINT ck_identity_session_permission_snapshot
        CHECK (permission_snapshot IS NULL OR JSON_TYPE(permission_snapshot) = 'ARRAY');
