# AGENTS.md — HogRush 个人站

仓库 `HogRush/personal-site`（分支 `main`），Cloudflare Pages 项目名 **`hogrush`**，线上 https://hogrush.pages.dev （自定义域 https://hogrush.cc 服务同一份部署）。
旧的 `personal-site` Pages 项目已删除，**不要重建、不要把部署指回它**。

**域名口径**：仓库入口与对外分享用 `hogrush.pages.dev`，`hogrush.cc` 作为自定义域同样可访问。站点里 `<link rel="canonical">`、`og:url`、`sitemap.xml` 目前写的是 `hogrush.cc`——改域名口径必须三处一起改，只改 README 会造成文档与代码不一致。

## 结构

编辑 src/ 下的 pages/、shared/、effects/、assets/、config/。scripts/build.mjs 按原网址复制到 dist/，每次重新生成该目录。新增路径时检查映射。在仓库根目录运行 bun run test 或 bun run check 会先生成 dist/ 再测试。

子页面有自己的样式表：改样式前先 grep 该页的 CSS，不要假设规则都在 `styles.css`。

## 首页发布回归

- 每次改首页或影响首页的共享样式、脚本、特效和构建逻辑，都须在发布前运行 `bun run check:home`，失败先修复。新环境先 `bun install --frozen-lockfile`，再 `bunx playwright-core install chromium webkit firefox`。只测构建产物，不改 8001。
- 首页互动音效：`src/effects/home/hog-v1/{sounds.js,clips.js,foley-136b16c6ee.mp3,foley-credits.txt}` 由 `play.js` 打进 `play-<hash>.js`；`#home-sound` 开关存 `localStorage.hogrush.home.foley`；`hogrush:glass-split` 在音效关闭或 foley 未就绪时不得 `preventDefault`（保留 rift 原声回退）；`hogrush:wall-impact` 携带 `echo {tremor:450,crack:650}` 与 `impactAt` 对齐裂痕与音效；改 `rift.js`/`rift.css` 必须同步 bump `src/pages/home/index.html` 的 `?v=` 与 `tests/rift-effects.test.js`；foley 在页面 load 后才空闲预热，首次手势会提前解锁。
- 多个 agent 可能同时改同一仓库：上线前从独立 git worktree 构建明确的 commit，勿把别人未提交的工作区改动打进 dist。
- `scripts/home-regression.mjs` 在三引擎检查导航、触摸、键盘、无脚本、加载失败和减少动态；另用 Chromium 跑开场、标题、签名、四卡、页脚、响指时停与回溯、终局、冲锋和穿越。保留 19 个灰化目标；有意改变目标时先核实每个元素身份和恢复行为，不以改断言代替验收。
- 对照改前与改后 1440/390 的亮暗首屏和实际改动区域，核对窄屏及 768/769 断点、横向溢出、手套避让和浏览器报错；生产验收对照 HTML 与所有变更资产的版本和哈希。自动检查不能替代真机触感、音效与构图复核。

## 部署

```bash
set -a; . "$HERMES_HOME/.env"; set +a
cd ~/personal-site
git add <按文件名逐个添加>          # 不要 git add -A，.wrangler/ 必须保持未跟踪
git commit -m "..."
bun scripts/build.mjs && bunx wrangler pages deploy dist --project-name=hogrush --branch=main
```

- 只发布 dist/，不要发布仓库根目录。部署上传的是 **dist/ 工作树**，不是提交内容：未提交的改动也会上线，`git status` 干净也不代表部署成功。
- 部署后两层都验：`git log --oneline -1` 对提交，再对线上抓取新标记字符串。
- 线上核验用 python `urllib` 并带浏览器 UA（默认 UA 会被 403）；`*.pages.dev` 的**带哈希预览域名**在本机 TLS 会失败，用不带哈希的 `hogrush.pages.dev` 或 `hogrush.cc` 验。
- 默认本地提交 + 部署，不自动 `git push`，除非明确要求。

## 运维约定（README 里不再展开，改代码前必读）

- `src/assets/docs/pages/` 只放渲染后的逐页 WebP；原始文档放仓库外被 git 忽略的 `private-originals/`。**只删 HTML 里的下载链接不会让文件下线**，文件仍在 `src/assets/docs/` 里公网可下。
- 两条退役的 Office 路由由 `_worker.js` 处理，返回空 body 的 HTTP 410 + `Cache-Control: no-store`；`_worker.js` 与 `_routes.json` 必须同时发布，部署后不带缓存参数验这两条路径。
- 共享 CSS/JS 以 `immutable` 缓存一年，改文件必须同步改全站 HTML 里的 `?v=` 值，否则老访客拿旧文件。
- 首屏时间停止脚本必须排在 Infinity 之前（`script.js` 里的顺序契约）。
- 改共享 CSS 或页面专属 CSS 前先 grep 该页的样式表，不要假设规则都在 `styles.css`。

## 样式

sitor.cc「暖纸编辑风」，不是赛博朋克。沿用既有配色、字体、间距、圆角与动效，新增页面与现有版式自然衔接。

## 保护

猪头标识、彩蛋、原创动画是项目资产，不得删除、替换或简化；发现问题优先给保留核心设计的改法。

## 8001 本地预览红线

- 端口 `8001` 运行的是「无限手套特效调试台」（目录：`/Users/jiangnanjugu/.gemini/antigravity/brain/8ba87146-a941-4f7f-b908-9232c5c2c72f/scratch/peace-gauntlet`），**绝不允许停止、替换其根目录或改动调试台原有功能**。
- 凡要求“先做到 8001 里预览”，只在该调试台目录下新建独立子目录（如 `home-refresh/`），并在调试台 `index.html` 的「特效总览」按钮栏新增一个同风格入口按钮指向该子目录。
- 预览阶段不修改 `~/personal-site` 主站正式文件，确认方案后再同步主站。
