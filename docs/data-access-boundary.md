# 数据访问边界（第三阶段）

状态：2026-12-23，藏馆浏览器试点、博客与项目构建期只读适配器均已完成本地候选；页面 HTML 仍为原静态输出。
范围：只使用本地文件作为数据源；不引入框架、后端、API、数据库或服务端写入，不改 URL、DOM 结构和博客编辑器的逐字节契约。

## 目录与职责

- `src/pages/archive/archive-store.js`：藏馆数据的契约校验与只读适配层，浏览器与构建脚本共用。
- `scripts/data/archive.mjs`：构建/测试侧的 Node 绑定，加载同一个契约模块并暴露 `validateArchiveData()`、`createArchiveAdapter()`（`listBooks` / `getBook` / `listResources` / `getResource` / `resolveBookId` / `resolveResourceId` / `counts`）。
- `scripts/data/html.mjs`：博客/项目适配器共用的只读 HTML 解析小工具（属性、标签、实体、文本提取）。
- `scripts/data/blog.mjs`：博客只读适配器，解析列表卡片与文章文件，校验 list/get/resolve 契约。
- `scripts/data/projects.mjs`：项目只读适配器，解析 `/project` 的分类入口与项目行、`/work` 的工作卡片。
- `tests/archive-data-contract.test.js`、`tests/blog-data-contract.test.js`、`tests/projects-data-contract.test.js`：真实内容、损坏数据、契约与构建接入测试。
- `tests/fixtures/archive-sample.json`、`blog-sample.json`、`projects-sample.json`：从真实内容截取的契约样本。

## 盘点（只读，未迁移）

| 域 | 数据位置与形状 | 生产者 | 消费者 | 路由 |
| --- | --- | --- | --- | --- |
| 藏馆 | `src/pages/archive/archive-data.js` 的 `window.ARCHIVE_DATA`：`books`（3 本，`group: reading`）、`thoughts`（6 本，`group: thought`）、`resources`（6 条，`group: ai\|tools`） | 手工维护的 JS 对象 | 构建期契约校验；`archive.js` 书架/搜索/阅读器/计数；`archive-grace.js` 阅读记录 | `/archive`、`/archive/reading`、`/archive/thought`、`/archive/ai`、`/archive/tools`、`/archive/book/:id`（ID 不区分大小写，内部规范为大写）；`/Archive` 301 |
| 博客 | `src/pages/blog/blog.html` 的 7 个 `.blog-item`（slug、标题、日期、标签、摘要、置顶、阅读时长、prefetch）；`src/pages/blog/articles/<slug>.html` 7 篇正文 | 博客编辑器直接写 HTML；列表手工维护 | 构建期博客适配器校验（列表/文章/prefetch/sitemap/下架路由）；构建逐字节复制；浏览器静态页面 | `/blog`、`/blog/<slug>`；下架文章由 `_routes.json` + `_worker.js` 返回 410 |
| 项目 | `src/pages/project/project.html` 的 4 个分类入口与 3 条 `.po-row[data-cat]`；`work.html` 1 张工作卡片；`work/thordata/` 案例页；`product.html` 产品页 | 手工维护 HTML | 构建期项目适配器校验（分类/编号/链接/卡片）；`project.js` 只读 DOM 筛选/交互；浏览器静态页面 | `/project`、`/work`、`/work/thordata`、`/product` |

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

## 博客契约（只读适配）

