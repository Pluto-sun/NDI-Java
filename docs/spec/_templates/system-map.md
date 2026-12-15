# 系统全局功能总账（system-map）
<!-- 规范红线：粗粒度 + 只记现态，演进时就地覆盖旧行；严禁写字段明细与历史演变；超过 200 行时切为两级模式（本文件保留 ≤40 行一级索引，子表放入 docs/spec/baseline/domains/<域>.md，复制 _templates/domain-map.md）；写完删除注释 -->

| 业务模块 | 端别与页面路由 | 核心接口前缀 | 核心数据表 | 关键源码入口 |
| :--- | :--- | :--- | :--- | :--- |
| 示例模块 | PC `/demo/list` | `/demo/*` | `sys_demo` | `frontend/src/views/demo/` \| `backend/.../demo/` |
