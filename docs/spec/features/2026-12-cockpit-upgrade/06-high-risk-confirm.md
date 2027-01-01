# 高危变更确认

## 1. 命中文件
- `bash scripts/check-high-risk.sh origin/main`（基准 `b95a69af5f367284f656366ee7cb625777618f0a`）与本地 main 检查均为 `HIGH_RISK=YES`，共 5 项 AUTH/SEC。
- `frontend/e2e/session/revenue.spec.ts` 校正 SESSION 计收驾驶舱接口。
- `frontend/e2e/session/scheduling.spec.ts` 校正 SESSION 排产驾驶舱接口及月份参数。
- `src/main/java/com/pluto/ndi/identity/service/CockpitProvinces.java` 解析本次授权并校验省分。
- `src/main/java/com/pluto/ndi/identity/service/ProjectDataScope.java` 增加所选省分限制。
- `src/test/java/com/pluto/ndi/identity/service/CockpitProvincesTest.java` 验证组织范围及拒绝路径。

## 2. 影响面
- 商机、排产、计收、万悟驾驶舱显式选省时，按实时授权与业务省分取交集，保留地市限制。计收全国柱图仅在缺省请求沿用全国汇总。
- 两项 SESSION 变更仅调整测试请求。未修改权限键、会话机制、数据库结构、历史迁移或部署配置，无破坏性操作。

## 3. 可逆与回滚
- 发现跨省泄露、地市越权或汇总异常时，停止发布，已发布则同步恢复上一版前后端并回退本需求，无需回滚数据库。
- 复核四舱原响应、未登录拒绝、地市隔离、计收全国柱图与列表汇总。

## 4. 隔离验证实证
- 复用 `855b80d` 隔离门禁（`--impact permission,cockpit`），432 后端单测、507 IT、122 前端纯测、格式和构建通过。到冻结版仅改测试与验证说明。
- 冻结 `b3aef9b965116e18a843847c170bf6567592cf4f`，隔离运行 `.agents/skills/verify-ndi-java/helpers/run.sh`，Chrome、Firefox 各 LOCAL_ACTOR 15/15、SESSION 3/3。非法省分 400、越权 403、未登录 401，Chrome 真实会话验证撤权。
- 证据见主仓 `.orca-artifacts/2026-12-cockpit-upgrade/` 下 `preflight-855b80d-1798776726318/report.md` 与 `qa-artifacts/`，运行编号见 05 第 6 节。
- 未测 Edge 和公网地图。Firefox 独立 SESSION 探针完成商机切省与双高度，计收切回等待两次超时，计收与撤权由 Chrome 补验。旧演示省非标准，锁省使用标准省账号。

## 5. 结论
- 05 已签署验收通过，P0/P1/P2 均为 0。未降低鉴权或隔离强度，按 AGENTS.md 第 7 节常规高危默认放行，PR 同步上述结论与覆盖限制。
