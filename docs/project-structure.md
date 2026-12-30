# 新增板块、特效和回归测试

## 先确认改动属于哪一类

| 任务 | 编辑位置 | 需要核对 |
| --- | --- | --- |
| 增加博客、项目条目或馆藏 | 依照[内容维护说明](data-access-boundary.md)修改现有数据 | 博客索引、站点地图、数据校验和内容删减报告 |
| 增加一个固定页面 | `src/pages/<板块>/` 与 [页面清单](../scripts/build/pages.mjs) | 页面路径、布局、导航、分享地址、站点地图 |
| 增加独立特效 | `src/effects/<名称>/` 与 [特效路径表](../scripts/build/effects.mjs) | 触发条件、资源请求、退出恢复、减少动态、旧缓存 |
| 修改构建或验收 | `scripts/build/`、`scripts/lint/`、`scripts/preview/`、`scripts/regression/`、`scripts/release/` | [发布与回滚](release-safety.md)、原有命令、原有检查覆盖 |

## 新增固定页面

1. 让页面 HTML、专用 CSS 和 JS 同目录。每个固定入口在页面清单中登记一行。比如 `{ source: 'notes/notes.html', layout: 'standalone' }` 会把 HTML 发布为 `notes.html`，同目录的 `notes.css` 发布为 `notes.css`。站内链接使用 `/notes`。需要子路径时显式设置 `directory`，例如 `'work/'`。
2. `standalone` 保持独立 HTML，`theme` 只插入主题初始化，`shared` 使用完整页头、页脚及主题模板。目前只有项目、产品和工作页复用完整模板。保留博客编辑器按原字节读写 HTML 的约定，新增文章沿用文章列表。
3. 按实际需求添加导航入口、分享元数据、站点地图和资源版本。公共文件名不能重叠。构建会拒绝未登记的固定页面、缺失入口与重复输出。主题和本地标记测试、发布时的入口资源校验会读取清单。导航和回放测试还会扫描构建出来的 HTML。
4. 在 `tests/pages/` 覆盖页面特有行为。需要浏览器操作时，在 `scripts/regression/` 添加场景，并确保已有命令会执行它。

## 新增特效

每个独立特效在自己的目录维护脚本、样式和专属素材。只在宿主页面按需加载。新增目录连同需要公开的素材子目录逐个登记到特效路径表。新特效使用独立的资源前缀。保留旧模块的 URL 和相对引用，移动源码时先确认发布路径。

| 碎裂源码位置 | 职责 | 发布位置 |
| --- | --- | --- |
| `src/effects/rift/` | 碎裂入口、状态与穿越 | `/assets/rift-v1/` |
| `rift/collapse/` | 玻璃碎裂、坍缩 | `/assets/rift-v1/` |
| `rift/time-slip/` | 猪头时间溜脱、图集与样式 | `/assets/rift-v1/` |
| `rift/worlds/`、`rift/worlds/logos/` | 平行宇宙、主题与标识 | `/assets/rift-v1/`、`/assets/rift-v1/logos/` |

- 记录宿主、触发条件和退出条件。页面隐藏、离开适用区域、切换世界或其他交互接管时，取消计时器与绘制，清理临时节点和样式。异步加载结束后再次确认触发条件。恢复时避免叠加或补播。
- 主题选择器和事件限定在适用的世界。校验原宇宙首屏、连续触发、减少动态、加载失败、退出和再进入。保留音效开关及资源不可用时的回退。
- 浏览器加载构建后的地址。旧版缓存兼容和文件换版由 `scripts/release/entries.mjs`、`retain.mjs` 及版本清单共同维护。只移动源码时无需变更版本或覆盖历史资源。
- 测试放在 `tests/effects/`。已有的 `tests/rift-effects.test.js` 和 `tests/asset-versions.test.js` 继续支持原来的单文件执行方式。

## 目录调整验收

先用调整前的干净提交生成独立基线，或选取经核验的旧快照。以下命令中的环境变量指向旧版本的 dist 目录。比较器只读两份产物，逐项核对相对路径与 SHA-256，包含旧缓存资源、响应头、重定向和 Worker 文件。

```sh
bun run check:home
bun scripts/release/compare-dist.mjs "$BEFORE_DIST" dist
bun run release:local
bun scripts/release/compare-dist.mjs "$BEFORE_DIST" ".releases/$(git rev-parse HEAD)/dist"
```

每阶段先运行 `bun run check` 和产物比对。完整候选验收在干净的提交上执行。遇到差异先查来源，不通过刷新版本清单消除差异。上线和推送仍按单独授权执行。
