# 数据访问边界

藏馆通过浏览器数据适配层读取馆藏。项目页由 `src/data/projects.json` 在构建期生成。博客保留 HTML 数据源，适配器校验文章、列表、站点地图和可选的预取提示。
范围：只使用本地文件作为数据源；不引入框架、后端、API、数据库或服务端写入，不改 URL、DOM 结构和博客编辑器的逐字节契约。

## 目录与职责

- `src/pages/archive/archive-store.js`：藏馆数据的契约校验与只读适配层，浏览器与构建脚本共用。
- `scripts/data/archive.mjs`：构建/测试侧绑定，暴露 `validateArchiveData()`、`createArchiveAdapter()`。
- `src/data/projects.json`：项目域唯一数据源（仅构建期使用，不发布到 `dist/`）：分类入口、项目索引行和工作卡片。
- `scripts/data/projects.mjs`：项目数据契约只读适配器，解析 `src/data/projects.json`。
- `scripts/data/project-render.mjs`：把项目数据生成为 `/project`、`/work` 现有 HTML 片段；页面源里用 `<!-- @projects:... -->` 标记。
- `scripts/data/html.mjs`：博客适配器使用的只读 HTML 解析小工具。
- `scripts/data/blog.mjs`：博客只读适配器，解析 `blog.html` 与文章文件，校验预取提示和站点地图。
- `tests/pages/archive-data-contract.test.js`、`tests/pages/blog-data-contract.test.js`、`tests/pages/projects-data-contract.test.js`、`tests/pages/project-data-render.test.js`、`tests/build/build-failure.test.js`：真实内容、损坏数据、渲染、构建失败保护测试。
- `tests/fixtures/archive-sample.json`、`blog-sample.json`、`projects-sample.json`：从真实内容截取的契约样本。

## 盘点

| 域 | 数据位置与形状 | 生产者 | 消费者 | 路由 |
| --- | --- | --- | --- | --- |
| 藏馆 | `src/pages/archive/archive-data.js` 的 `window.ARCHIVE_DATA`：`books`、`thoughts`、`resources` | 手工维护的 JS 对象 | 构建期契约校验；浏览器 `archive.js` / `archive-grace.js` 经 `ArchiveStore` 读取 | `/archive`、`/archive/reading`、`/archive/thought`、`/archive/ai`、`/archive/tools`、`/archive/book/:id`；`/Archive` 301 |
| 博客 | `src/pages/blog/blog.html` 中的 `.blog-card` 与 `src/pages/blog/articles/<slug>.html` 正文 | 博客编辑器直接写 HTML；列表手工维护 | 构建期适配器校验/派生；HTML 逐字节复制；浏览器静态页面 | `/blog`、`/blog/<slug>`；下架文章由 `_routes.json` + `_worker.js` 返回 410 |
| 项目 | `src/data/projects.json`：`hubs`、`index`、`workCases`；`work/thordata/` 案例页；`product.html` 产品页 | 手工维护 JSON（仅构建期） | 构建期契约校验 + `project-render.mjs` 生成 `/project`、`/work` 的入口/索引行/工作卡片；`project.js` 继续只读 DOM 操作 | `/project`、`/work`、`/work/thordata`、`/product` |

## 藏馆契约（浏览器适配层）

- 顶层必须是对象，且 `books`、`thoughts`、`resources` 都是数组。
- 书/思考的必填字段：`id`、`group`、`title`、`author`、`status`、`tag`、`cloth`、`intro`（非空文本），`w`、`h`（正数）；`chapters` 为非空数组，每章有 `title` 和 `blocks`，每个 block 的 `type` 仅允许 `p`、`h3`、`quote`，`text` 非空。
- `books` 的 `group` 必须是 `reading`，`thoughts` 的 `group` 必须是 `thought`。
- 资源的必填字段：`id`、`group`（`ai` 或 `tools`）、`title`、`tag`、`intro`、`notes`（非空字符串数组）。
- `id` 大小写不敏感查找、数据内必须为大写字母数字且全局唯一；当前格式为 `B001`/`J001`/`A001`/`T001`。
- 空数组（空馆藏）合法：`create()` 返回空 store，页面显示空书架/计数为 0。
- 顺序：数组顺序就是书架/列表顺序，适配器不排序、不重排；未知附加字段保留。
- 缺字段、坏类型、重复 ID、坏分组或空章节：校验返回 `{ ok: false, errors }`；数据源语法损坏时 `loadArchiveData()` 返回错误报告；浏览器 `create()` 返回 `null`，`archive.js` 不进入 boot，复用“馆藏未能加载 / 重试”面板；构建期 `validateArchiveData()` 失败并列出全部错误。

