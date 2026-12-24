# 数据访问边界（第三阶段）

状态：2026-12-23，第三阶段本地迁移完成：藏馆使用浏览器数据适配层；项目页由 `src/data/projects.json` 在构建期生成；博客保留 HTML 数据源，由适配器派生 prefetch/sitemap 清单并校验。页面输出与迁移前逐字节一致。
范围：只使用本地文件作为数据源；不引入框架、后端、API、数据库或服务端写入，不改 URL、DOM 结构和博客编辑器的逐字节契约。

## 目录与职责

- `src/pages/archive/archive-store.js`：藏馆数据的契约校验与只读适配层，浏览器与构建脚本共用。
- `scripts/data/archive.mjs`：构建/测试侧绑定，暴露 `validateArchiveData()`、`createArchiveAdapter()`。
- `src/data/projects.json`：项目域唯一数据源（仅构建期使用，不发布到 `dist/`）：4 个分类入口、3 条项目索引行、1 张工作卡片。
- `scripts/data/projects.mjs`：项目数据契约只读适配器，解析 `src/data/projects.json`。
- `scripts/data/project-render.mjs`：把项目数据生成为 `/project`、`/work` 现有 HTML 片段；页面源里用 `<!-- @projects:... -->` 标记。
- `scripts/data/html.mjs`：博客适配器使用的只读 HTML 解析小工具。
- `scripts/data/blog.mjs`：博客只读适配器，解析 `blog.html` 与文章文件，派生 prefetch / sitemap 清单。
- `tests/archive-data-contract.test.js`、`tests/blog-data-contract.test.js`、`tests/projects-data-contract.test.js`、`tests/project-data-render.test.js`、`tests/build-failure.test.js`：真实内容、损坏数据、渲染、构建失败保护测试。
- `tests/fixtures/archive-sample.json`、`blog-sample.json`、`projects-sample.json`：从真实内容截取的契约样本。

## 盘点

| 域 | 数据位置与形状 | 生产者 | 消费者 | 路由 |
| --- | --- | --- | --- | --- |
| 藏馆 | `src/pages/archive/archive-data.js` 的 `window.ARCHIVE_DATA`：`books`（3 本）、`thoughts`（6 本）、`resources`（6 条：AI 3、工作方法 3） | 手工维护的 JS 对象 | 构建期契约校验；浏览器 `archive.js` / `archive-grace.js` 经 `ArchiveStore` 读取 | `/archive`、`/archive/reading`、`/archive/thought`、`/archive/ai`、`/archive/tools`、`/archive/book/:id`；`/Archive` 301 |
| 博客 | `src/pages/blog/blog.html` 的 7 张 `.blog-card`；`src/pages/blog/articles/<slug>.html` 7 篇正文 | 博客编辑器直接写 HTML；列表手工维护 | 构建期适配器校验/派生；HTML 逐字节复制；浏览器静态页面 | `/blog`、`/blog/<slug>`；下架文章由 `_routes.json` + `_worker.js` 返回 410 |
| 项目 | `src/data/projects.json`：`hubs` 4、`index` 3、`workCases` 1；`work/thordata/` 案例页；`product.html` 产品页 | 手工维护 JSON（仅构建期） | 构建期契约校验 + `project-render.mjs` 生成 `/project`、`/work` 的入口/索引行/工作卡片；`project.js` 继续只读 DOM 操作 | `/project`、`/work`、`/work/thordata`、`/product` |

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

`archive.js` 只从 `STORE` 取列表、对象和计数；`archive-grace.js` 通过参数接收 `STORE`。`archive.html` 按顺序加载 `/archive-store.js`、`/archive-data.js`、`/archive-grace.js`、`/archive.js`。

## 博客契约（保守只读适配）

- 每条列表卡片解析为 `slug`、`path`、`href`、`title`、`summary`、`tag`、`date`、`readingTime`、`pinned`；数组顺序即页面展示顺序。
- `href` 必须是 `/blog/<slug>`，slug 只允许小写字母、数字和连字符且唯一；标题、摘要、标签、阅读时长必填；日期必须是合法的 `YYYY-MM-DD`。
- 列表与 `src/pages/blog/articles/<slug>.html` 必须一一对应；文章 `canonical` 必须指向 `https://hogrush.cc/blog/<slug>`，`article:published_time` 必须与列表日期一致。
- 适配器从记录派生 `prefetchPaths()` 与 `sitemapUrls()`，构建期据此核对 `blog.html` 的 prefetch 链接集合与 `sitemap.xml` 的博客 URL 集合；`_routes.json` 里的下架博客路由不得与已发布 slug 冲突。
- 不改博客 HTML：`blog.html` 与 7 篇文章继续逐字节复制到 `dist/`，不触碰编辑器读写 API。列表 HTML 仍是编辑器和页面维护的源；没有改成自动生成列表卡片。
- 失败策略：构建期 `validateBlogData()` 列出全部错误并终止构建；浏览器页面无新增运行时依赖。

