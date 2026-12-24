-- V92 正式项目计收自动同步、高精度核算、归属冲突及历史回填幂等记录（2026-12-project-revenue-sync）
-- 基线最新迁移：V91__formal_project_role_permissions.sql

-- 1. 正式项目主表：放开自动建项签约额约束（保留 province_id 非空），计收汇总扩至 DECIMAL(35,19) 零截断承接 V85 DECIMAL(31,15) 元→万元换算
ALTER TABLE formal_project
  DROP CHECK formal_project_chk_2,
  DROP COLUMN completion_rate,
  MODIFY COLUMN contract_amount DECIMAL(18,2) NULL,
  MODIFY COLUMN net5g DECIMAL(18,2) NULL,
  MODIFY COLUMN gewu DECIMAL(18,2) NULL,
  MODIFY COLUMN big_data DECIMAL(18,2) NULL,
  MODIFY COLUMN wangwu DECIMAL(18,2) NULL,
  MODIFY COLUMN revenue_total DECIMAL(35,19) NOT NULL DEFAULT 0,
  MODIFY COLUMN revenue_net5g DECIMAL(35,19) NOT NULL DEFAULT 0,
  MODIFY COLUMN revenue_gewu DECIMAL(35,19) NOT NULL DEFAULT 0,
  MODIFY COLUMN revenue_big_data DECIMAL(35,19) NOT NULL DEFAULT 0,
  MODIFY COLUMN revenue_wangwu DECIMAL(35,19) NOT NULL DEFAULT 0,
  MODIFY COLUMN revenue_status VARCHAR(24) NOT NULL DEFAULT '未计收',
  ADD COLUMN auto_created BOOLEAN NOT NULL DEFAULT FALSE AFTER benchmark,
  ADD COLUMN manually_edited BOOLEAN NOT NULL DEFAULT FALSE AFTER auto_created,
  ADD COLUMN attribution_conflict BOOLEAN NOT NULL DEFAULT FALSE AFTER manually_edited,
  ADD COLUMN revenue_entry_count INT NOT NULL DEFAULT 0 AFTER attribution_conflict,
  ADD COLUMN completion_rate DECIMAL(30,8) GENERATED ALWAYS AS (
    revenue_total / NULLIF(net5g + gewu + big_data + wangwu, 0)
  ) STORED AFTER revenue_years,
  ADD CONSTRAINT ck_formal_contract_amounts CHECK (
    (auto_created = TRUE
      AND contract_amount IS NULL
      AND net5g IS NULL AND gewu IS NULL AND big_data IS NULL AND wangwu IS NULL)
    OR
    (contract_amount IS NOT NULL
      AND net5g IS NOT NULL AND gewu IS NOT NULL AND big_data IS NOT NULL AND wangwu IS NOT NULL
      AND net5g >= 0 AND gewu >= 0 AND big_data >= 0 AND wangwu >= 0
      AND net5g + gewu + big_data + wangwu > 0
      AND net5g + gewu + big_data + wangwu <= contract_amount)
  ),
  ADD KEY ix_formal_attribution_conflict (attribution_conflict, active_key);

-- 规范化存量历史状态枚举值（旧 '计收中' -> '部分计收'，旧 '已完成' -> '计收完成'）
UPDATE formal_project
SET revenue_status = CASE revenue_status
  WHEN '计收中' THEN '部分计收'
  WHEN '已完成' THEN '计收完成'
  ELSE revenue_status
END
WHERE revenue_status IN ('计收中', '已完成');

-- 2. 计收主表：新增同步匹配键生成列与复合索引，避免按 (ref_type, ref_no) 全量重算时全表 JSON 扫描
ALTER TABLE revenue_entry
  ADD COLUMN sync_ref_type VARCHAR(12) GENERATED ALWAYS AS (
    CASE JSON_UNQUOTE(JSON_EXTRACT(source_fields, '$."三化分类"'))
      WHEN '网络化' THEN 'BIZ'
      WHEN '数字化' THEN 'CONTRACT'
      WHEN '智能化' THEN 'CONTRACT'
      ELSE NULL
    END
  ) STORED AFTER source_organization_key,
  ADD COLUMN sync_ref_no VARCHAR(200) COLLATE utf8mb4_bin GENERATED ALWAYS AS (
    CASE JSON_UNQUOTE(JSON_EXTRACT(source_fields, '$."三化分类"'))
      WHEN '网络化' THEN NULLIF(NULLIF(TRIM(COALESCE(
        CASE WHEN JSON_TYPE(JSON_EXTRACT(source_fields, '$."业务号码/项目编号"')) = 'NULL' THEN ''
             ELSE JSON_UNQUOTE(JSON_EXTRACT(source_fields, '$."业务号码/项目编号"')) END, ''
      )), ''), '--')
      WHEN '数字化' THEN NULLIF(NULLIF(TRIM(COALESCE(contract_no, '')), ''), '--')
      WHEN '智能化' THEN NULLIF(NULLIF(TRIM(COALESCE(contract_no, '')), ''), '--')
      ELSE NULL
    END
  ) STORED AFTER sync_ref_type,
  ADD KEY ix_revenue_sync_ref (sync_ref_type, sync_ref_no, active_key);

-- 3. 历史计收回填幂等执行记录与清查清单表（支撑启动一次性自动回填及 SYSTEM_ADMIN 幂等重跑）
CREATE TABLE formal_revenue_backfill_run (
  id BINARY(16) PRIMARY KEY,
  run_key VARCHAR(64) NULL,
  trigger_mode VARCHAR(16) NOT NULL,
  status VARCHAR(16) NOT NULL,
  triggered_by BINARY(16) NULL,
  started_at DATETIME(6) NOT NULL,
  finished_at DATETIME(6) NULL,
  scanned_count INT NOT NULL DEFAULT 0,
  synced_project_count INT NOT NULL DEFAULT 0,
  created_project_count INT NOT NULL DEFAULT 0,
  updated_project_count INT NOT NULL DEFAULT 0,
  skipped_count INT NOT NULL DEFAULT 0,
  skip_report_json JSON NULL,
  error_message VARCHAR(2000) NULL,
  UNIQUE KEY uk_formal_backfill_run_key (run_key),
  KEY ix_formal_backfill_started (started_at),
  CONSTRAINT ck_formal_backfill_mode CHECK (trigger_mode IN ('STARTUP', 'MANUAL')),
  CONSTRAINT ck_formal_backfill_status CHECK (status IN ('RUNNING', 'SUCCEEDED', 'FAILED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
