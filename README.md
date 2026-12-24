# HogRush · Personal Site

[![check](https://github.com/HogRush/personal-site/actions/workflows/check.yml/badge.svg)](https://github.com/HogRush/personal-site/actions/workflows/check.yml)

![HogRush — 做点有意思的事 · hogrush.cc](src/assets/branding/readme-banner.gif)

The personal website of **Stephen Lee (HogRush)** — a warm-paper editorial design:
off-white paper texture, serif italic display type, caramel accent, and generous
whitespace. Plain static HTML/CSS/JS with a small Bun build step, deployed to
Cloudflare Pages.

A personal site with a warm-paper editorial feel — for projects, writing, and knowledge worth keeping.

**Live:** <https://hogrush.cc/> · **Pages mirror:** <https://hogrush.pages.dev/>.

## Stack

- Hand-written HTML, CSS, and vanilla JavaScript — no framework, no bundler
- Self-hosted fonts (Playfair Display, Inter and Noto Serif SC)
- Inline SVG icons (Lucide-style, `stroke: currentColor`)
- Hosted on Cloudflare Pages

## Site sections

Six top-level sections. Each is a static page; the archive uses client-side sub-routes.

| Route | What it provides |
| --- | --- |
| `/` | Homepage: the statement hero, project entries, about and contact |
| `/project` | Overview of everything — a quick-switch hub, selected work, and a filterable index of all projects |
| `/work` | Case studies of work projects: the problem, the decisions, the measured outcome |
| `/product` | Independent products, tools and experiments |
| `/archive` | Archive — a browsable library of reading notes, AI workflows and resources |
| `/blog` | Writing about technology, product, AI, creativity and everyday life |

## Structure

Edit [src/](src/). Run `bun scripts/build.mjs` to rebuild `dist/`. The build
expands the three `@layout` includes on `/project`, `/product` and `/work` and
minifies CSS and JavaScript. The `@part` lists in `src/shared/` assemble the
existing `/styles.css` and `/script.js` in the original order without adding
browser requests. Blog HTML is still copied unchanged for the editor. Archive
data is read through `src/pages/archive/archive-store.js`; blog data is validated
and derives its prefetch/sitemap expectations in `scripts/data/blog.mjs`; project
data lives in build-only `src/data/projects.json` and is rendered into `/project`
and `/work` by `scripts/data/project-render.mjs`. See
`docs/data-access-boundary.md` for the domain contracts. Build output is staged
and swapped into `dist/` only after every page and asset succeeds.

The homepage entry scripts, the project/product CSS/JS pilot and the shared
Three.js use filenames derived from their compiled bytes. Legacy project/product
CSS/JS paths remain valid; old Three.js paths redirect to the shared build.
When releasing a change to an existing fingerprinted file, retain the prior
fingerprint files in the release artifact while cached pages can still refer to
those URLs. Do not replace old fingerprint bytes with new content. Each local
build replaces `dist/`.

```text
src/
├── pages/     # Page templates, page styles, scripts and articles
├── shared/    # Ordered CSS/JS entry manifests and source parts
├── layouts/   # Build-only fragments for the three non-blog pilot pages
├── data/      # Build-only project data rendered into /project and /work
├── effects/   # Home, Infinity, Rift and Zero Minute
├── assets/    # Branding, icons, images, fonts, rendered document pages and downloads
└── config/    # Cloudflare Pages and SEO
```

## Local preview and tests

Use Bun 1.4.3 (the CI version) from the repository root. Open <http://127.0.0.1:8000/>.
The preview supports extensionless pages, archive routes and the custom 404.
Set `PORT` to change the port. Restart after source edits to rebuild.
Verify CDN caching and response headers separately on Cloudflare Pages.

```bash
bun install --frozen-lockfile --ignore-scripts  # Development tools only
bun run check  # ESLint, then bun test (rebuilds dist/)
bun scripts/preview.mjs
```

The site has no runtime package dependencies. GitHub Actions runs `bun run check` on
pushes and pull requests. Run `bun run check:pages` for three-engine project and
archive browser checks, or `bun run check:home` for the homepage. Both use the built
site on a temporary local port and require the Playwright browsers listed in AGENTS.md.

## Deploy

Publish only the built directory, from the repository root:

```bash
bun scripts/build.mjs && bunx wrangler pages deploy dist --project-name=hogrush --branch=main
```

Operational rules — retired routes, `private-originals/`, cache versioning, script
order — live in [AGENTS.md](AGENTS.md). Read it before touching anything under
`src/assets/docs/` or the shared CSS and JavaScript.

## Theme

Three-state toggle: `light`, `dark`, and `system` (the default).

- Clicking the toggle cycles `system → light → dark → system` for the current page
  only. Every new page load or visit starts from `system`; the choice is not
  persisted in `localStorage`, and any legacy stored theme key is removed.
- When the active choice is `system`, OS-level theme changes apply live.
- An inline script in `<head>` resolves the theme before first paint, so there is no
  flash of the wrong theme.

## License

© Stephen Lee (HogRush). All rights reserved. The site's text, images, and design are
not licensed for reuse.
