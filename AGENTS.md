# AGENTS.md — HogRush 个人站

仓库 `HogRush/personal-site`（分支 `main`），Cloudflare Pages 项目名 **`hogrush`**，线上 https://hogrush.pages.dev 。
旧的 `personal-site` Pages 项目已删除，**不要重建、不要把部署指回它**。

## 结构

纯静态，无构建步骤。下列路径以 public/ 为站点根目录。测试在仓库根目录运行 bun test。

- 根目录 `index.html` + `styles.css` + `script.js` + `assets/`
- `/project` → `project.html` + `project.css` + `project.js`（`.po-*` 族）
- `/product` → `product.html` + `product.css`（`.ip-*` 族）
- `work.html`、`blog.html`、`archive.html`（`archive.css` / `archive.js` / `archive-data.js`）
- `_headers`、`_redirects` 由 Pages 直接生效；`404.html` 是全站 404

子页面有自己的样式表：改样式前先 grep 该页的 CSS，不要假设规则都在 `styles.css`。

## 部署

```bash
set -a; . "$HERMES_HOME/.env"; set +a
cd ~/personal-site
git add <按文件名逐个添加>          # 不要 git add -A，.wrangler/ 必须保持未跟踪
git commit -m "..."
bunx wrangler pages deploy public --project-name=hogrush --branch=main
```

- 只发布 public/，不要发布仓库根目录。部署上传的是 **public/ 工作树**，不是提交内容：未提交的改动也会上线，`git status` 干净也不代表部署成功。
- 部署后两层都验：`git log --oneline -1` 对提交，再对线上抓取新标记字符串。
- 线上核验用 python `urllib` 并带浏览器 UA（默认 UA 会被 403）；`*.pages.dev` 的带哈希预览域名在本机 TLS 会失败，只验规范域名。
- 默认本地提交 + 部署，不自动 `git push`，除非明确要求。

## 样式

sitor.cc「暖纸编辑风」，不是赛博朋克。沿用既有配色、字体、间距、圆角与动效，新增页面与现有版式自然衔接。

## 保护

猪头标识、彩蛋、原创动画是项目资产，不得删除、替换或简化；发现问题优先给保留核心设计的改法。

## 8001 本地预览红线

- 端口 `8001` 运行的是「无限手套特效调试台」（目录：`/Users/jiangnanjugu/.gemini/antigravity/brain/8ba87146-a941-4f7f-b908-9232c5c2c72f/scratch/peace-gauntlet`），**绝不允许停止、替换其根目录或改动调试台原有功能**。
- 凡要求“先做到 8001 里预览”，只在该调试台目录下新建独立子目录（如 `home-refresh/`），并在调试台 `index.html` 的「特效总览」按钮栏新增一个同风格入口按钮指向该子目录。
- 预览阶段不修改 `~/personal-site` 主站正式文件，确认方案后再同步主站。