## 适配层 API

`ArchiveStore.validate(raw)` → `{ ok, errors }`
`ArchiveStore.create(raw)` → 只读 store（校验失败返回 `null`）：
`listBooks(group?)`、`getBook(id)`、`resolveBookId(segment)`、`listResources(group?)`、`getResource(id)`、`resolveResourceId(segment)`、`counts()`。

`archive.js` 只从 `STORE` 取列表、对象和计数；`archive-grace.js` 通过参数接收 `STORE`。`archive.html` 按顺序加载存储模块、数据、赐福与阅读器入口。馆藏数据未变时继续使用 `/archive-data.js`。修改后由 `scripts/release/archive-data.mjs` 自动生成带内容指纹的数据入口并保留旧地址原字节。

## 博客契约（保守只读适配）

- 每条列表卡片解析为 `slug`、`path`、`href`、`title`、`summary`、`tag`、`date`、`readingTime`、`pinned`；数组顺序即页面展示顺序。
- `href` 必须是 `/blog/<slug>`，slug 只允许小写字母、数字和连字符且唯一；标题、摘要、标签、阅读时长必填；日期必须是合法的 `YYYY-MM-DD`。
- 列表与 `src/pages/blog/articles/<slug>.html` 必须一一对应；文章 `canonical` 必须指向 `https://hogrush.cc/blog/<slug>`，`article:published_time` 必须与列表日期一致。
- `sitemapUrls()` 与站点地图中的博客链接必须完全一致。只有列出的在架文章可出现在 `prefetchPaths()`。下架路由不得覆盖在架文章。
- 列表保留原生文章链接。浏览器可按照 `moderate` 规则在出现访问意图后预取目标文章。无需为每篇文章添加独立 `link` 标签。
- `blog.html` 和正文逐字节复制到 `dist/`。没有文章时，列表保留一项 `<li class="blog-empty">暂时没有公开文章。</li>`。恢复首篇后移除此项。下架和恢复需使用支持可选预取的私有编辑器。

## 项目契约（数据驱动渲染）

- 数据文件 `src/data/projects.json` 顶层是对象，含数组 `hubs`、`index`、`workCases`；构建产物中不得出现该文件。
- 分类入口：`work`、`product`、`lab`（按钮 `po-hub-lab`）、`archive` 四类齐全且不重复；`link` 类型目标必须是对应站内页面且源文件存在，`button` 类型必须为 `po-hub-lab`。
- 项目索引行：`number`（两位数字、唯一）、`cat`（`work|product|lab|archive` 且有对应分类入口）、`href`（站内路径、唯一且页面源存在）、`title`、`summary`、`type` 必填。
- 工作卡片：`live: true`、编号两位唯一、标题/导语/链接必填，链接必须是 `/work/<slug>` 且页面源存在；`meta` 与 `facts` 非空且每项 label/text 完整。
- 交叉校验：每个 `work` 索引行的 `href` 必须有对应工作卡片，每张工作卡片也必须出现在项目索引中。
- 渲染：`project.html` 的 `<!-- @projects:hubs -->`、`<!-- @projects:index -->`、`<!-- @projects:count -->`、`<!-- @projects:empty -->` 与 `work.html` 的 `<!-- @projects:work-cases -->` 由 `renderProjectMarkup()` 替换；生成文本做 HTML 转义；标记缺失、重复或多出会直接中止构建。
- 页面源文件不再包含项目行/分类入口/工作卡片数据；`*_sample.json` 等测试 fixture 不参与生产。
- 注：`/project` 的两个精选作品大卡片（视觉封面、翻译演示等）仍作为页面版式保留，不在本次数据文件范围内。

## 核对删减

候选检查调用 `bun scripts/check-content.mjs <上一版提交 SHA>`。它分别比较博客 slug、项目路径、阅读与思考条目 ID 和资源 ID。同时新增条目也能查出删除。

当一次删除至少两项，或一个原有分类被清空，检查会打印具体差异并中止。先检查是否遗漏数据。确认删减符合预期后，将输出中的基线提交与确切 ID 列表保存至 `docs/content-removals.json` 参与同一次审查。基线或 ID 不匹配时检查仍会失败。旧的删减记录不能批准其他变更。

## 构建与验证

用 `bun run check:all` 验证生产文件和交互。项目初始数字取自构建期数据，筛选后按当前显示的条目更新。单测用独立样本检查 0、1、4 个项目及馆藏，以及 0、1、8、50 篇博客。每次构建使用独立临时目录，数据或渲染失败保留已完成的产物。发布、快照和回退见 [版本保护说明](release-safety.md)。
