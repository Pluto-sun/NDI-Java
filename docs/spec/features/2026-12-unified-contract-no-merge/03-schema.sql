-- 仅增量设计，实施时拆入 V97__unified_contract_reference.sql 和 V98__formal_batch_merge.sql。
-- V96 → V97 前停写并备份，迁移前置校验在任何 DDL 前完成。以 utf8mb4_0900_ai_ci 比较清洗后的编号。
-- 扫有效项目、V93 生效边及待审占用（同申请同对象去重），检测空号、BIZ/CONTRACT 同号、
-- 空白折叠、跨项目/别名碰撞和环。输出类型、原号、对象 ID、原因到受限清查日志。
-- 碰撞禁止自动选主或删除，整次停止，旧版治理合并/更正后重检。旧正式及转正待审先办结，
-- 检查 formal_pending_reference 与未释放 item 均空，失效旧预检缓存。保留审批历史 JSON。
-- V97。N(x) 为 REGEXP_REPLACE(x,'^[[:space:]　]+|[[:space:]　]+$','')，Java 同字符集。
-- 先加标记，再 DML 将原 BIZ（含已删）打标，ref_no=N(ref_no)，ref_type 固定 CONTRACT。
-- 已删空号留原值记清查，禁止恢复至有效。迁移 DML 在实施脚本补齐，先后顺序见注释。
ALTER TABLE formal_project ADD COLUMN biz_no_fallback BOOLEAN NOT NULL DEFAULT FALSE;
-- 在此执行上述 DML。ref_no 即合同编号，无需另存同值列。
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

-- V93 单据仍作为审计头。改号没有源项目，故独立保存统一路由，兼作批次源明细。
-- merge_id 非空为合并边，空为永久改号边。owner_id 为直接接收项目，绝不压平历史边。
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
-- DML 逐单复制 V93 全历史边，旧 id 作边 id，N(ref_no)、target_id、source_id、id、
-- applied_at、rolled_back_at 对应余列，核对条数与链终点。历史快照只读。所有旧单写路径同时切换。
-- 正向查 owner_id，若项目已并入则按 source_id 追下一跳，反向按 owner_id 聚合所有层；
-- visited 防环，缺边或终点已删拒绝写入。改号不改变 owner_id。有入边的终点按 04 处理自动软删。

-- 不改历史计收原始六字段。持久化清洗候选，避免生成列中使用正则或超长值截断成有效号。
ALTER TABLE revenue_entry
  ADD COLUMN sync_candidate VARCHAR(100) COLLATE utf8mb4_0900_ai_ci NULL,
  ADD COLUMN sync_fallback BOOLEAN NOT NULL DEFAULT FALSE;
-- DML 取 c=N(contract_no)、b=N(source_fields 的 业务号码/项目编号)，JSON null、空串、-- 视空。
-- 全三化选 COALESCE(c,b)，清洗后非空字段超 100 或均空则 candidate=NULL，治理从原值区分原因；
-- 仅 c 空且 b 有效置 fallback。所有写入与来源修复同 SQL 维护两列，重跑先校验投影与原值一致。
ALTER TABLE revenue_entry
  DROP INDEX ix_revenue_sync_ref,
  MODIFY COLUMN sync_ref_type VARCHAR(12) GENERATED ALWAYS AS
    (IF(sync_candidate IS NULL,NULL,'CONTRACT')) STORED,
  MODIFY COLUMN sync_ref_no VARCHAR(100) COLLATE utf8mb4_0900_ai_ci GENERATED ALWAYS AS
    (sync_candidate) STORED,
  ADD KEY ix_revenue_sync_ref (sync_ref_type,sync_ref_no,active_key);

-- V98。单批多源共享 merged_by_id，保留 FK 所需普通索引后再移除唯一索引。
ALTER TABLE formal_project ADD KEY ix_formal_merged_by (merged_by_id);
ALTER TABLE formal_project DROP INDEX uk_formal_merged_by;
-- 单头兼容列 source_id/ref_no 取排序首源，仅用于旧数据兼容，成员全集查 alias（历史含已释放）。
-- merge_no、approval_id、snapshot.merge_id 继续唯一，旧单读作单元素数组。
-- 版本 2 快照 before/after 保存 target、sources 全字段及 manual_revision、直接边与反向闭包、
-- 商机 origin_id→project_id（含主关联）、逐号有效计收 ID/金额字符串/时间，metadata 存操作人、审批与原因。
-- 回算使用新 run_key='UNIFIED_CONTRACT_V97'，旧成功记录不跳过本轮。见 04 的恢复与重试约定。
