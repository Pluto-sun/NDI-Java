# 开发任务拆分与测试接缝（04-dev-tasks）

## 1. 契约锚点与测试接缝（Testing Seams）
- **对应需求目录** `docs/spec/features/2026-12-minio-same-origin-proxy/`
- **最高层测试接缝** 申请上传 → PUT → 完成校验 → 预览或附件下载。沿用现有接口与字段，以用户需求验收。
- **AC-01** `NDI_MINIO_SAME_ORIGIN` 缺省 true。上传、预览、附件均返回 `/<实际桶>/<对象>?<完整签名查询>`，保留原编码。内部 `NDI_MINIO_ENDPOINT` 决定签名 Host，`NDI_MINIO_SIGNING_REGION` 空时默认 us-east-1，其他区域须填实际值。可省略公网端点。false 恢复原绝对链接及分入口签名，须配置 `NDI_MINIO_PUBLIC_ENDPOINT`。
- **AC-02** 部署前核对桶前缀与 SPA、API、静态资源、格物路由。仓内 `/ndi-documents/` 无冲突。代理仅放行签名文件请求，原样转发 URI，Host 与签名一致。隔离 Cookie、Authorization、CSRF、账号头及 Set-Cookie，设置 nosniff、CSP 与 no-referrer，验证 PDF 和图片预览。保留入口校验、server_name 与格物限制，回滚同步切换代理和应用。

## 2. 状态图例
- `[ ]` 待开发 | `[~]` 开发中 | `[v]` 已自测 | `[OK]` QA 通过 | `[!]` 缺陷待修复

## 3. 垂直切片清单（Tracer-Bullet；大重构按 Expand→Migrate→Contract 拆；同 Worktree 串行执行）

| 切片编号 | 依赖 | 覆盖 AC / operationId | 改动范围 | 自测要点 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `SLICE-01` | 无 | `AC-01` | 无表变更，MinioObjectStorage、DocumentService、shared、Vite | 签名、回滚、入口拒绝、附件安全与模拟上游 | `[v]` |
| `SLICE-02` | `SLICE-01` | `AC-02` | Nginx、deploy.sh、配置检查与升级说明 | 双入口复用同一签名、错误 Host、回滚、预览和上传下载自动化（已过配置定测，浏览器待收尾） | `[v]` |
