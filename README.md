# HogRush · Personal Site

The personal website of **Stephen Lee (HogRush)** — a warm-paper editorial design:
off-white paper texture, serif italic display type, caramel accent, and generous
whitespace. Plain static HTML/CSS/JS with a copy-only packaging step, deployed to Cloudflare Pages.

**Live:** <https://hogrush.cc/> · Cloudflare Pages project domain: <https://hogrush.pages.dev/>

`hogrush.cc` is the canonical domain — it is what the `<link rel="canonical">`, `og:url`
and `sitemap.xml` point at. `hogrush.pages.dev` is Cloudflare's own project domain and
serves the same deployment; use it for previewing a build, not for sharing.

## Stack

- Hand-written HTML, CSS, and vanilla JavaScript — no framework, no bundler
- Self-hosted fonts (Playfair Display, Inter and Noto Serif SC)
- Inline SVG icons (Lucide-style, `stroke: currentColor`)
- Hosted on Cloudflare Pages

## Structure

Edit [src/](src/). The packaging script copies files to their original URLs in
`dist/` without changing their contents. Each build replaces `dist/`.

```text
src/
├── pages/     # Page templates, page styles, scripts and articles
├── shared/    # Site-wide CSS and JavaScript
├── effects/   # Home, Infinity, Rift and Zero Minute
├── assets/    # Branding, icons, images, fonts, rendered document pages and downloads
└── config/    # Cloudflare Pages and SEO
```

Only rendered WebP pages belong in `src/assets/docs/pages/`. Keep original
documents outside `src/` in the ignored `private-originals/` directory.
Removing an HTML download link alone leaves the underlying file public.
Deploy `_routes.json` and `_worker.js` together. Only the two retired Office
URLs run the handler, which returns an empty HTTP 410 with `Cache-Control: no-store`.
After deployment, verify both original paths without cache-busting parameters.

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

The site has no runtime package dependencies. GitHub Actions runs the same checks
on pushes and pull requests. For changes to immutable CSS and JS, update the
corresponding `?v=` references before deployment. Keep the time-stop scripts
ahead of Infinity on the homepage.

## Deploy

Publish only the website directory from the repository root.

```bash
bun scripts/build.mjs && bunx wrangler pages deploy dist --project-name=hogrush --branch=main
```

## Theme

The site has a **three-state theme toggle**: `light`, `dark`, and `system`.

- Default is `system`, which follows the visitor's `prefers-color-scheme`.
- Clicking the toggle cycles `system → light → dark → system`.
- An explicit choice is persisted in `localStorage` under the key `theme`.
- An inline script in `<head>` applies the resolved theme before first paint, so there
  is no flash of the wrong theme.
- While in `system` mode, the page reacts live to OS-level theme changes.

## License

© Stephen Lee (HogRush). All rights reserved. The site's text, images, and design are
not licensed for reuse.
