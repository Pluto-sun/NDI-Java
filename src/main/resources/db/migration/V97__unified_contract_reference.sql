-- 停写并备份。独立预检：sed '/^-- END PREFLIGHT/,$d' V97__unified_contract_reference.sql | mysql ... >受限日志
-- 先列出所有问题，再通过标量子查询强制失败。无临时表、无持久写入。
WITH RECURSIVE numbers(kind,original,object_id) AS (
    SELECT ref_type,ref_no,id FROM formal_project WHERE active_key=1
    UNION ALL SELECT CONCAT('ALIAS_',ref_type),ref_no,id FROM formal_project_merge WHERE active_key=1
), cleaned AS (
    SELECT *, REGEXP_REPLACE(original,'^[[:space:]　]+|[[:space:]　]+$','') COLLATE utf8mb4_0900_ai_ci n FROM numbers
), counted AS (
    SELECT *, COUNT(*) OVER(PARTITION BY n) qty FROM cleaned
), reachable(id) AS (
    SELECT id FROM formal_project WHERE active_key=1
    UNION DISTINCT
    SELECT m.source_id FROM formal_project_merge m JOIN reachable r ON r.id=m.target_id WHERE m.active_key=1
), issues(kind,original,object_id,reason) AS (
    SELECT kind,original,object_id,IF(n='','EMPTY','COLLISION') FROM counted WHERE qty>1 OR n=''
    UNION ALL SELECT 'ALIAS',m.ref_no,m.id,'CYCLE_OR_BROKEN_ROUTE'
      FROM formal_project_merge m JOIN formal_project p ON p.id=m.source_id
      LEFT JOIN reachable r ON r.id=m.target_id
      WHERE m.active_key=1 AND (r.id IS NULL OR p.active_key=1 OR NOT (p.merged_by_id <=> m.id))
    UNION ALL SELECT 'ALIAS',ref_no,id,'EMPTY_HISTORICAL_ALIAS'
      FROM formal_project_merge WHERE rolled_back_at IS NOT NULL
        AND REGEXP_REPLACE(ref_no,'^[[:space:]　]+|[[:space:]　]+$','')=''
    UNION ALL SELECT 'MERGED',p.ref_no,p.id,'MISSING_EDGE'
      FROM formal_project p LEFT JOIN formal_project_merge m
        ON m.id=p.merged_by_id AND m.source_id=p.id AND m.active_key=1
      WHERE p.merged_by_id IS NOT NULL AND m.id IS NULL
    UNION ALL SELECT 'PENDING',ref_no,approval_id,'PENDING_REFERENCE' FROM formal_pending_reference
    UNION ALL SELECT 'ITEM',ref_no,approval_id,'PENDING_ITEM' FROM formal_approval_item WHERE released_at IS NULL
    UNION ALL SELECT 'FORMAL',NULL,id,'PENDING_APPROVAL' FROM formal_approval WHERE status='PENDING'
    UNION ALL SELECT 'CONVERSION',NULL,id,'PENDING_CONVERSION' FROM project_approval_request
        WHERE conversion_payload IS NOT NULL AND status='PENDING'
)
SELECT JSON_ARRAYAGG(JSON_OBJECT('type',kind,'original',original,'id',BIN_TO_UUID(object_id),'reason',reason))
INTO @v97_issues FROM issues;
SELECT @v97_issues AS blocking_issues;
SELECT BIN_TO_UUID(id),ref_no,'DELETED_EMPTY' FROM formal_project
WHERE deleted_at IS NOT NULL AND REGEXP_REPLACE(ref_no,'^[[:space:]　]+|[[:space:]　]+$','')='';
-- END PREFLIGHT
SELECT (SELECT 1 UNION ALL SELECT 2 WHERE @v97_issues IS NOT NULL) AS v97_requires_clean_preflight;

ALTER TABLE formal_project ADD COLUMN biz_no_fallback BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE formal_project SET biz_no_fallback=(ref_type='BIZ'), ref_type='CONTRACT',
    ref_no=COALESCE(NULLIF(REGEXP_REPLACE(ref_no,'^[[:space:]　]+|[[:space:]　]+$',''),''),ref_no);
UPDATE formal_import_preview SET deleted_at=UTC_TIMESTAMP(6) WHERE deleted_at IS NULL AND result_json IS NULL;
DELETE FROM formal_ref_mutex;
ALTER TABLE formal_project
  DROP INDEX uk_formal_ref,
  ADD UNIQUE KEY uk_formal_ref (ref_no,active_key),
  ADD CONSTRAINT ck_formal_single_type CHECK (ref_type='CONTRACT');
