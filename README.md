# knot-site

Landing page for [Knot](https://github.com/raultov/knot) and [Knot Server](https://github.com/raultov/knot-server).

## Stack

- **Vite** + **React 19** + **TypeScript**
- Plain CSS (no frameworks), design tokens in `src/styles/global.css`
- Responsive dark theme
- Optimized for Core Web Vitals (preloaded LCP image, GPU-composited animations, reduced CLS)

## Development

```bash
pnpm install
pnpm run dev
```

## Build

```bash
pnpm run build
```

`build` runs `tsc && vite build`. The `prebuild` hook runs two build-time generators
(warn-and-keep-previous on failure):

- `scripts/fetch-updates.mjs` — fetches the CHANGELOG and GitHub Releases API of `raultov/knot`
  and `raultov/knot-server`, parses them with two grammars, and writes
  `src/data/updates.json` (the Updates section feed). Per-repo failure tolerance: a repo whose
  fetch fails reuses its committed entries (flagged `stale: true` and listed in the feed's
  `staleRepos`, surfaced by the MCP `get-latest-releases` tool), so a transient CI error can
  never silently drop a repo from the feed. The script exits 1 only when a failed repo has no
  previous data to fall back on; if every fetch fails and no previous file exists, an empty
  feed is written so the React bundle can still compile. When `GITHUB_TOKEN` is set (the
  release-feed workflow does) both requests are authenticated, so the shared runner IPs
  cannot exhaust the 60 requests/hour unauthenticated quota.
- `scripts/generate-agent-assets.mjs` — generates the agent-facing assets from the SAME
  `src/data/*` layer that feeds the UI (loaded via esbuild bundle + `data:` URL import):
  - `public/llms.txt` (H1, Markdown links, substantial content — Lighthouse
    _Agentic Browsing_ requirement)
  - JSON-LD (`Organization` + two `SoftwareApplication`) injected into `index.html`
    between the `json-ld:start` / `json-ld:end` markers
  - `public/sitemap.xml` with a `<lastmod>` of the build date

`scripts/sync-release-feed.mjs` (`pnpm sync-release-feed`) is the same two generators plus
the version bump, wired for CI: it re-runs `fetch-updates`, waits for an expected upstream
version, and — only when the feed entries actually changed — bumps the patch version of
`package.json`, regenerates `llms.txt`, `index.html` and `sitemap.xml`, and prints the commit
message and `changed`/`message`/`app_version` step outputs. `scripts/release-feed.mjs` holds
its pure helpers (`latestVersions`, `hasVersion`, `entriesEqual`, `changedRepos`, `bumpPatch`,
`buildCommitMessage`), covered by `test/release-feed.test.mjs`. See
[Automated release feed](#automated-release-feed).

Preview the production build locally:

```bash
pnpm run preview
```

Output goes to `dist/`.

## Data layer

`src/data/*` holds pure, serializable data (no React, no JSX) consumed by four consumers:
the React components, the Web-MCP tools, `llms.txt`, and JSON-LD. Icons live in
`src/icons/` as `Record<FeatureId, ReactNode>` — adding a feature without an icon is a
compile error. Commands and URLs shared by several components live in `src/data/site.ts`.

`src/data/serverFeatures.ts` also exports `mcpEndpointTools`: the seven tools `knot-server`
serves at `POST /mcp` since knot-server 0.6.0 (it is an MCP server as well as a REST API;
`list_endpoints` joined in 0.9.0).
The endpoint URL and the client configuration snippet live in `src/data/site.ts`
(`mcpEndpointUrl`, `mcpClientConfig`); both the Knot Server section callout and installation
step 5 render them, so the URL is declared once.

`src/data/tokenEfficiency.ts` mirrors the measured token-efficiency table published in
the knot and knot-server READMEs (91.3% fewer tokens / 11.5× cheaper than grep + reading
the source, across fourteen real tasks: code discovery, callers, explore, endpoints, deps and repos). It feeds the Token Efficiency section
below the Hero, the Hero proof badge, `llms.txt` and the meta description. When the
benchmark is re-run upstream, update the rows, the total and the corpus here.

## Web-MCP

The site is fully conformant with the W3C CG WebMCP best practices and Chrome security guidance (see `docs/web-mcp-implementation-plan.md` and `docs/web-mcp-implementation-outcome-phases.md`):

- **Chrome Origin Trial**: Activated for `www.knot.kz` via `<meta http-equiv="origin-trial">` in `index.html` and `public/404.html`, as well as the `Origin-Trial` HTTP header in `public/_headers`.
- `src/toolcore/` — shared tool core (`types.ts`, `format.ts`, `schemas.ts`, `definitions/`, `index.ts`). Contains the 4 transport-agnostic tool definitions shared between the in-browser WebMCP client registry and the `/mcp` server endpoint.
- `src/webmcp/` — types (`document.modelContext` / `navigator.modelContext`, optional on purpose so every consumer
  must feature-detect), `useWebMcp` registration hook (tab-bound `AbortController`
  lifecycle), JSON Schemas (`schemas.ts`), `toWebMcpTool` adapter (`adapters/toWebMcpTool.ts`),
  the tool set (`registry.ts`) and the invocation log (`invocationLog.ts`, circular buffer
  - `withLogging` decorator).
- `src/webmcp/tools/` — WebMCP-specific tools: `get-install-command` (mutates page UI
  state: switches install tab and scrolls; explicitly declares `readOnlyHint: false`), and
  `copy-install-command` (guarded by a consent modal; declares `consequentialHint: true`).
  Combined with the 4 portable tools from `src/toolcore/`, six tools are registered on every page (`useWebMcp` in `App`); each invocation is recorded
  in the invocation log (`invocationLog.ts`).

## MCP Endpoint (`/mcp`)

`functions/mcp.ts` implements a dual-era, stateless Streamable HTTP MCP server endpoint mounted at `https://www.knot.kz/mcp`.

> This is _this site's_ endpoint — it answers questions about the product. It is unrelated to
> `knot-server`'s own `/mcp` endpoint (which queries an indexed codebase); that one is product
> content, documented in the Knot Server section and installation step 5.

- **Transport & Architecture**: Operates as a stateless Cloudflare Pages Function. Complies with the **MCP 2026-07-28** specification (stateless, `server/discover`, per-request `_meta`, strict `MCP-Protocol-Version` / `Mcp-Method` / `Mcp-Name` header validation — missing or mismatched headers return `-32020`, missing required `_meta` fields return `-32602` — HTTP 404 for unknown methods) while supporting **legacy Clients** (`2025-11-25`, `2025-06-18`, `2025-03-26` via `initialize` handshake and HTTP 200 responses).
- **Portable Tools (4 exposed)**:
  - `list-supported-languages`: programming languages and file formats indexed.
  - `compare-knot-editions`: comparison of Knot CLI vs Knot Server.
  - `search-knot-capabilities`: keyword search over features and capabilities.
  - `get-latest-releases`: latest releases and CHANGELOG links. MCP projection appends an explicit untrusted content disclaimer (`mcpDescriptionSuffix`) to the description because MCP's `ToolAnnotations` schema lacks `untrustedContentHint`.
- **Excluded Tools (3 omitted & why)**:
  - `get-install-command`: omitted because its WebMCP behavior mutates in-browser page UI state (`installationStore` tab switch and `scrollToInstall()`).
  - `copy-install-command`: omitted because its WebMCP behavior requires transient user activation and an in-browser consent modal for `navigator.clipboard.writeText`.
  - `contact-knot-team`: omitted because its declarative WebMCP behavior relies on the human user clicking the form's submit button.
- **Security & Origin Allowlist**: Enforces `Origin` header validation against `https://(www.)knot.kz` and allowed local dev origins. Requests with missing `Origin` (e.g. Claude Code, opencode) are permitted. Rejections return HTTP `403` **without** a `WWW-Authenticate` header to prevent client OAuth fallback loops.
- **Security & Annotations**: `get-latest-releases` declares `untrustedContentHint: true` because
  release summaries originate from GitHub CHANGELOG markdown (external data). `copy-install-command`
  declares `consequentialHint: true`. Read-only tools declare `readOnlyHint: true`. Tools default to same-origin exposure (`exposedTo` left unset).
- **Token Efficiency & Budgeting**: Output responses are formatted in compact JSON (`jsonText`).
  Every tool output is guaranteed to fit within our 1,350-character internal target (90% of Chrome's 1,500-char budget limit). `jsonTextFitting` provides structural safety for list outputs.
- **Strict Code Validation**: Inputs like `get-install-command`'s resource tuning (`cores: 1–64`, `ramGb: 1–128`) are validated strictly in execution code, returning actionable error messages so AI models can self-correct.
- **Install tuning**: `get-install-command`'s optional `tuning` only applies to `knot-server` with method `docker` (install commands are machine-independent); any other combination is rejected with an error instead of being silently ignored. `cores` sets `KNOT_SERVER_RAYON_THREADS`; `ramGb` picks one of knot-server's documented profiles (under 2 GB low memory `16/1`, 2–4 GB balanced `32/2`, 5+ GB max throughput `128/4`, knot-server's defaults for `BATCH_SIZE`/`INGEST_CONCURRENCY`).
- **Budget Guard & Snapshot Auditing**: `pnpm audit:webmcp` (invoked automatically during `pnpm prebuild` and CI) verifies tool name length (≤30), description length (≤500), parameter description length (≤150), output size budgets, description overlap, and runs Nivel-A golden snapshots.
- **DevTools Debugging**: In DEV builds, `window.__knotWebMcp` exposes `{ tools, invocationLog }` in the browser console for manual inspection.
- The **Contact** form is declarative Web-MCP (`toolname`, `tooldescription`,
  `toolparam*` attributes — passed through JSX spreads). No `toolautosubmit`: the human
  always presses Send. The `company_website` field is a honeypot with an explicit
  `toolparamdescription` instructing agents NOT to fill it, turning it into an AI honeypot
  as well as a classic scraper trap.
- **Contact tool result**: when `SubmitEvent.agentInvoked` is `true` (an agent filled the
  form, even if the human pressed Send), `onSubmit` calls `preventDefault()` +
  `respondWith()` and POSTs the same `FormData` with `fetch` instead of navigating — a
  navigation would destroy the document and leave the invocation `Pending`. The outcome is
  read from the followed 303's `?contact=` param, shown inline, and returned to the agent as
  a sentence (sent / what to fix / retry later). Human-only submissions keep the native,
  JS-free POST + 303 flow.
- **Trust boundary**: `copy-install-command` shows an in-page consent modal
  (`src/state/consentStore.ts` + `ConsentModal.tsx`). Chrome's `ModelContext` currently exposes
  only `registerTool` / `getTools` / `executeTool` / `ontoolchange` — there is no
  `requestUserInteraction()` yet — so the modal is the entire trust boundary. `clipboard.writeText`
  requires transient user activation, so consent is a technical requirement, not ceremony.
- `Contact.css` styles the `:tool-form-active` / `:tool-submit-active` pseudoclasses with
  `@supports` fallbacks and `prefers-reduced-motion` support.

## Contact form backend

`functions/api/contact.ts` is a Cloudflare Pages Function (same origin, so the CSP in
`public/_headers` needs no changes). Native form POST → `formData()` → honeypot check →
server-side validation → Resend email → `303 See Other` to `/?contact=ok|invalid|error#/contact`.
Agent-invoked submissions hit the same endpoint via `fetch` (multipart `FormData`, same-origin
so `connect-src 'self'` holds) and read the status from the redirected URL.

Required environment variables in Cloudflare Pages:

- `RESEND_API_KEY` — Resend API key (the `knot.kz` domain must be DNS-verified in Resend)
- `CONTACT_TO_EMAIL` — recipient address

Without these, `POST /api/contact` returns `503 {"error":"not-configured"}`.

Configure them either in the Cloudflare dashboard
(Pages → `knot-site` → Settings → Environment variables → Production) or from the CLI:

```bash
pnpm dlx wrangler pages secret put RESEND_API_KEY --project-name=knot-site
pnpm dlx wrangler pages secret put CONTACT_TO_EMAIL --project-name=knot-site
```

Re-deploy after adding the secrets — `wrangler pages secret put` only writes them, it does not
redeploy.

Rate limiting for `/api/contact` is configured as a rule in the Cloudflare dashboard
(the function is stateless). `functions/` is typed with `@cloudflare/workers-types` and
checked by `pnpm typecheck:functions` (also in CI; the root `tsc` only covers `src/`).

## Lighthouse / Agentic Browsing

```bash
pnpm run audit:agentic [url] [phase]
```

Runs Lighthouse in a clean headless profile with `--disable-extensions` (extensions were
the source of a false-positive `Accessibility tree` failure) over five categories
(agentic-browsing, performance, accessibility, best-practices, seo) and writes the
Reports written to `.lighthouse/<phase>/`. Without arguments it audits the local `vite preview`
build. See `docs/web-mcp-implementation-outcome-phases.md` for the per-phase history.

Two known production-only findings, both outside this repo:

- _Uses deprecated APIs_ (Shared Storage / Protected Audience / `StorageType.persistent`)
  comes from Cloudflare's edge-injected `cdn-cgi/challenge-platform/scripts/jsd/main.js`
  (JavaScript Detections). Disabling that toggle in the Cloudflare dashboard (Security → Bots)
  removes the warnings; there is nothing to change in the code.
- The _Accessibility tree is not well-formed_ failure only appears when auditing from a
  regular browser profile: it is caused by an extension-injected element (GUID tag name,
  `tabindex="1"`), which is why this script runs with `--disable-extensions`.

## Assets

Marketing media lives under `public/`:

- `demo-cli.gif` / `demo-mcp.gif` — CLI and MCP recordings (served from this repo).
- `demo-graph.gif` — Knot Server Graph Viewer recording (served from this repo).
- `screenshot-graph.webp` / `screenshot-swagger.webp` — static captures of the Graph Viewer and Swagger UI.
- `logo-dark*.webp`, `favicon-32.webp` — branding.
- `og-image.png` — 1200×630 social preview, generated by `scripts/generate-og-image.mjs`.

To re-export the static screenshots after a UI change, place the corresponding
`public/screenshot-graph.png` / `public/screenshot-swagger.png` files and run:

```bash
pnpm run optimize-images
```

(The chain also regenerates `og-image.png`.)

## Deployment

Cloudflare Pages deploys from this repository (dashboard integration). The site is a
static SPA: `public/_headers` sets the CSP (`script-src 'self'` — no inline scripts, no
third-party runtime requests; `form-action 'self'` — the contact form may only post to
the same origin), `public/404.html` is served for unknown routes, and
`functions/api/contact.ts` is the only backend.

## Automated release feed

`.github/workflows/update-release-feed.yml` keeps the release-derived content of the site
(`src/data/updates.json`, `public/llms.txt`, the JSON-LD versions in `index.html`,
`public/sitemap.xml`) in sync with `raultov/knot` and `raultov/knot-server`, without a manual
`feat(updates): ...` commit per release.

Triggers:

- `repository_dispatch` with `event_type=upstream-release`, sent by the `notify-site` job of
  each Rust repo's `release.yml` once its GitHub Release is published, with
  `client_payload={repo, version}`
- `workflow_dispatch`, optionally with a `repo` and an expected `version`
- a daily `schedule` (`17 6 * * *`) as a safety net for a failed dispatch or an expired token

The job runs `scripts/sync-release-feed.mjs`, which retries up to 5 times (60 s apart) while
the expected version is missing from the feed, because `raw.githubusercontent.com` can serve
the previous CHANGELOG for a few minutes after the tag. Failures that leave the feed stale
(`staleRepos`, a non-zero `fetch-updates`) exit 1 rather than committing. When the entries are
unchanged the job restores the committed feed byte for byte and stops, so the daily run leaves
no diff.

When something did change, the job runs the checks of `ci.yml` (lint, tests, WebMCP budget,
`tsc`, `vite build` without the `prebuild` hook, `typecheck:functions`) and then commits the
five generated files to `master` directly, with the same message shape as the manual commits
(`feat(updates): update release feed to knot v1.16.2 and knot-server v0.10.3, bump to v0.8.23`).
Cloudflare Pages picks that push up. A push made with `GITHUB_TOKEN` does not trigger other
workflows, which is why the checks run inside this job.

Setup, per Rust repo (`raultov/knot`, `raultov/knot-server`) — a fine-grained PAT scoped to
`raultov/knot-site` with `Contents: Read and write` (the permission `/dispatches` requires),
stored as the `KNOT_SITE_DISPATCH_TOKEN` secret. Fine-grained PATs expire (365 days at most);
the daily cron covers the gap until the secret is renewed. To re-run a missed release by hand:

```bash
gh workflow run update-release-feed.yml -f repo=knot -f version=1.16.2
```

## License

MIT © raultov 2026
