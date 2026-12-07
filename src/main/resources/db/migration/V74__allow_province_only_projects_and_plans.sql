-- 空地市是省级记录；唯一索引的比较列仅用于可靠判重，不替代实际归属字段。
ALTER TABLE project_project MODIFY city_id BINARY(16) NULL;
ALTER TABLE production_plan MODIFY city_id BINARY(16) NULL,
 ADD COLUMN city_identity_key VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin GENERATED ALWAYS AS (COALESCE(HEX(city_id), '')) STORED,
 DROP INDEX uk_production_business,
 ADD UNIQUE KEY uk_production_business(plan_month,province_id,city_identity_key,normalized_project,normalized_customer,active_slot);

ALTER TABLE project_monthly_snapshot MODIFY city_id BINARY(16) NULL, MODIFY city_name VARCHAR(100) NULL;
