HIGH_RISK=YES | 命中: AUTH/SEC:frontend/e2e/ledger-details-and-anchored-filters.spec.ts, AUTH/SEC:frontend/e2e/session/agent-promote.spec.ts, AUTH/SEC:frontend/e2e/session/backups.spec.ts, AUTH/SEC:frontend/e2e/session/inactivity-administration.spec.ts, AUTH/SEC:frontend/e2e/session/logout-resume.spec.ts, AUTH/SEC:frontend/e2e/session/reviewer-provinces.spec.ts, AUTH/SEC:frontend/src/app/sessionDestination.ts, AUTH/SEC:frontend/src/app/useAppSession.ts, AUTH/SEC:frontend/src/features/admin/RolePermissionsPage.tsx, AUTH/SEC:frontend/src/features/admin/usePermissionDraft.ts, AUTH/SEC:frontend/src/features/auth/AccountSettingsPage.tsx, AUTH/SEC:frontend/src/features/auth/LoginNameDialog.tsx, AUTH/SEC:frontend/src/shared/auth/permissions.ts, AUTH/SEC:frontend/src/shared/ui/ledgerFilters.ts, AUTH/SEC:frontend/tests/session-destination-revoked.test.mjs

# 测试验收报告（05-qa-report）

- **测试轮次** 第 2 轮独立定向复验，冻结 f240b76fb5ed924f70ff8646940678b89a21af1e。起检工作区干净，相对 be622688484f96e559615c633c4189b70eca9f20 仅会话钩子、3 个 E2E 和报告，见 freeze.txt。
- **验收结论** 【验收通过】P0、P1、P2 均为 0。仅签署本轮 PC Chrome、Firefox 约定范围，高危审批另行处理。
- **本地证据目录（不入 Git）** /Users/alexander/work/Projects/NDI-Java/.orca-artifacts/2026-12-ui-polish-drawers-forms/round2/
- 在工作树根依次执行 bash "$R/run.sh" session、local、probe（R 为上述目录），浏览器逐一重建隔离库。各运行日志首行指向 runner 的 Doctor、截图、trace 和退出码，--exec 自定义证据见 probe.cjs、*-trace.zip、*.jpg。
- SESSION 每端 3/3，LOCAL_ACTOR 每端 2/2，--exec 探针每端 12/12。cleanup.sh 对照前后卷、容器、锁及五端口，cleanup.txt 为空。

## 1. 四层验证矩阵
| 验证维度 | 结果 | 关键说明 / 证据路径 |
| :--- | :---: | :--- |
| 接口契约与数据落库 | PASS | 计收详情读取及历史、撤销会话与导出、停用账号后的重新鉴权 |
| 端到端 E2E（PC） | PASS | session-*.log、local-*.log、probe-*.log，详见下表 |
| 视觉还原度 | 沿用及抽查 | 无视觉代码差异。1440×850 复看创建备份按钮，其他视觉沿用 ../qa-artifacts/grid-*.jpg、metrics.txt 和 ../ui-preview/ 定稿 |
| 交付合规 | PASS | 增量未引入外链或依赖。build.log 记录 frontend 下 npm run format:check 与 npm run build 通过 |

| 用例 | Chrome | Firefox | 操作与实测 |
|---|---|---|---|
| F01 / AC-15 | 通过 | 通过 | 五入口轮转两遍，另各自十连点，保留原页及同一 ndi-cockpit-tab，逐组 10 次 open/focus，账号和目标正确。返回仅调用存活来源 focus，两页 URL 不变，关闭来源后原窗转 /projects。 |
| F01 / AC-11、14 | 通过 | 通过 | LOCAL_ACTOR 中断恢复请求仅保留 ID，未显示业务导航，刷新重新鉴权。另在读取账号清单后、放行真实 me 前停用隔离账号，返回 401 后清 ID 并回选择页。 |
| SESSION | 通过 | 通过 | 同号恢复排产筛选，换号落项目页。真实移除接口人范围后旧会话 401、重登越权拒绝、旧导出不可取。另用 403/404 夹具核详情回退。 |
| 额外抽查 | 通过 | 通过 | 账号与组织、督办项目查询，两页直接进入及刷新后标识可见、管理员 ID 保持。 |
| F02 / AC-09 | 通过 | 通过 | 新增项目后退继续保值，清空取消，再开逐键 discard，首次 Esc 出脏确认，放弃后保留查询。合成事件对照见下。 |
| T01 | 通过 | 通过 | 仅提取 pack2-antd-health 1440×850 备份断言，实测 plus 创建备份 可见，未点击，创建请求 0。 |
| T02 / AC-02 | 通过 | 通过 | 等当前生效认定可见，两类无权账号不见首次认定，关闭换号后接口人提交，待审未生效，集团通过 180 元，修改 90 元再撤销。history.py 提取 trace 中历史响应，0→1，最终仅 180 元，见 history.txt。 |

### 证据边界
- @rc-component/portal 的 useEscKeyDown 在 compositionend 后保护 200ms。合成事件后立即派发 Esc，输入保持且无确认，350ms 后按 Esc 可确认。未操作系统输入法或验证系统级抢焦点。
- 无差异且首轮通过的项目、排产、能力、管理、导入及布局抽样沿用 ../qa-artifacts/ 的 index.txt、local-*.log、probe-*.log、refine-*.log 和截图。未扩大原覆盖范围。
- 格物仅本地 /external/gewu/ 暂不可用页。仓外代理、VPN、公网及外部登录未验。低频弹窗、全角色矩阵未穷举。按范围未跑 Edge、全量回归及无关后端测试。

## 2. 当前未关闭缺陷清单（P0/P1 阻断合入）
- 本轮未发现未关闭缺陷。

## 3. 本轮已关闭历史缺陷
- P1 F01 前端会话恢复。具名窗连续导航不再误清本地身份，真实失权仍拒绝。
- P2 F02 自动化输入方式。普通键入首键确认正常，输入法保护单独核对。
- P2 T01 自动化选择器。兼容 plus 图标的按钮名。
- P2 T02 自动化时序。等待详情就绪后关闭、换号、审核及撤销通过。