ALTER TABLE formal_pending_reference
  DROP PRIMARY KEY, ADD PRIMARY KEY (ref_no),
  ADD CONSTRAINT ck_pending_single_type CHECK (ref_type='CONTRACT');
ALTER TABLE formal_approval_item
  DROP INDEX uk_pending_ref, ADD UNIQUE KEY uk_pending_ref (ref_no,pending_key),
  ADD CONSTRAINT ck_item_single_type CHECK (released_at IS NOT NULL OR ref_type='CONTRACT');
-- 空闲 mutex 行无占用语义，停写期间清空后重建键，所有 upsert 固定 CONTRACT。
ALTER TABLE formal_ref_mutex
  DROP PRIMARY KEY, ADD PRIMARY KEY (ref_no),
  ADD CONSTRAINT ck_mutex_single_type CHECK (ref_type='CONTRACT');
CREATE TABLE formal_ref_alias (
  id BINARY(16) PRIMARY KEY,
  ref_no VARCHAR(100) NOT NULL,
  owner_id BINARY(16) NOT NULL,
  source_id BINARY(16) NULL,
  merge_id BINARY(16) NULL,
  created_at DATETIME(6) NOT NULL,
  deleted_at DATETIME(6) NULL,
  active_key TINYINT GENERATED ALWAYS AS (IF(deleted_at IS NULL,1,NULL)) STORED,
  UNIQUE KEY uk_alias_ref (ref_no,active_key),
  UNIQUE KEY uk_alias_source (source_id,active_key),
  UNIQUE KEY uk_alias_member (merge_id,source_id),
  KEY ix_alias_owner (owner_id,active_key),
  FOREIGN KEY (owner_id) REFERENCES formal_project(id),
  FOREIGN KEY (source_id) REFERENCES formal_project(id),
  FOREIGN KEY (merge_id) REFERENCES formal_project_merge(id),
  CHECK (CHAR_LENGTH(TRIM(ref_no))>0 AND
    ((merge_id IS NULL AND source_id IS NULL) OR
     (merge_id IS NOT NULL AND source_id IS NOT NULL AND owner_id<>source_id)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
INSERT INTO formal_ref_alias(id,ref_no,owner_id,source_id,merge_id,created_at,deleted_at)
SELECT id,REGEXP_REPLACE(ref_no,'^[[:space:]　]+|[[:space:]　]+$',''),target_id,source_id,id,applied_at,rolled_back_at
FROM formal_project_merge;
-- 不改历史计收原始六字段。持久化清洗候选，避免生成列中使用正则或超长值截断成有效号。
ALTER TABLE revenue_entry
  ADD COLUMN sync_candidate VARCHAR(100) COLLATE utf8mb4_0900_ai_ci NULL,
  ADD COLUMN sync_fallback BOOLEAN NOT NULL DEFAULT FALSE;
WITH cleaned AS (
    SELECT id,
      NULLIF(NULLIF(REGEXP_REPLACE(contract_no,'^[[:space:]　]+|[[:space:]　]+$',''),''),'--') c,
      NULLIF(NULLIF(REGEXP_REPLACE(IF(JSON_TYPE(source_fields->'$."业务号码/项目编号"')='NULL',
        NULL,source_fields->>'$."业务号码/项目编号"'),'^[[:space:]　]+|[[:space:]　]+$',''),''),'--') b
    FROM revenue_entry
)
UPDATE revenue_entry e JOIN cleaned x ON e.id=x.id
SET e.sync_candidate=IF(CHAR_LENGTH(COALESCE(c,''))>100 OR CHAR_LENGTH(COALESCE(b,''))>100,NULL,COALESCE(c,b)),
    e.sync_fallback=(c IS NULL AND b IS NOT NULL AND CHAR_LENGTH(b)<=100);
ALTER TABLE revenue_entry
  DROP INDEX ix_revenue_sync_ref,
  MODIFY COLUMN sync_ref_type VARCHAR(12) GENERATED ALWAYS AS
    (IF(sync_candidate IS NULL,NULL,'CONTRACT')) STORED,
  MODIFY COLUMN sync_ref_no VARCHAR(100) COLLATE utf8mb4_0900_ai_ci GENERATED ALWAYS AS
    (sync_candidate) STORED,
  ADD KEY ix_revenue_sync_ref (sync_ref_type,sync_ref_no,active_key);

-- 外层事务持有运行锁，独立批次提交。连接断开时 MySQL 自动释放，可安全重领 RUNNING。
CREATE TABLE formal_backfill_mutex (id TINYINT PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO formal_backfill_mutex(id) VALUES (1);
