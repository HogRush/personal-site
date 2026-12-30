# 工程脚本

- 保持现有 Bun 命令和入口可用。实现按职责放入 build、data、lint、preview、regression 或 release。
- 新增浏览器场景要接入现有回归命令。调整目录时检查相对导入、临时构建、发布校验和历史页面回放。
- 纯结构调整用 `bun scripts/release/compare-dist.mjs "$BEFORE_DIST" dist` 对照独立基线。详见 [项目结构说明](../docs/project-structure.md)。
