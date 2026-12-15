# NDI 文档

| 目录 / 文件 | 内容 |
|---|---|
| [spec](spec) | 当前规格基线与模板：`spec/baseline/` 为现态真相源入口，`spec/_templates/` 为模板，`spec/features/` 存放已合入需求（默认禁读） |
| [legacy](legacy) | 存量历史文档冷归档（默认禁读，映射与冲突见 `spec/baseline/legacy-docs-map.md`） |
| `CHANGELOG_HUMAN_ONLY.md` | 人类维护日志（Bot 严禁读取，仅通过 `scripts/append-changelog.sh` 追加） |

当前工程现状请先读 `docs/spec/baseline/00-client-repo-map.md` 与 `docs/spec/baseline/system-map.md`，再顺索引直接核对真实源码。
