# 项目筛选及 CSV 下载

## Sub-features

正式登录、按项目名称筛选、创建导出任务、当前入口下载、CSV 内容和匿名下载权限。

## How to get to it (user POV)

打开 `/projects`，登录 e2e_admin（隔离密码 e2e-session-password），按“项目名称”搜索“隔离历史项目”。

## Driving it with Playwright

```sh
NDI_E2E_AUTH_MODE=SESSION .agents/skills/verify-ndi-java/helpers/run.sh opportunities.spec.ts --grep 'project-export-download' --project=desktop
```

复用 `frontend/e2e/session/opportunities.spec.ts`，分别覆盖 127.0.0.1 与 localhost 入口。点击“查询”后结果行必须含种子项目；点击“按当前条件导出 CSV”“生成导出文件”，等待“导出任务：COMPLETED”，再点击“下载 CSV”。

验证下载请求同源、200、text/csv、没有 Location 跳转，文件名 projects-UUID.csv，真实下载文件内容含“隔离历史项目”，列表 URL 保持且仅一个页面。使用匿名 request 重试相同下载地址必须 401。trace 覆盖动作及响应；Playwright 下载临时文件会被清理，若任务要求交付文件证据，应在现有用例中增加 download.saveAs(testInfo.outputPath(...)) 再运行。

## Gotchas

历史种子缺失、导出任务失败或下载文件为空均为失败，不能用直接 API 导出替代浏览器路径。此旅程验证 CSV，不证明 MinIO 附件的公网/VPN 预签名地址；生产双入口仍需实际网络验收。不把含会话或签名查询参数的下载 URL 写进提交内容。
