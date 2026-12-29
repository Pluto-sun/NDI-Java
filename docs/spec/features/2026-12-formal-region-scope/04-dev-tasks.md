# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录**：`docs/spec/features/2026-12-formal-region-scope/`
- **最高层测试接缝（理想 1 个）**：`GET /api/v1/formal-projects → GET /{id} → PUT /{id}`（覆盖外部行为，不耦合内部实现）

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 涉及表与前端文件 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | AC-01、AC-02、AC-03、AC-04、AC-05、AC-06、AC-07、AC-08；下列全部 operationId | formal_project、formal_merge_snapshot；无前端 | 一个后端整包，含迁移、全链路读写和测试 | `[ ]` |
| `SLICE-02` | SLICE-01 自测及独立 QA 通过 | AC-08 | 无表及前端改动 | 独立收尾，核对证据、高危审批与基线 | `[ ]` |

### SLICE-01 实施顺序（同包串行）

1. **AC-01 / AC-02，迁移与解析**
   - 读 organization_province、organization_city 启用目录，按批构造不可变候选集。省全称和 `ProvinceCityMatcher.shortProvinceName` 建多值索引，去空白后精确命中唯一 UUID 才继续。
   - 统一纯函数调用 `com.pluto.ndi.organization.service.ProvinceCityMatcher.match`，传省全称、省内启用候选和 source_org。空省、未知、歧义清空两列，城市无结果只清市。迁移与在线共用，无触发器或文本探测 SQL。
   - 实施和合并前各核查一次 main、在途分支及 SQL/Java 迁移。按最新版本顺延两个连续版本，先 03 DDL，再 Flyway Java migration（使用 Context 连接，不依赖 Spring）。撞号仅调整未发布迁移，已应用版本不可改写。
   - 按二进制主键游标分批覆盖全表（含软删和合并源），仅在两列与计算值不满足 NULL 安全相等时更新，保留业务字段、时间戳及版本。回填逻辑可独立重入，DDL 由 Flyway 仅执行一次。
   - MySQL DDL 隐式提交，建索引有元数据锁风险。演练耗时与空间，发布窗口停旧实例写入、调度及目录变更，单迁移者执行，核验后再开放新写入。失败保持停写，核对实际结构与历史，禁止盲重放 ALTER 或并跑旧写端。

2. **AC-03，createFormalProject / updateFormalProject / rollbackFormalMerge**
   - FormalService.apply → FormalMapper.apply 以最终来源文本绑定两列，覆盖直接生效、审批、FormalBatchService 导入和 ConversionLedger 转签。FormalRevenueSyncService → FormalRevenueSyncMapper.insertAutoCreatedProject / updateSyncedFields 自动创建及回算更新同理，更新仅替换省时取锁内保留的组织。
   - FormalMergeMapper.image/raw 保持前后快照可读。FormalHistoryService 撤销在锁内经 FormalHistoryMapper.restore 恢复主及各源的 source_province、source_org，同时由恢复文本重算 source_province_id、source_city_id。兼容旧 source / sources 和无派生列快照，不信任快照 ID，后续计收回算也走统一入口，同事务失败全回滚。
   - 纯自动补录按 isMergeableAutoCreated 锁内判定且无待审。核对 FormalService 新建旧行预检及 authorize、FormalBatchService 确认、ConversionLedger.checkExisting 和审批重验，消除旧 city_id 为空的误拒；仅此分支按补录后归属验动作，保留查看、版本、占号与审批约束。普通覆盖不得套用。

3. **AC-04 / AC-05 / AC-06 / AC-07，读取与拒写**
   - listFormalProjects / exportFormalProjects / getFormalGovernance / getRevenueAnnualOverview / getCockpitAnnualOverview：FormalMapper.count/list/anomalies/gewu 使用同一带括号静态范围谓词，外层 AND 原筛选及有效性。按各自权限构造 FormalData.Scope，省集合和附加城市分别与两组列 OR，空集合恒假。绑定 BINARY(16) 参数，不在索引列套函数。保留 FormalGovernanceService 计收裁剪、FormalGewuReport 归属分组。
   - getFormalProject / checkFormalConflict：仅正式项目新增内部可读判断，FormalService.detail/conflict 与 FormalNumbers.collision 的 visible 同步；内部投影不透出新 ID。保留 editAccess、canMerge 原归属检查，关联商机和 ConversionLedger.linked 不扩权。
   - listFormalMerges / previewFormalMerge：FormalHistoryMapper.headers 为各历史位置配对同一项目来源，新快照取对应 ID，老快照缺列用对应文本批量解析，不补写快照。FormalHistoryService.list 独立判断所有位置，FormalMergeService.preview 逐行判断；不改撤销共用的 allowed 或写 checkScope。
   - submitFormalMerge / rollbackFormalMerge / updateFormalProject：保留 ProjectDataScope.contains 的归属语义，写前按原动作复验旧新归属及全部参与者。FormalDeletionService 调用的 FormalMapper.deletionMatches 相关查询须与读范围拆开，避免共享 FILTER 扩大按条件删除；治理 lock、标杆分配和审批不借用可读判断。

### 测试接缝与交付条件
- AC-01：纯 JUnit 参数化覆盖 PRD 样例、禁用项、同名歧义及改成空值清旧 ID。新增测试同步 scripts/test_registry.py。
- AC-02：SharedMySqlIT 独立 schema 分别空库全迁、前版造数升级，含失效行和多省同名市。重跑回填核对零差异、版本与时间戳。MySQL 8.4 仅 tmpfs /var/lib/mysql 512m，不接开发卷。ApplicationMySqlIT 验 ddl-auto=validate；代表性大样本 EXPLAIN ANALYZE 省、市及 OR 实际查询，检查两个来源索引使用及无 LIKE，勿用强制索引代替验收。
- AC-03：FormalProjectIT（ApplicationMySqlIT）内 @Nested 验每条写链落库、审批前后、旧快照撤销及失败回滚，补录覆盖旧空市、目标越界和非纯自动反例。
- AC-04 / AC-05：MockMvc 切省、市、多角色，覆盖归属独中、来源独中、双中去重、均不中、空市自动项及混合批次。核对总数、XLSX、查重脱敏、合并预览和治理计数。来源独中双标志 false，直接编辑、锁名、改号、覆盖、删、合并及撤销、治理、标杆均断言 403 且无落库或送审。
- AC-06 / AC-07：全国与省市对比 national-kpis，商机列表、详情、导出及关联商机用跨区样本作负对照。
- AC-08：开发后执行 formal 域 verify-gate.sh，补独立迁移专测及商机回归，覆盖 LOCAL_ACTOR 和 SESSION。高危复核 scripts/check-high-risk.sh。独立 QA 核验迁移、权限矩阵与证据，收尾更新 system-map 旧口径及任务状态，证据仅存主仓 .orca-artifacts/2026-12-formal-region-scope/。
