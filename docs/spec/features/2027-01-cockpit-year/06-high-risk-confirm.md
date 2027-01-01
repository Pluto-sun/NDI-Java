# 高危变更确认

## 1. 命中文件
- 以 main 为基准执行 `bash scripts/check-high-risk.sh main`，返回 `HIGH_RISK=YES | 命中: AUTH/SEC:frontend/src/features/capabilities/RecordFilters.tsx`。文件名包含 filter。

## 2. 影响面
- 万悟部署台账新增省分多选，复用已有 provinceId 草稿与省分选项，保留部署地点和进度筛选。服务端仍按原授权范围查询，未改登录、鉴权或隔离策略，无迁移及破坏性 SQL。

## 3. 可逆与回滚
- 若年度汇总、下钻范围或省分筛选异常，回退本次前后端至上一配套版本，清除链接中的 year 和 yearBasis。复核默认当年汇总、部署存量、授权省分及越权拒绝，无需回滚数据库。

## 4. 隔离验证实证
- 冻结 `fb669033edab3b2e7483dde00ecaca2a8c52888e`。QA 在 tmpfs MySQL 隔离环境用 `scripts/run-project-e2e.sh` 验证 cockpit-year.spec.ts 6/6 通过，另用 --exec 验证跨年计收、Token、部署下钻不带年度及 6 组非法年份返回 400。
- 证据见主仓 .orca-artifacts/2027-01-cockpit-year/qa-artifacts/ 下的 e2e-cockpit-year.log 和 qa-exec.log。未复测 SESSION、Firefox、Edge 和公网地图边界。

## 5. 结论
- 按 AGENTS.md 第 7 节常规高危放行，QA 已签署 AC-01 至 AC-05 全部通过。
