# 发布包格式检查阻断修复

问题发生在本地 package-release.sh 的前端格式检查阶段，服务器部署尚未开始。browser-file-entries.spec.ts 的链式调用换行不符合当前锁定版本的 Prettier 输出；前次普通前端构建不会检查这一项，导致构建成功但发布包构建被拦截。

本次仅规范该测试文件的格式，不改变测试行为和业务界面。同时在 GitHub Verify 工作流的 npm ci 后、构建前增加 npm run format:check，使 CI 和发布脚本执行同一格式门禁，不取消或跳过原检查。保留已有工作区文档和用户的失败诊断目录。

全量前端格式检查已通过。实际执行用户原命令 bash scripts/package-release.sh 已成功生成完整交付包；检查包内63个文件校验和全部匹配，发布 JAR 含生产配置和双入口实现、不携带 application-local.yml。Docker 启动后实际执行 bash scripts/package-release.sh --verify，全流程成功：全量格式检查、前端构建、113个单元测试及241个集成测试均通过，失败、错误、跳过均为0；随后 release 配置打包及归档检查通过。保留既有测试退出等待警告，不将其误报为测试失败。所有构建在脚本创建的隔离目录进行，不操作生产服务器。

完成后可拉取本次修复，仍使用原命令重新打包，无需修改服务器 Nginx、MinIO 或双入口配置。本轮生成的新包仍需按已有配置执行 deploy.sh --check、--deploy 才会更新服务器；本地打包成功不代表服务器已部署。

提交后再次执行默认打包命令，生成对应新提交号的交付包。默认包在 release.txt 中按命令语义记录 unit，前置完整集成验证日志另存 package-format-fix-acceptance-2026-12-10；浏览器回归本轮未重跑，测试文件仅调整空白。
