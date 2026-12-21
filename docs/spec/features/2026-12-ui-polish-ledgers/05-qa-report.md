# 测试验收报告（05-qa-report）

HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/ledger-filters-layout.spec.ts, AUTH/SEC:frontend/e2e/session/administration.spec.ts, AUTH/SEC:frontend/src/features/admin/PermissionMatrix.tsx, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/rolePermissions.css, AUTH/SEC:frontend/src/features/capabilities/DeploymentFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/DeviceFilters.tsx, AUTH/SEC:frontend/src/features/capabilities/RecordFilters.tsx, AUTH/SEC:frontend/src/shared/ui/FilterForm.tsx

- 第 1 轮独立验收 **不通过，待修复**。冻结 `67bbfcfd1b35bb5570b27ea6402cbee768c308ae`，开工 diff 和状态均空，943cdcd 后仅 4 个 E2E 文件变化。
- 证据根 Q 为 `/Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-polish-ledgers/qa-artifacts/`，下文 I/ 指 Q 下 `independent/`。脚本、日志、截图、trace 均未入库。
- 同一任务中断后原位续验。复用 Q 下同 SHA 的 run/session/supp.log、两浏览器 JSONL、local/、session/、it.log、build.log。Doctor 均 PASS，JAR SHA256 前缀 631087541e4c。I 为本次补测。
- 原锁 PID 81391 已退出，经协调人确认、核对 Compose 配置后仅删除所属停止容器与失效锁，见 I/precheck、owner。一次重入被锁拦截，等前次退出再串行启动。
- 复现用当前工作树根、空闲隔离端口，将 Q/led67.cjs 或 I/ledger-67-{final,stable}.cjs 复制到 /tmp，导出 Q 绝对路径，逐次执行 `.agents/skills/verify-ndi-java/helpers/run.sh --exec 'node /tmp/脚本名.cjs'`。led67 另设 SUPPLEMENT=1 或 NDI_E2E_AUTH_MODE=SESSION 分轮运行，复跑请先另存证据。
- 无 02-openapi.yaml，01b §3 与 04 §1 声明无接口增量。按 01、01b、04 验收，未跑全量 IT、历史回归或 Edge。

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | 定向 PASS | Q/classes 先列名单，it.log 82 通过，0 失败、错误、跳过。RevenueIT、ProductionPlanIT、AgentPromotionIT、GewuDevicesAndAgentReviewsIT、GewuImportIT、ProjectAttributionIT，另选 ProjectApprovalIT、IdentityAdministrationIT、IdentitySessionIT 的审批消息、授权与会话方法。转上线审计异常为回滚用例注入。 |
| PC E2E | FAIL | Chrome LOCAL_ACTOR 11 过 20 败，SESSION 4 过 2 败，均无跳过。Q/local.json、session.json。独立探针另计，开发预检不累加。 |
| 视觉还原 | FAIL | 20 路由 × Chrome/Firefox × 1920×1080、1440×850、1280×720，I/measurements.csv 含 120 组基础数据和 72 组补测，重复路由以稳定有数据样本优先。无表头记空。 |
| 离线合规 | PASS | 对 900e7a5 的前端差异未见新增外链或依赖，无后端、迁移或四驾驶舱变更。Q/build.log 格式与构建通过。 |

