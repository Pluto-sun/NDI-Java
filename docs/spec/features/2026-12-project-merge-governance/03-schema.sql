-- MySQL 8.4 / V93 候选。保留 V87 双唯一待审锁、V89 在途编号、V92 金额约束及回填表。
ALTER TABLE formal_project
  ADD COLUMN manual_revision BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN merged_by_id BINARY(16) NULL,
  ADD COLUMN confirmed_attribution JSON NULL COMMENT '人工确认的有效 entryId + provinceId 对，重算时剔除失效对',
  ADD UNIQUE KEY uk_formal_merged_by (merged_by_id);

-- 所有编号写入口按 V87 排序规则升序 upsert 后 FOR UPDATE，空号也可互斥。互斥行不表示占用。
CREATE TABLE formal_ref_mutex (
  ref_type VARCHAR(12) NOT NULL,
  ref_no VARCHAR(100) NOT NULL,
  PRIMARY KEY (ref_type, ref_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 每条生效记录即一条源编号 -> 直接主项目的别号边。后续合并不覆写旧边，逆序撤销仅释放当前边。
CREATE TABLE formal_project_merge (
  seq BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id BINARY(16) NOT NULL UNIQUE,
  merge_no VARCHAR(64) NOT NULL UNIQUE,
  approval_id BINARY(16) NULL UNIQUE,
  target_id BINARY(16) NOT NULL,
  source_id BINARY(16) NOT NULL,
  ref_type VARCHAR(12) NOT NULL,
  ref_no VARCHAR(100) NOT NULL,
  target_manual_revision BIGINT NOT NULL,
  operator_id BINARY(16) NOT NULL,
  reviewer_id BINARY(16) NULL,
  merge_reason VARCHAR(500) NOT NULL,
  applied_at DATETIME(6) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'MERGED',
  rolled_back_at DATETIME(6) NULL,
  rolled_back_by BINARY(16) NULL,
  rollback_reason TEXT NULL,
  active_key TINYINT GENERATED ALWAYS AS (IF(status='MERGED',1,NULL)) STORED,
  UNIQUE KEY uk_merge_alias (ref_type,ref_no,active_key),
  UNIQUE KEY uk_merge_source (source_id,active_key),
  KEY ix_merge_target (target_id,active_key,seq),
  KEY ix_merge_history (status,applied_at,seq),
  FOREIGN KEY (approval_id) REFERENCES formal_approval(id),
  FOREIGN KEY (target_id) REFERENCES formal_project(id),
  FOREIGN KEY (source_id) REFERENCES formal_project(id),
  CHECK (target_id <> source_id AND ref_type IN ('CONTRACT','BIZ') AND CHAR_LENGTH(TRIM(ref_no))>0),
  CHECK ((status='MERGED' AND rolled_back_at IS NULL AND rolled_back_by IS NULL AND rollback_reason IS NULL)
      OR (status='ROLLED_BACK' AND rolled_back_at IS NOT NULL AND rolled_back_by IS NOT NULL
          AND rollback_reason IS NOT NULL AND CHAR_LENGTH(TRIM(rollback_reason))>0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE formal_project
  ADD CONSTRAINT fk_formal_merge_origin FOREIGN KEY (merged_by_id) REFERENCES formal_project_merge(id);

-- 附加商机按原项目保留来源，兼容 V87 单值 opportunity_id，同商机多次转签不会丢失。
CREATE TABLE formal_merge_opportunity (
  origin_id BINARY(16) NOT NULL PRIMARY KEY,
  project_id BINARY(16) NOT NULL,
  opportunity_id BINARY(16) NOT NULL,
  FOREIGN KEY (origin_id) REFERENCES formal_project(id),
  FOREIGN KEY (project_id) REFERENCES formal_project(id),
  FOREIGN KEY (opportunity_id) REFERENCES project_project(id),
  KEY ix_merge_opp_reverse (opportunity_id,project_id)
) ENGINE=InnoDB;

-- 单次 INSERT。含双方全字段前后像、商机原属、各编号有效计收 ID 与明细、人员、原因、时间。
-- 金额按普通十进制字符串保存，不对计收 ID 设外键，兼容物理清除。
CREATE TABLE formal_merge_snapshot (
  merge_id BINARY(16) NOT NULL PRIMARY KEY,
  before_json JSON NOT NULL,
  after_json JSON NOT NULL,
  metadata_json JSON NOT NULL,
  FOREIGN KEY (merge_id) REFERENCES formal_project_merge(id)
) ENGINE=InnoDB;

CREATE TRIGGER formal_snapshot_no_update BEFORE UPDATE ON formal_merge_snapshot
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Immutable formal merge snapshot';
CREATE TRIGGER formal_snapshot_no_delete BEFORE DELETE ON formal_merge_snapshot
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Immutable formal merge snapshot';

-- 兼容 FormalApprovalMapper 现有 before_json / after_json 反序列化。
ALTER TABLE formal_approval
  ADD COLUMN merge_payload JSON NULL COMMENT 'MERGE 提交参数、双方人工版本、冻结预览与原因';
