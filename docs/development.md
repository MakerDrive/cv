# CV

Static CV, portfolio, and blog site built with JSDA-Kit and prepared for GitHub Pages deployment.

## Stack

- JSDA-Kit for static site generation and optional dynamic routes.
- Symbiote.js web components with SSR support.
- npm with `package-lock.json`.
- Local production builds; GitHub Actions only uploads and deploys prepared files.

## Development

```bash
npm ci
npm test
npm run build
```

The production build is written to `dist/`.

The CV theme adapts the free Notchset source styles from Beautiful UI, including
its light/dark palettes, Archivo display, Inter reading, and Martian Mono fonts, button plates, focus
corners, link rules, and motion timings. Fonts are self-hosted. The source values
are mapped through public Cascade token overrides: colour, contrast, geometry,
typography, and motion controls continue to work. Reduced-motion preferences are
respected. Layout frames and header/menu buttons use ink outlines, neutral hover
and inverted active states. Composition uses a compact navigation column, a 2:1 content/graph
split, a 64px header, 24px reading padding, numbered section captions, and
frame corner marks. The implementation stays in CV; Workspace components are unchanged.

Consumer presets live in `src/static-pages/data/portfolioThemeDefaults.js`, the
palette/fonts/control styles in `src/static-pages/css/notchset*.css.js`, and the
Cascade adapter in `src/static-pages/js/notchset-theme/index.js`. A previously
saved theme takes precedence within the same build. Each new local JSDA build
generates one shared UUID in the page metadata and asset URLs. On its first
visit, the site clears the active Cascade parameters and geometry register
before loading the theme controls. Language, layout state and named theme
presets remain intact. Reloads and page navigation within that build preserve
subsequent theme edits; Reset to defaults is also available manually.
Source attribution and licences are in `third-party-notices.md` and are
included in the published site at `licenses/notchset.txt`.
Component mappings, motion behavior and ownership are documented in
[`docs/theme-adaptation.md`](theme-adaptation.md).

## Runtime Markdown pages

Pages that provide `MD_URL` use the client-side `<markdown-viewer>` component. The
page shell is generated during the build, while the Markdown source is fetched
and converted in the browser with `jsda-kit/iso/md2html.js` after the page opens.
This keeps the GitHub Pages deployment static and avoids embedding the remote
Markdown document into the generated HTML. The renderer is built as the separate
JSDA entrypoint `dist/js/markdown-viewer/index.js` and loaded through its runtime
URL only when a page contains `<markdown-viewer>`; it is not part of the primary
`dist/js/index.js` bundle.

Portfolio project articles, Pulse publication bodies, and the permanent
direction sections follow the same static runtime model. Their localized sources
live under
`src/static-pages/copy-content/{projects,publications,directions}/<slug>/<locale>.md`.
JSDA copies that directory to `dist/content/` without bundling it. The portfolio
bundle contains only navigation, localization, relation, and SEO metadata; it
fetches the selected Markdown asset on demand, cancels stale navigation
requests, and passes the loaded source to the Symbiote source viewer. The
viewer keeps rendered/source modes and composes media and feed content slots
after the requested article arrives.

## Permanent directions

The practice areas (systems engineering and integration, applied AI
infrastructure and agent delegation, process automation and verification) are
permanent sections under `/cv/directions/`, not Pulse publications. They are
registered in `src/static-pages/data/portfolioDirections.js` and reuse the
existing entry registry: the same navigation tree, graph, search exports, and
social-card manifest that serve projects and skills. Each direction links to the
projects it is evidenced by and to the Skills pages that carry the tooling
detail. Pulse keeps the dated stream; the four 2026-11-11 articles became the
source text of these sections and their permalinks are retired into the new
addresses.

For local static development with a watcher:

```bash
npx jsda ssg
```

For the dynamic JSDA server:

```bash
npx jsda serve
```

The default dynamic server port is `3000`.

## CV Show

The show is authored as the ShowMD scene catalog and compiled before the site build;
see [`docs/cv-show-authoring.md`](cv-show-authoring.md) and
[`docs/showmd-format.md`](showmd-format.md). Audio arrives as recorded clips with
their Whisper alignment; producing audio is outside this repository.

## Social cards