### AC 核对
- AC-01、02、13：04 逐页登记，三域使用 shared/ui/KpiStrip，旧共享入口删除。封板 5de4de4 早于三片与预检，负责人点选据 01b，未独立见证。
- AC-03～05、12：宽屏项目双占比约 8.3%/28.2%，12 行，权限无筛选、表头 27.8%，分组累计 8 行。计收约 12%/33.5%，排产约 12%/31.2%，超过目标但未超硬线。两浏览器阶段表 0→4，嵌套 Card 和文档横溢出均 0。
- 17 个表格路由均补到至少 8 条，宽屏完整行均 ≥8。补样见 Q/supplement-*.jsonl（评审、组织、账号、审核范围）及 I/final.log（审批、历史、督办）。列配置为编辑器，消息与备份按列表另验。
- 矮屏主区滚动及末行、分页坐标见 CSV bottom。1280 两浏览器各 11 路实点末行动作，另补评审、组织等，见 Q/*.jsonl 的 clicked、act。其余尺寸的 trial 只证可点击性，未穷举各行菜单与全部业务后续。
- AC-06～08：计收月份+两分类+文本，重载、删月份回首页、清空、后退与前进见 tags。非法参数提示、显式 URL 优先、跨路由隔离，Chrome 切账号无串用。损坏、读取异常、写入超额均提示且可清空继续，见 supplement 的 storage/clear。Firefox 切账号探针未完成。
- AC-09～10：两浏览器项目复制成功反馈。项目 20×100、3×100 万元；格物 10×99 台，设备 10×2 台；补录 9 个月 900 万元。计收未认定全空显示破折号，三条混合样本筛选汇总 180 元。排产格物 20×28、3×28 万元，降序样本 22 至 3 合计 250，末页 2+1+空合计 3。见 Q/*.jsonl 的 pages、I/final.log。
- AC-11：排产等待 sortField 生效后翻页、刷新保持筛选、降序与末页数据。项目请求中断有 Skeleton、重试后 20 条；格物空态恢复通过。Chrome 审批三组、消息四组刷新 URL 见 group。未逐页验证故障恢复或独立重算全国所有指标。
- 权限矩阵 SESSION 保存、恢复、快捷草稿及失败重试、在线排产撤权 403、退出恢复通过。评审退回重提、结果导入修正、排产导入和批删通过。后端通过不替代受阻 UI 步骤。
- 消息智能体评审组 10 条，见 Q/ds-*.zip 的 capability-file-list 与 supp-chrome11-1920.png，非表格项未计入 CSV 的 tr 数。督办消息补测为空，未验证该组已读闭环。备份 8 条完成，末条与分页可滚到，密度见 L08。
- I/stable.log 独立确认计收 23 条数据的组合分享链接 page=1 显示第 2 页 3 条，重载一致。Q/*.jsonl 的 tags 曾在并行造数期间见 page=2 空页，未能独立重现。Chrome 剪贴板读得完整格式项目号，未逐字段核对原始值。
- I/cleanup 记录收尾无隔离容器、端口监听或锁。I/run.log 是中间探针，最终以 I/final.log、stable.log 和对应 trace 为准，脚本退出码不代表所有交互通过。

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）

| ID / 等级 / 归属 | 复现与预期 | 实际与证据（相对 Q） |
| :--- | :--- | :--- |
| L01 P1 前端公共视图 AC-08/11 | 管理员带筛选保存、重载、清空后键盘应用，列表稳定或局部刷新后应仍可删除 | URL 正确但删除禁用。Chrome 能力六页、项目、组织、审批、审核范围、收件人、历史均卡删除；计收、排产、格物另复现刷新失选。项目补测有成功，非必现。run.log、local/、chrome-delete.png、firefox-delete.png、I/stable.log、I/*-apply.png |
| L02 P1 前端督办 AC-03 | 1920 默认折叠打开 /admin/inactivity，表头应 ≤35% | 两浏览器空态 60.53%，10 条时仍 48.58%～48.59%。supp-*16 对应图（如 supp-chrome16-1920.png）、I/final.log、I/firefox16-1920.png |
| L03 P1 前端格物 AC-04 | 1280 打开 /capability/gewu，主区应无横滚 | 两浏览器 main 均多 19px，document 为 0。I/measurements.csv、chrome-3-1280.png、firefox-3-1280.png |
| L04 P1 前端格物 AC-01/09 | 已部署格物行点新增明细，应保持新增设备弹窗直到用户操作 | 两浏览器加载后 device=new 消失，仅剩详情；Chrome 原例弹窗一度可见，取消前已消失。local/gewu*/、I/final-*-device.png、I/final.log |
| L05 P2 前端能力表 AC-09 | 格物、万悟、上线及开发中放超长名称，列应截断并悬停看全文 | 行高一致、悬停有全文，但列撑至 3258～3261px，未截断。run.log 391～530、chrome.jsonl 的 long/tooltip、chrome-hover{3,6,7,8}.png |
| L06 P2 前端计收 AC-09 | 打开计收明细，比对金额列，应保留右对齐 | 三列 td.numeric 及子元素计算值 start，样本 120.35、10.01、--。I/stable.log 的 page、chrome.jsonl 的 pages。另有旧定位器 T01 |
| L07 P2 前端备份 / 交互契约 | SESSION 管理员点创建备份，既有回归要求焦点在确认标题 | 标题 inactive，LOCAL_ACTOR 两浏览器均落到关闭按钮，取消可用。session/backups*/、I/final.log 的 focus。待确认是否接受焦点变化 |
| L08 P1 前端备份 AC-03 | 隔离管理员连续创建 8 条完成备份，1920 首屏应完整显示至少 8 条 | 两浏览器均只显示 2 条，1440/1280 分别 2/1 条。I/stable.log 的 cards 15、I/listchrome15-1920.png、I/listfirefox15-1920.png |

### 定位器及剩余验证（不计作新增业务缺陷）
- T01 P2 E2E：计收金额选择器 .revenue-numeric 命中 0，实际 td.numeric。排产硬要求横滚 >250 实得 0，独立宽表确有内滚且编辑可点。只读详情“基本信息”为文本，非 heading。见 Q/run.log 891～991 与 local/*/error-context.md。
- T02 P2 E2E：审核范围 SESSION 查找“详情：项目名”链接，实际为行内“详情”按钮，见 session/reviewer*/error-context.md。后续撤销与导出、排产只读深链写拒绝、备份下载及失败校验未由这批浏览器用例验证。
- 初探排序名称漏图标前缀、保存后误等输入框消失、Firefox 切账号后续连带失败，不据此报产品错。I/final.log 取排序稳定后结果；Q/supplement 覆盖初探存储失败。金额与长文断言不得随选择器同步而删除。
- 合入前需修复并复验阻断项，完成高危路径审查。未推送、合并或部署。

## 3. 本轮已关闭历史缺陷（每条 1 行）
- 首轮无历史缺陷关闭。
