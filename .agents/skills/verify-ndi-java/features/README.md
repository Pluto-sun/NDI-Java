# 核心冒烟旅程

本目录只覆盖三条主路径，不是功能总账；其他功能查 `docs/spec/baseline/system-map.md` 并定位真实源码。

| 旅程 | 模式 | 既有脚本 | 可观察结果 |
| --- | --- | --- | --- |
| [登录及会话恢复](session.md) | SESSION | session/logout-resume.spec.ts 首条 | 取消退出仍可用，同账号恢复筛选，换账号回首页 |
| [项目完整生命周期](project-lifecycle.md) | LOCAL_ACTOR | lifecycle.spec.ts | 审批前正式阶段不变，通过后更新，终止只读 |
| [项目筛选与 CSV 下载](project-export.md) | SESSION | session/project-export-download.spec.ts | 同源下载成功、CSV 含筛选项目、匿名访问拒绝 |

SESSION 与 LOCAL_ACTOR 必须分开运行，不能共享同一批容器。三条均从 Skill 的 run.sh 启动；每次从空验收库迁移、灌种子再驱动。