The build derives social cards from the project and publication registries. Each
published Pulse article, project, profile, skill, and portfolio index page gets
a 1200×630 PNG for `og:image` and `twitter:image`. The renderer tries catalog media associated with the page or
its project; the project cover is the last source. If those sources are
unavailable, it uses the same framed template with a geometric illustration.
Every card uses the site's light Notchset palette, Archivo display type, Martian
Mono labels, ink frames and orange accent. The renderer reads palette and type
parameters from the shared theme and measures real glyph advances to keep
titles complete. Fonts are rendered as paths, independent of system fonts.

```bash
npm run render-social-cards
npm run publish-social-cards
```

`render-social-cards` writes the generated files under the ignored
`cit/cit-store/social/` directory. Normal builds copy them to
`dist/social-cards/`, so a card that has not been uploaded yet has a deployable
local URL. Its content hash versions the image URL; an older CDN mapping is
used only when it matches the generated bytes. A normal `npm run build`
regenerates the entire registry automatically, without a CDN upload.
`publish-social-cards` uploads content-addressed versions to CIT and rewrites the
generated `cit/social-cards.json` map. Superseded objects remain available for
30 days. A later sync deletes an expired object only when no current card map
entry references it.

## GitHub Pages

All generation and production verification run locally. To build and publish:

```bash
npm ci
npm run deploy:pages
```

`deploy:pages` runs the complete build, including social cards, and stops on any
build or verification failure. It copies only `dist/` into a temporary Git
checkout and pushes the prepared site to `gh-pages` without force. The temporary
checkout is removed afterwards; the source checkout and its changes stay intact.
The published files reflect the current local source, including uncommitted edits.
Git authentication and commit identity must be configured locally.

The workflow at `.github/workflows/deploy-pages.yml` runs when `gh-pages` changes
(or on manual dispatch). It uploads the prepared files and deploys them to GitHub
Pages; it never installs dependencies or builds the site. The workflow must be
present on the default branch before the first local publication. GitHub Pages
must use GitHub Actions as its deployment source.

## Production Build Contract

The production build runs as a self-contained, native bundle located in `dist/`. It enforces the following production invariants:

- **Self-contained execution assets**: The executable asset inventory is defined in `scripts/verify-production-build.js`. The Markdown viewer, CV Show player, live-observation tools, and Notchset Cascade adapter are independent JSDA bundles; localized Markdown remains non-executable content under `dist/content/`.
- **No Import Maps or external library CDNs**: The HTML files contain no `<script type="importmap">` or static jsDelivr/unpkg library mappings, and no raw package directories or copies (e.g. no `node_modules` inside `dist`).
- **No static JS imports**: Emitted JavaScript files contain no statically resolvable import statements (e.g., zero parser-visible import records from packages like `@symbiotejs/symbiote`).
- **Main bundle budget**: `dist/js/index.js` must satisfy the raw and gzip limits defined in `scripts/verify-production-build.js`.
- **Local Font Assets**: Material Symbols, Archivo Variable, and Martian Mono Variable are served locally; the CSS does not request Google Fonts.
- **Deliberate limits**: Provider-controlled media (like YouTube video players) or dynamic IMS media spots remain network-backed.

## Build Verification

A fail-closed verifier script validates all production invariants:

```bash
node scripts/verify-production-build.js
```

This verifier recursively inspects HTML pages, checks CSS files, validates all
the localized runtime Markdown inventory derived from the project and publication registries, verifies the Markdown renderer/main-bundle
boundary and size budget, and uses `esbuild` to verify that JS files contain zero
parser-visible import records.

Before publishing, create the GitHub repository and confirm that `homepage`, `repository.url`, and `project.cfg.js` sitemap `baseUrl` match the final GitHub Pages URL.

## Project Layout

- `src/static-pages/` - static pages used by the GitHub Pages build.
- `src/dynamic-pages/` - optional dynamic routes for the JSDA server.
- `src/ui-components/` - reusable web components.
- `src/common-styles/` - shared CSS modules and design tokens.
- `project.cfg.js` - JSDA build and routing configuration.
- `cit-config.json` - Cloud Images Toolkit configuration.

## Verification

```bash
npm test
npm run build
npm audit
```
