CREATE TABLE capability_gewu_device (
 id BINARY(16) PRIMARY KEY, deployment_id BINARY(16) NOT NULL,
 metric_month CHAR(7) NOT NULL, fields JSON NOT NULL,
 new_device_count INT NOT NULL CHECK(new_device_count>0), daily_data_count INT NOT NULL CHECK(daily_data_count>0),
 version_no BIGINT NOT NULL DEFAULT 0,
 created_by BINARY(16) NOT NULL, updated_by BINARY(16) NOT NULL,
 created_at DATETIME(6) NOT NULL, updated_at DATETIME(6) NOT NULL,
 FOREIGN KEY(deployment_id) REFERENCES capability_gewu_deployment(id),
 INDEX ix_gewu_device_month(deployment_id,metric_month,id)
);
CREATE TABLE capability_agent_review (
 id BINARY(16) PRIMARY KEY, province_id BINARY(16),
 contract_no VARCHAR(255) COLLATE utf8mb4_0900_bin,
 application_amount DECIMAL(18,2), recognized_amount DECIMAL(18,2),
 status VARCHAR(24) NOT NULL, application JSON NOT NULL, review_result JSON NOT NULL,
 version_no BIGINT NOT NULL DEFAULT 0,
 created_by BINARY(16) NOT NULL, submitted_by BINARY(16),
 created_at DATETIME(6) NOT NULL, updated_at DATETIME(6) NOT NULL,
 import_task_id BINARY(16), historical_import BOOLEAN NOT NULL DEFAULT FALSE,
 FOREIGN KEY(province_id) REFERENCES organization_province(id),
 UNIQUE KEY uk_agent_review_contract(contract_no),
 INDEX ix_agent_review_scope(province_id,status,updated_at,id)
);
CREATE TABLE capability_review_event (
 id BINARY(16) PRIMARY KEY, review_id BINARY(16) NOT NULL, actor_id BINARY(16) NOT NULL,
 action VARCHAR(32) NOT NULL, detail JSON NOT NULL, created_at DATETIME(6) NOT NULL,
 FOREIGN KEY(review_id) REFERENCES capability_agent_review(id),
 INDEX ix_review_event(review_id,created_at,id)
);
CREATE TABLE capability_review_notice (
 id BINARY(16) PRIMARY KEY, review_id BINARY(16) NOT NULL, recipient_id BINARY(16) NOT NULL,
 kind VARCHAR(32) NOT NULL, created_at DATETIME(6) NOT NULL, read_at DATETIME(6),
 FOREIGN KEY(review_id) REFERENCES capability_agent_review(id),
 INDEX ix_review_notice(recipient_id,read_at,created_at)
);
CREATE TABLE agent_review_import_lock (actor_id BINARY(16) PRIMARY KEY);
CREATE TABLE agent_review_import_task LIKE capability_import_task;
