-- 来源修改与认定共用申请、通知和待审唯一约束，旧申请默认仍为认定。
ALTER TABLE revenue_recognition_request
 ADD COLUMN request_type VARCHAR(30) NOT NULL DEFAULT 'RECOGNITION',
 ADD COLUMN before_source JSON NULL,
 ADD COLUMN proposed_source JSON NULL;
