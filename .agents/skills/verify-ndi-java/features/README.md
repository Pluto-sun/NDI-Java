# 核心冒烟旅程

本目录只覆盖三条主路径，不是功能总账；其他功能查 `docs/spec/baseline/system-map.md` 并定位真实源码。

| 旅程 | 模式 | 既有脚本 | 可观察结果 |
| --- | --- | --- | --- |
| [登录及会话恢复](session.md) | SESSION | session/session.spec.ts 取消保持会话 | 取消退出仍可用，同账号恢复筛选，换账号回首页 |
| [项目完整生命周期](project-lifecycle.md) | LOCAL_ACTOR | opportunities.spec.ts | 审批前正式阶段不变，通过后更新，终止只读 |
| [项目筛选与 CSV 下载](project-export.md) | SESSION | session/opportunities.spec.ts | 同源下载成功、CSV 含筛选项目、匿名访问拒绝 |

SESSION 与 LOCAL_ACTOR 必须分开运行，不能共享同一批容器。三条均从 Skill 的 run.sh 启动；每次从空验收库迁移、灌种子再驱动。

## 七域回归与共享旅程

[集中注册表](../../../../scripts/test_registry.py) 的 DOMAINS 逐域列出应用 IT 和黄金规格名。SPECIAL 保留独立专测，LOCAL_ACTOR 和 SESSION 分别列出两套在用规格，文件名补 `.spec.ts`，会话文件另加 `session/`。MIXED 按标题前缀为混合规格中的业务用例指定归属。用 `bash scripts/verify-gate.sh formal,admin --e2e --list` 核对展开的用例、项目及 ID，需先安装前端依赖。--list 不启动服务，也不证明测试通过。

| 域 | 核心旅程 |
| --- | --- |
| opportunities | opportunities.spec.ts 覆盖工作台、建档、导入、附件、快照、转正式。session/opportunities.spec.ts 覆盖双入口导出和省分撤权 |
| formal（兼容 formal-projects） | formal.spec.ts 覆盖单批、编号、合并、筛选、保存视图与同步，formal.unit.mts 覆盖编号和计收状态 |
| revenue | revenue.spec.ts 覆盖导入、认定、冲减、精度回读与跨窗复用。session/revenue.spec.ts 验证 CSRF、集团认定限制与登录恢复 |
| scheduling | scheduling.spec.ts 覆盖增改、导入暂存恢复与年度驾驶舱。session/scheduling.spec.ts 验证集团维护与年份恢复 |
| capability | capability.spec.ts 覆盖格物设备、评审、智能体与万悟。session/capability.spec.ts 验证上线与退出清空待传文件 |
| admin | admin.spec.ts 覆盖角色切换、列配置、备份刷新与操作审计。admin.unit.mts 校验摘要和请求编号。SESSION 覆盖账号、角色、备份下载与撤权 |
| workflow | workflow.spec.ts 覆盖跨来源审批、重大变更、督办、消息。session/workflow.spec.ts 覆盖督办配置与顶栏消息 |

## 选择共享检查

- 日常按域运行核心用例，跨域业务闭环由相关域共同选择。单独运行 `bash scripts/verify-gate.sh shared --e2e` 验证共享前端纯测、格式、构建及双模式浏览器，不选 Java 域。shared 含列表视图、弹层、导入分页、列顺序、会话恢复、双入口和驾驶舱双分辨率下钻。import-limits 的四条真实上传分别归商机、计收、排产、能力。session/session 中的账号、角色及备份归 admin，登录恢复与双入口归 shared。
- 注册表 SHARED_PATHS 识别公共组件、应用外壳、样式、客户端依赖、共享夹具及后端 shared。命中自动追加 shared。本地检查与 main 共同祖先以来的提交、暂存、未暂存、未跟踪文件及删除和改名，分批对照可用 NDI_GATE_BASE 指定增量基点。GitHub Actions 全历史检出，比较合并结果与 PR base，推送比较 before 与当前提交。缺失基点或无法读取差异时保守加 shared。CI 检查全量双模式发现，公共变更实跑 shared。
- 终验执行 `bash scripts/verify-gate.sh all --e2e`。按 Playwright ID 与浏览器校验本次结果，重叠域只跑一次，禁止用单域相加代替全仓。--list 单独使用只核对文件，加 --e2e 还会在无服务模式展开两份清单。

需要显式扩域时加 `--impact sorting,export` 等，按 SHARED 中的消费者扩域，未知影响回退 all。域名未知、空项或 all 混用返回 2。先核对清单，再按授权执行。矩阵模式仅允许 DESKTOP_ONLY 登记的三条既有 desktop 专项跳过，这些用例仍需默认 desktop 单跑。修改测试时同步更新注册表和相关旅程。