- 每条列表卡片解析为 `slug`、`path`、`href`、`title`、`summary`、`tag`、`date`、`readingTime`、`pinned`；数组顺序即页面展示顺序。
- `href` 必须是 `/blog/<slug>`，slug 只允许小写字母、数字和连字符且唯一；标题、摘要、标签、阅读时长必填；日期必须是合法的 `YYYY-MM-DD`。
- 列表与 `src/pages/blog/articles/<slug>.html` 必须一一对应：每个卡片有文章文件，每个文章文件都在列表中；文章内 `canonical` 必须指向 `https://hogrush.cc/blog/<slug>`，`article:published_time` 必须与列表日期一致。
- 列表 `prefetch` 链接集合必须与卡片链接集合一致；`sitemap.xml` 的博客 URL 集合必须等于 `/blog` + 全部已发布文章；`_routes.json` 里的下架博客路由不得与已发布 slug 冲突。
- 不修改博客 HTML：构建仍把 `blog.html` 和 7 篇文章逐字节复制到 `dist/`，不触碰编辑器的读写 API。
- 失败策略：构建期 `validateBlogData()` 列出全部错误并终止构建；浏览器页面不新增运行时依赖。

## 项目契约（只读适配）

- 项目总览分类入口（4 个）：`work`、`product`、`lab`（按钮 `po-hub-lab`）、`archive`，每个必须有标题、说明与唯一目标；链接分类的 `href` 必须能对应到 `src/pages/...` 下的页面源文件。
- 项目索引行（`.po-row`）：`number`（两位数字、唯一）、`cat`（`work|product|lab|archive` 且必须有对应分类入口）、`href`（站内路径、唯一且页面源文件存在）、`title`、`summary`、`type` 必填。
- 工作卡片（`/work` 的 `.work-card`）：必须为 `live`、编号两位唯一、标题/导语/链接必填，链接必须指向 `/work/<slug>` 且页面源存在；`meta`（角色/时间/类型等）与 `facts`（概述/结果等）均不可为空。
- 交叉校验：每个 `work` 索引行的 `href` 必须有对应工作卡片，每张工作卡片也必须出现在项目索引中。
- 页面 HTML 不改为数据生成；适配器仅作为构建期只读边界与后续迁移入口。

## 适配层 API（博客、项目）

`createBlogAdapter()`：`list()`（冻结记录数组）、`get(slugOrPath)`、`resolve(pathname)`（`/blog`、`/blog/<slug>` 规范路径或 `null`）。

`createProjectAdapter()`：`listIndex()`、`listHubs()`、`listWorkCases()`、`getIndex(numberOrPath)`、`getHub(target)`、`getWorkCase(numberOrPath)`、`resolve(pathname)`（`/project`、`/work`、`/product`、`/archive` 与工作案例路径或 `null`）。

构建入口在清空 `dist/` 前依次运行 `validateArchiveData()`、`validateBlogData()`、`validateProjectsData()`；任何域契约失败都会在构建阶段报出全部问题，不会产出半成品。

## 页面渲染现状与后续

- 当前藏馆浏览器已通过 `ArchiveStore` 取数据；博客和项目仍由静态 HTML 渲染，两个新适配器目前只服务构建期校验与测试，**页面输出与阶段二逐字节相同**。
- 后续若继续（第 3 步）：可把博客列表/项目索引改由适配器数据生成，接入真实编辑器读写流程或后续数据源；这会改变页面模板流程，需要单独评审和授权，当前未做。
- 博客编辑器契约仍保持：文章 HTML 逐字节直出；本次没有对任何编辑器生产 API 发请求。

## 回滚与验证

- 回滚：撤回本阶段改动（`archive-store.js`、`archive.js`/`archive-grace.js` 接入、`archive.html` 脚本版本、`_headers` 规则、`scripts/data/*`、构建校验、文档与测试）即可回到阶段二状态；`archive-data.js`、博客 HTML、项目页 HTML 均未改。
- 已执行：`bun run check`（78 项单测 / 24 文件，`bun run lint`）；`site-regression --all`（54 个浏览器场景：18 × 3 引擎）；`home-regression --all`（19 个场景）；构建产物 192 个文件。
- 新增失败场景：`archive-store.js` 加载失败、`archive-data.js` 形状损坏时显示重试面板并保留原路径；博客/项目的契约错误在构建期被拦截并列出明细。