## 项目契约（数据驱动渲染）

- 数据文件 `src/data/projects.json` 顶层是对象，含数组 `hubs`、`index`、`workCases`；构建产物中不得出现该文件。
- 分类入口：`work`、`product`、`lab`（按钮 `po-hub-lab`）、`archive` 四类齐全且不重复；`link` 类型目标必须是对应站内页面且源文件存在，`button` 类型必须为 `po-hub-lab`。
- 项目索引行：`number`（两位数字、唯一）、`cat`（`work|product|lab|archive` 且有对应分类入口）、`href`（站内路径、唯一且页面源存在）、`title`、`summary`、`type` 必填。
- 工作卡片：`live: true`、编号两位唯一、标题/导语/链接必填，链接必须是 `/work/<slug>` 且页面源存在；`meta` 与 `facts` 非空且每项 label/text 完整。
- 交叉校验：每个 `work` 索引行的 `href` 必须有对应工作卡片，每张工作卡片也必须出现在项目索引中。
- 渲染：`project.html` 的 `<!-- @projects:hubs -->`、`<!-- @projects:index -->` 与 `work.html` 的 `<!-- @projects:work-cases -->` 由 `renderProjectMarkup()` 替换；生成文本做 HTML 转义；标记缺失、重复或多出会直接中止构建。
- 页面源文件不再包含项目行/分类入口/工作卡片数据；`*_sample.json` 等测试 fixture 不参与生产。
- 注：`/project` 的两个精选作品大卡片（视觉封面、翻译演示等）仍作为页面版式保留，不在本次数据文件范围内。

## 构建顺序与安全边界

构建入口依次执行：文件映射与必需文件检查 → `validateArchiveData()` → `validateBlogData()` → `createProjectAdapter()` → 在 `.dist-staging/` 生成全部页面与资源 → 全部成功后才用原子换名替换 `dist/`（旧 `dist/` 保留为 `.dist-previous/` 直至换名成功）→ 删除临时目录。
任何验证或渲染错误只清理 `.dist-staging/`，原来的 `dist/` 保持完整，不产生半成品页面；两个临时目录已加入 `.gitignore`。

## 异常与降级约定

- 构建期：任一域数据缺失、格式坏、字段缺、编号/slug 重复、链接或页面源丢失，均列出全部错误并退出非 0，且不动原 `dist/`。
- 浏览器期：藏馆数据缺失/损坏时沿用“馆藏未能加载 / 重试”面板；`archive-store.js` 或数据脚本加载失败同样进入重试面板；无 JS 时 `/work`、`/project` 内容保持可见（第一阶段的 `guarded-reveal` 机制）；首页共享脚本失败时保留降级路径。
- 兼容性：URL 大小写/尾斜线解析沿用原行为；旧指纹资源与旧 Three.js 路径仍保留/重定向；博客历史下架路由继续由 Worker 返回 410。

## 回滚与验证

- 逐域回滚：项目域可单独撤回 `src/data/projects.json`、`project-render.mjs`、`project.html`/`work.html` 标记及构建接入，恢复为源代码内联数据；博客/藏馆可分别撤回对应适配器改动；整体可回到 `backup/pre-refactor-13d226e`。
- 已执行：`bun run check`（83 项单测 / 26 文件，`bun run lint`）；`site-regression --all`（54 个浏览器场景：18 × 3 引擎）；`home-regression --all`（19 个场景）；响应式与视觉/性能对照见最终交付报告。
- 新增失败场景：`build-failure.test.js` 在临时副本中验证数据校验失败和渲染阶段失败都不会破坏原 `dist/` 或遗留 staging；藏馆空列表、坏语法、重复 ID，博客空列表、重复 slug/缺失文章/过期路由，项目坏 JSON、空列表、重复编号/链接、断链均有单测覆盖。
