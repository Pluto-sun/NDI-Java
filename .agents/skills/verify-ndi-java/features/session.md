# 登录及会话恢复

## Sub-features

真实账号登录、取消退出、确认退出、同账号恢复列表筛选、换账号返回首页。

## How to get to it (user POV)

打开 `/scheduling?month=2026-10&category=GEWU&search=验收`，在登录页输入种子账号 e2e_admin，密码 e2e-session-password；此凭据仅属于隔离验收库。

## Driving it with Playwright

```sh
NDI_E2E_AUTH_MODE=SESSION .agents/skills/verify-ndi-java/helpers/run.sh session.spec.ts --grep '取消保持会话' --project=desktop
```

复用 `frontend/e2e/session/session.spec.ts` 中的“取消保持会话”：`getByLabel('账号', { exact: true })`、`getByLabel('密码', { exact: true })` 填入，点击“登录”。“排产计划”标题可见后，点击“退出登录”，在“确认退出登录”对话框先“取消”：URL 保持、`/api/v1/auth/me` 为 200。再“确认退出”：URL 为 `/login`。刷新后同账号登录恢复原 URL，“项目 / 客户 / 接口人”值为“验收”；再次退出，改用 e2e_group 登录，URL 必须回到 `/projects`，随后进入 `/workbench`，核对“全国与三化商机核心指标”区域可见、四张经营指标卡加载完成、“刷新驾驶舱”可用。trace 记录每一步，最终截图与断言共同作为证据。

## Gotchas

必须 SESSION 且成功执行 session 种子 SQL。不要选同文件的“同账号恢复已保存详情”当作本旅程证明：它用路由模拟 403/404，只验证异常恢复边界。账号无法进入列表即失败，不替换为空页面。当前实际用例先断言排产标题再记录 URL，不能把仅登录 HTTP 成功当成页面已可操作。

SESSION 黄金规格还覆盖个人资料与跨设备失效、在线撤权、备份下载和双入口文件签名。隔离脚本为文件代理预留 16173、16174，两个入口均只监听 127.0.0.1，转发文件时去除 Cookie 与 Authorization。格物压缩包专项复用同一代理。两个端口有占用即停止，勿接管既有服务。
