# 数据访问边界（第三阶段）

状态：2026-12-23，藏馆单域试点已完成本地候选；博客、项目尚未接入适配器。
范围：只使用本地文件作为数据源；不引入框架、后端、API、数据库或服务端写入，不改 URL、DOM 结构和博客编辑器的逐字节契约。

## 目录与职责

- `src/pages/archive/archive-store.js`：藏馆数据的契约校验与只读适配层，浏览器与构建脚本共用。
- `scripts/data/archive.mjs`：构建/测试侧的 Node 绑定，加载同一个契约模块并暴露 `validateArchiveData()`、`createArchiveAdapter()`（`listBooks` / `getBook` / `listResources` / `getResource` / `resolveBookId` / `resolveResourceId` / `counts`）。
- `tests/archive-data-contract.test.js`：真实内容、损坏数据、降级和适配层接入测试。
- `tests/fixtures/archive-sample.json`：从真实藏馆内容截取的契约样本（B001、J001、A001、T001）。

## 盘点（只读，未迁移）

| 域 | 数据位置与形状 | 生产者 | 消费者 | 路由 |
| --- | --- | --- | --- | --- |
| 藏馆 | `src/pages/archive/archive-data.js` 的 `window.ARCHIVE_DATA`：`books`（3 本，`group: reading`）、`thoughts`（6 本，`group: thought`）、`resources`（6 条，`group: ai\|tools`） | 手工维护的 JS 对象 | 构建期契约校验；`archive.js` 书架/搜索/阅读器/计数；`archive-grace.js` 阅读记录 | `/archive`、`/archive/reading`、`/archive/thought`、`/archive/ai`、`/archive/tools`、`/archive/book/:id`（ID 不区分大小写，内部规范为大写）；`/Archive` 301 |
| 博客 | `src/pages/blog/blog.html` 的 7 个 `.blog-item`（slug、标题、日期、标签、摘要、置顶）；`src/pages/blog/articles/<slug>.html` 7 篇正文 | 博客编辑器直接写 HTML；列表手工维护 | 浏览器静态页面；构建期逐字节复制并校验 | `/blog`、`/blog/<slug>`；下架文章由 `_routes.json` + `_worker.js` 返回 410 |
| 项目 | `src/pages/project/project.html` 的 4 个分类入口与 3 条 `.po-row[data-cat]`；`work.html` 1 张工作卡片；`work/thordata/` 案例页；`product.html` 产品页 | 手工维护 HTML | `project.js` 只读 DOM 筛选/交互；浏览器静态页面 | `/project`、`/work`、`/work/thordata`、`/product` |

藏馆当前数据量：书 3 本、思考 6 本、资源 6 条（AI 3、工作方法 3）；浏览器只读，没有写入路径。

## 藏馆契约（试点）

- 顶层必须是对象，且 `books`、`thoughts`、`resources` 都是数组。
- 书/思考的必填字段：`id`、`group`、`title`、`author`、`status`、`tag`、`cloth`、`intro`（非空文本），`w`、`h`（正数）；`chapters` 为非空数组，每章有 `title` 和 `blocks`，每个 block 的 `type` 仅允许 `p`、`h3`、`quote`，`text` 非空。
- `books` 的 `group` 必须是 `reading`，`thoughts` 的 `group` 必须是 `thought`。
- 资源的必填字段：`id`、`group`（`ai` 或 `tools`）、`title`、`tag`、`intro`、`notes`（非空字符串数组）。
- `id` 为大小写不敏感查找、数据内必须为大写字母数字且全局唯一（跨书、思考、资源）；当前格式为 `B001`/`J001`/`A001`/`T001`。
- 顺序：数组顺序就是书架/列表顺序，适配器不排序、不重排。
- 可选字段：未知的附加字段原样保留，供未来页面扩展。
- 缺字段、坏类型、重复 ID、坏分组或空章节：校验返回 `{ ok: false, errors }`；浏览器 `create()` 返回 `null`，`archive.js` 不进入 boot，复用现有“馆藏未能加载 / 重试”面板；构建期 `validateArchiveData()` 直接失败并列出全部错误。

## 适配层 API

`ArchiveStore.validate(raw)` → `{ ok, errors }`
`ArchiveStore.create(raw)` → 只读 store（校验失败返回 `null`）：
`listBooks(group?)`、`getBook(id)`、`resolveBookId(segment)`、`listResources(group?)`、`getResource(id)`、`resolveResourceId(segment)`、`counts()`。

`archive.js` 只从 `STORE` 取列表、对象和计数；`archive-grace.js` 通过参数接收 `STORE`，不再读取 `window.ARCHIVE_DATA`。数据装载仍由 `archive.html` 按原顺序加载 `/archive-store.js`、`/archive-data.js`、`/archive-grace.js`、`/archive.js`。

## 博客与项目：下一步

- 博客：先写只读适配器（`list` 从 `blog.html` 列出 slug/链接，`resolve` 把 `/blog/<slug>` 映射到 `articles/<slug>.html`，校验重复 slug、列表/文章/sitemap 对应关系）；构建保持 HTML 逐字节直出，编辑器读写契约不变。
- 项目：先写只读适配器解析 `project.html` 的 `.po-row` 与 `work.html` 卡片（分类、编号、标题、摘要、href），校验分类仅 `work|product|archive|lab`、编号唯一；页面 HTML 暂不改为数据生成。
- 两域都先在隔离 worktree 试点、跑完整回归后再逐域合并；藏馆的浏览器 store 可作为接口参照，但不强迫其他域共用同一实现。

## 回滚与验证

- 回滚：撤回本阶段改动（`archive-store.js`、`archive.js`/`archive-grace.js` 接入、`archive.html` 脚本版本、`_headers` 规则、`scripts/data/archive.mjs`、构建校验与测试）即可回到阶段二状态；数据文件 `archive-data.js` 未改。
- 已执行：`bun run check`（74 项单测、`bun run lint`）；`site-regression --all`（54 个浏览器场景：18 × 3 引擎）；`home-regression --all`（19 个场景）。
- 新增失败场景：`archive-store.js` 加载失败、`archive-data.js` 形状损坏时显示重试面板并保留原路径。
