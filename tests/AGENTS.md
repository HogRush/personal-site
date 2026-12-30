# 测试分类

- 首页交互放入 home，独立特效放入 effects，页面和内容契约放入 pages，构建及预览放入 build，版本兼容与发布检查放入 release。
- 新测试使用 `*.test.js` 和 `tests/paths.mjs` 的路径。公共样本放入 fixtures。保留根层的碎裂与资源版本检查入口。
- 移动测试时核对原有场景名称和断言覆盖，确认子目录仍参与 ESLint 与 Bun 测试。详见 [项目结构说明](../docs/project-structure.md)。
