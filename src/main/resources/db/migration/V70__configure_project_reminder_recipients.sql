CREATE TABLE identity_reminder_configuration (
 scope_key VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 recipient_ids JSON NOT NULL,
 version BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE project_reminder_attempt (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 case_id BINARY(16) NOT NULL,
 audience VARCHAR(20) NOT NULL,
 actor_id BINARY(16) NULL,
 target_ids JSON NOT NULL,
 successful_ids JSON NOT NULL,
 failure_reason VARCHAR(2000) NULL,
 attempted_at DATETIME(6) NOT NULL,
 KEY idx_reminder_attempt_case (case_id,audience,id),
 CONSTRAINT fk_reminder_attempt_case FOREIGN KEY (case_id) REFERENCES project_inactivity_case(id)
);
