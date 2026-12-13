# HogRush · Personal Site

The personal website of **Stephen Lee (HogRush)** — a warm-paper editorial design:
off-white paper texture, serif italic display type, caramel accent, and generous
whitespace. Plain static HTML/CSS/JS with no build step, deployed to Cloudflare Pages.

**Live:** <https://hogrush.pages.dev/>

## Stack

- Hand-written HTML, CSS, and vanilla JavaScript — no framework, no bundler, no build step
- Self-hosted fonts (Playfair Display and Inter)
- Inline SVG icons (Lucide-style, `stroke: currentColor`)
- Hosted on Cloudflare Pages

## Structure

[public/](public/) is the Cloudflare Pages document root. Its contents map directly to website URLs.

```text
.
├── public/
│   ├── index.html, styles.css, script.js   # Homepage and shared resources
│   ├── assets/                             # Fonts, images, audio and effects
│   ├── blog/                               # Articles
│   ├── work/                               # Case studies
│   ├── *.html, *.css, *.js                 # Other pages and their resources
│   └── _headers, _redirects                # Cloudflare Pages rules
├── tests/                                  # Bun test suite
├── .gitignore
├── AGENTS.md                               # Maintenance instructions
└── README.md
```

## Local preview and tests

Run these commands from the repository root. Open <http://localhost:8000/> for
a static preview. Cloudflare handles extensionless routes and redirects in production.

```bash
bun test
python3 -m http.server 8000 --directory public
```

## Deploy

Publish only the website directory from the repository root.

```bash
bunx wrangler pages deploy public --project-name=hogrush --branch=main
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
