<div align="center">

![HeadlessX Logo](assets/logo-hr.svg)

### Self-hosted operators for website extraction, search, and agent workflows powered by Headfox JS and Camoufox

[![Version](https://img.shields.io/badge/Version-v2.2.1-blue?style=for-the-badge)](https://headlessx.saify.me/docs/self-hosting/overview)
[![Runtime](https://img.shields.io/badge/Bun-1.4%2B-000000?style=for-the-badge&logo=bun&logoColor=white)](https://bun.sh/)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![License](https://img.shields.io/badge/License-AGPL--3.0-blue?style=for-the-badge)](LICENSE)

[Setup Guide](https://headlessx.saify.me/docs/self-hosting/overview) • [API Reference](https://headlessx.saify.me/docs/api-reference/overview) • [MCP](https://headlessx.saify.me/docs/get-started/mcp-setup) • [Contributing](CONTRIBUTING.md)

<a href="https://trendshift.io/repositories/19261?utm_source=trendshift-badge&amp;utm_medium=badge&amp;utm_campaign=badge-trendshift-19261" target="_blank" rel="noopener noreferrer"><img src="https://trendshift.io/api/badge/trendshift/repositories/19261/daily?language=TypeScript" alt="saifyxpro%2FHeadlessX | Trendshift" width="250" height="55"/></a>

</div>

---

<div align="center">

![HeadlessX Demo](assets/demo.gif)

</div>

## What's next (v2.5)

I'm working on HeadlessX v2.5. I know the current dashboard and a lot of the system need a real redesign — cleaner UI, better UX, and a setup that actually fits how people use this with agents. That's what I'm building now.

v2.2.1 is what you run today. v2.5 will replace the playground-style UI and add a proper agent chat that calls operators. Live agentic browser sessions and taught recipes stay in **Helium CLI** — HeadlessX will not ship Interact or YAML workflows. Headed operator work (Google cookie setup, later logins) will still embed **KasmVNC** in the dashboard so keyboard and mouse go into the real browser window. Postgres will ship in Docker only (no Supabase). Platform install will be **`headlessx-setup`**: pick self-host or VPS, auto-detect OS (self-host on Linux/macOS/Windows; VPS Linux only), check Docker/npm/Bun, then on VPS validate DNS before start and print the Dashboard/API links. There is no developer mode.

**v2.5 launches [Hexium](https://github.com/HeadlessXLabs/hexium-browser)** (`hexium-browser` / Playwright `launch()` → Chrome 151). Not Camoufox. Not CloakBrowser.

v2.5 will live under **[HeadlessXLabs](https://github.com/HeadlessXLabs)**. This repo stays **v2.1** on [@saifyxpro](https://github.com/saifyxpro) until that ship. Watch [HeadlessXLabs](https://github.com/HeadlessXLabs) and the releases here until the move.

### Inspired by

<div align="center">

[![Firecrawl](https://img.shields.io/badge/Firecrawl-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/firecrawl/firecrawl)
[![zquestz/s](https://img.shields.io/badge/zquestz%2Fs-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/zquestz/s)
[![Steel Browser](https://img.shields.io/badge/Steel%20Browser-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/steel-dev/steel-browser)
[![pdf--inspector](https://img.shields.io/badge/pdf--inspector-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/firecrawl/pdf-inspector)
[![obscura](https://img.shields.io/badge/obscura-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/h4ckf0r0day/obscura)
[![agent-browser](https://img.shields.io/badge/agent--browser-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/vercel-labs/agent-browser)
[![hexium-browser](https://img.shields.io/badge/hexium--browser-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/HeadlessXLabs/hexium-browser)

</div>

## Overview

HeadlessX is a self-hosted scraping platform with a web dashboard, protected API, queue-backed workflows, and a remote MCP endpoint.

Current live operator surfaces:

- Website operator: scrape, crawl, map, content extraction, screenshots
- Google AI Search
- Tavily
- Exa
- YouTube
- Queue jobs, logs, API keys, proxy management, and config management
- Remote MCP over `/mcp`

Important operator setup notes:

- Google AI Search requires a one-time `Build Cookies` run in the dashboard before the first search
- the saved Google session is kept in the shared persistent browser profile and reused later
- the YouTube workspace is active only when `YT_ENGINE_URL` points at a healthy `yt-engine` service

## What Changed In v2.2.1

v2.2.1 is a **security patch release**. Everyone running v2.2.0 should upgrade.

- **YouTube download path traversal closed:** download job ids are validated as `uuid4` hex before any filesystem operation in yt-engine and in the API. Encoded separators in a job id can no longer delete arbitrary directories or disclose ZIP files on Windows hosts, and a bare dot-segment no longer escapes the temp directory on direct engine access (CVSS 8.8)
- **CAPTCHA image fetch SSRF closed:** reCAPTCHA grid images are fetched with every redirect hop validated before the request is made. Redirects that leave the Google host allowlist or target private, loopback, or link-local addresses are blocked (CVSS 7.4)
- **yt-engine Docker image** ships the patched Node.js binary instead of Debian's lagging `nodejs` package (thanks [@bchoor](https://github.com/bchoor))
- **YouTube download proxy** no longer crashes the API process when the engine connection drops mid-download (thanks [@ofri-peretz](https://github.com/ofri-peretz))

Thanks to [@amir-benamor](https://github.com/amir-benamor) and Rein AI ([@Zahrean001](https://github.com/Zahrean001)) for responsibly reporting the security issues fixed in this release.

### Upgrading to v2.2.1

1. Update the CLI: `npm install -g @headlessx-cli/core@latest` (or `bun add -g @headlessx-cli/core`)
2. Run `headlessx init update` — it pulls v2.2.1, then restart your stack
3. Manual Docker installs (no CLI): pull the latest code, then `docker compose --profile all up -d --build` in `infra/docker`

## What Changed In v2.2.0

v2.2.0 is a **security release**. Everyone running HeadlessX should upgrade.

- **Dashboard login:** the dashboard now requires a password, created during `headlessx init` (only a scrypt hash is stored). Reset it with `headlessx dashboard set-password`
- **Admin routes locked down:** API keys, logs, config, proxies, and dashboard stats are dashboard-only; operator API keys can only use operator and job routes, and only see their own jobs
- **SSRF and local file protection:** scrape, crawl, map, queue, and MCP URLs must be public `http(s)` targets. `file://`, loopback, private, link-local, and cloud-metadata addresses are blocked (opt in to private networks with `HEADLESSX_ALLOW_PRIVATE_NETWORK=true`); the YouTube operator only accepts YouTube URLs
- **Hardened Docker defaults:** PostgreSQL, Redis, sidecars, and noVNC bind to `127.0.0.1`; Redis requires a password; PostgreSQL has no default password; weak VNC passwords are refused; containers run as a non-root user
- **Bun everywhere:** Bun replaces pnpm and Node.js for installs, scripts, and the API, worker, and dashboard runtime
- **Dependency refresh:** Next.js 16.5, Prisma 7.10, and patched transitive, Python, and Go dependencies
- **Proxy settings UX:** the proxy form comes first, with one tidy, shuffled grid of recommended providers below it

Thanks to [@CyberKareem](https://github.com/CyberKareem), [@xmgzxmgz](https://github.com/xmgzxmgz), Liam Giannini ([@Liam-G](https://github.com/Liam-G)), and Zachariah Mithani of AploSec ([@zachariah-mithani](https://github.com/zachariah-mithani)) for responsibly reporting the security issues fixed in this release.

### Upgrading to v2.2.0

1. Install Bun 1.3+ (`curl -fsSL https://bun.sh/install | bash`) if you use developer mode
2. Update the CLI: `npm install -g @headlessx-cli/core@latest` (or `bun add -g @headlessx-cli/core`)
3. Run `headlessx init update` — it pulls v2.2.0, asks you to create a dashboard password, generates the new Redis/VNC secrets, and cleans up old pnpm `node_modules`
4. Run `headlessx doctor` and fix any security warnings. If it flags the default PostgreSQL password, rotate it with the command it prints
5. Revoke any API keys you don't recognize in **API Keys**, then rotate `DASHBOARD_INTERNAL_API_KEY`
6. Manual Docker installs (no CLI): set `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `DASHBOARD_PASSWORD_HASH`, and `DASHBOARD_SESSION_SECRET` in `infra/docker/.env` (see `infra/docker/.env.example`), then `docker compose --profile all up -d --build`

## What Changed In v2.1.2

- Added the published HeadlessX CLI bootstrap flow with `headlessx init`, `start`, `logs`, `stop`, `restart`, `status`, and `doctor`
- Upgraded the CLI prompt UX with guided modern setup and login prompts
- Added Docker plus Caddy production domain scaffolding under `infra/domain-setup`
- Moved local and Docker host defaults to rarer ports to avoid conflicts with common `3000` and `8000` stacks
- Refreshed setup, CLI, and self-hosting docs around the current operator-first platform layout

## Sponsors

I'm thankful to the people and companies who support HeadlessX. NodeMaven, Mango Proxy, CyberYozh App, and Byteful have been solid partners — that support is a big part of why this project can keep moving. If you need proxies for scraping or automation, start with them.

<details open>
<summary>View</summary>

<table>
  <tr>
    <td width="440" align="center" valign="middle">
      <a href="https://go.nodemaven.com/Saifyxproreadmeoct">
        <img src="assets/nodemaven-banner.png" alt="NodeMaven — Best proxy for web scraping and automation with the highest quality IP" width="420" />
      </a>
    </td>
    <td valign="middle">
      <a href="https://go.nodemaven.com/Saifyxproreadmeoct"><strong>NodeMaven</strong></a> — The most efficient proxy provider for Web Scraping and Automation with the Highest Quality IP on the market.
      <br /><br />
      <strong>Why <a href="https://go.nodemaven.com/Saifyxproreadmeoct">NodeMaven</a>?</strong>
      <ul>
        <li>ZIP targeting</li>
        <li>99.9% uptime</li>
        <li>IP filtering: all proxies have fraud score &lt;97%</li>
        <li>No KYC required</li>
        <li>Unique free tools: Proxy Bandwidth Checker, Meta Tag Checker, IP Lookup and others!</li>
      </ul>
      Special codes for HeadlessX users:
      <br />
      <strong>HEADLESSX35</strong> — 35% off Mobile and Residential Proxies
      <br />
      <strong>HEADLESSX40</strong> — 40% off ISP (Static) Proxies
      <br />
      <strong>HEADLESSX2X</strong> — 2X traffic for Black Friday
      <br /><br />
      <a href="https://go.nodemaven.com/Saifyxproreadmeoct"><strong>Try NodeMaven now</strong></a>
    </td>
  </tr>
  <tr>
    <td colspan="2"><hr /></td>
  </tr>
  <tr>
    <td valign="middle">
      <strong>Mango Proxy</strong> — Residential, ISP, datacenter, and mobile proxies for automation, web scraping, SEO, social media management, and other online tasks. HTTP(S) and SOCKS5, rotating and static. Use <strong>SAIFYXPRO</strong> for 8% off Static ISP Proxies.
      <br /><br />
      <a href="https://mangoproxy.com/prod-isp-static/?utm_source=saifyxpro&utm_medium=partner&utm_campaign=saifyxpro_github"><strong>Try Mango Proxy now</strong></a>
    </td>
    <td width="440" align="center" valign="middle">
      <a href="https://mangoproxy.com/prod-isp-static/?utm_source=saifyxpro&utm_medium=partner&utm_campaign=saifyxpro_github">
        <img src="assets/mangoproxy-banner.png" alt="Mango Proxy banner" width="420" />
      </a>
    </td>
  </tr>
  <tr>
    <td colspan="2"><hr /></td>
  </tr>
  <tr>
    <td width="440" align="center" valign="middle">
      <a href="https://app.cyberyozh.com/">
        <img src="assets/cyberyozh-banner.png" alt="CyberYozh App — Operational proxy infrastructure for web scraping and automation" width="420" />
      </a>
    </td>
    <td valign="middle">
      <a href="https://app.cyberyozh.com/"><strong>CyberYozh App</strong></a> — Operational proxy infrastructure for web scraping, browser automation, SEO, and multi-account workflows.
      <br /><br />
      <strong>Why <a href="https://app.cyberyozh.com/">CyberYozh App</a>?</strong>
      <ul>
        <li>Mobile LTE/5G (unlimited traffic), Residential, Static ISP, and Datacenter proxies</li>
        <li>100M+ IPs across 195+ countries with free geo-targeting</li>
        <li>24-hour sticky sessions, per-request rotation, and traffic rollover</li>
        <li>99.9% proxy uptime with HTTP(S), SOCKS5, UDP, VLESS, and OpenVPN support</li>
        <li>Built-in tools: Fraud Score checks (IP, phone, card), SMS activation, virtual cards, and Android Cloud Phones</li>
      </ul>
      <a href="https://app.cyberyozh.com/"><strong>Try CyberYozh App now</strong></a>
    </td>
  </tr>
  <tr>
    <td colspan="2"><hr /></td>
  </tr>
  <tr>
    <td valign="middle">
      <a href="https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=headlessx_github_sponsorship"><strong>Byteful</strong></a> — Ethically sourced residential, mobile, ISP, and datacenter proxies built in the UK, plus scraping and AI automation tools.
      <br /><br />
      <strong>Why <a href="https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=headlessx_github_sponsorship">Byteful</a>?</strong>
      <ul>
        <li>#1 fastest proxies on the market</li>
        <li>35M+ IP addresses across 195+ countries</li>
        <li>City, ASN, and TCP/IP targeting</li>
        <li>No expiry on traffic</li>
        <li>Full REST API with multiple proxy users</li>
      </ul>
      Special code for HeadlessX users:
      <br />
      <strong>HEADLESSX10</strong> — 10% off residential proxies
      <br /><br />
      <a href="https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=headlessx_github_sponsorship"><strong>Try Byteful now</strong></a>
    </td>
    <td width="440" align="center" valign="middle">
      <a href="https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=headlessx_github_sponsorship">
        <img src="assets/byteful-banner.png" alt="Byteful — ethical residential, mobile, ISP, and datacenter proxies" width="420" />
      </a>
    </td>
  </tr>
</table>

</details>

## Operators

<div align="center">

![HeadlessX Live Operators](assets/live_scrapers.png)

</div>

### Coming Soon

| Operator | Description | Status |
| --- | --- | --- |
| Google Maps | Extract business listings, reviews, categories, ratings, contact details, opening hours, and location metadata from Google Maps search results. | Planned |
| Twitter / X | Capture profiles, posts, engagement metrics, media, hashtags, and conversation threads from public X pages. | Planned |
| LinkedIn | Extract public company and profile data, role details, locations, website links, and business metadata from LinkedIn surfaces. | Planned |
| Instagram | Collect public profile data, captions, post metadata, media links, reels references, and engagement signals. | Planned |
| Amazon | Extract product listings, seller data, pricing, ratings, reviews, availability, and catalog metadata from Amazon pages. | Planned |
| Facebook | Capture public page data, posts, about fields, links, follower counts, and engagement metadata from Facebook pages. | Planned |
| Reddit | Extract subreddit, post, comment, author, score, flair, and discussion metadata from Reddit threads and listings. | Planned |
| ThomasNet Suppliers Real-Time Scraper | Extract 70+ ThomasNet supplier fields including emails, phone numbers, company data, products, locations, certifications, and more. | Planned |
| TLS Appointment Booker | Automate TLS appointment availability checks and booking workflows with support for high-frequency monitoring and retry-safe session handling. | Planned |
| GlobalSpec Suppliers Scraper | Extract 200,000+ industrial supplier profiles from GlobalSpec Engineering360 with contact data, business type, product catalogs, specs, and datasheets. | Planned |
| ImportYeti Scraper | Extract supplier profiles, shipment records, and trade data from ImportYeti with 60+ fields including HS codes, shipping lanes, carriers, bills of lading, trading partners, and contact info. | Planned |
| MakersRow Scraper | Extract 11,600+ US manufacturer profiles from MakersRow with email, phone, address, website, GPS coordinates, capabilities, ratings, gallery images, and business hours. | Planned |

## Agent Surfaces Coming Soon

| Surface | Description | Status |
| --- | --- | --- |
| Web AI Agent (`/web`) | Interactive AI agent workspace inside the dashboard that can use all HeadlessX operators and related workflow actions, including Website, Google AI Search, Tavily, Exa, and YouTube. | Planned |

## Agent Skills

You can add the HeadlessX CLI skill to AI coding agents such as Cursor, Claude Code, Warp, Windsurf, OpenCode, OpenClaw, Antigravity, and similar tools that support the `skills` installer flow.

```bash
npx skills add https://github.com/saifyxpro/HeadlessX --skill cli
# or
bunx skills add https://github.com/saifyxpro/HeadlessX --skill cli
```

This installs the HeadlessX CLI skill from this repository so the agent can use the published `headlessx` command and follow the packaged usage guidance.

## UI Screenshots

### Google AI Search (Recently Tested with Arabic Lang & Region)
![Google AI Search UI](assets/google-serp-results.png)

### Website
![Website UI](assets/web-scrape-results.png)

## Proof

### BrowserScan
![BrowserScan](assets/Browserscan_Bot_Detection_Passed.png)

<details>
<summary>Cloudflare Challenge</summary>

![Cloudflare Challenge](assets/cloudfare.png)

</details>

<table>
  <tr>
    <td valign="top" width="50%">

### Pixelscan
![Pixelscan](assets/Pixel_Human_Detection.png)

  </td>
    <td valign="top" width="50%">

### Proxy Validation
![Proxy Validation](assets/USA_PROXY_TESTED.png)

  </td>
  </tr>
</table>

## Quick Start

### System Requirements

| Item | Minimum | Recommended |
| --- | --- | --- |
| OS | macOS, Linux, or Windows 11 with WSL2 | Ubuntu 22.04+/24.04, Debian 12, or Windows 11 with WSL2 |
| CPU | 2 cores | 4+ cores |
| RAM | 4 GB | 8-16 GB |
| Disk | 10 GB free | 20+ GB SSD |
| Network | outbound internet for installs, browser downloads, and APIs | stable broadband |
| Docker | Docker Engine + Compose v2 | current stable |

### Mode requirements

**Developer** — apps run on the host; **Docker is required**. Postgres and Redis run in Docker Compose. You still need Bun and Git for `apps/web`, `apps/api`, and the worker.

**Production** — the full stack runs in Docker, plus a domain layer (Caddy). You need:

- a public server / VPS with Docker + Compose v2
- two hostnames, for example `dashboard.yourdomain.com` and `api.yourdomain.com`
- DNS `A` / `AAAA` records pointing both names at the server
- ports `80` and `443` open (Caddy issues TLS)
- an email for Let's Encrypt (`--caddy-email`)

```bash
headlessx init --mode developer
headlessx init --mode production --api-domain api.example.com --web-domain dashboard.example.com --caddy-email ops@example.com
```

### Runtime Dependencies

- Bun 1.3+, recommended 1.4.5 (developer mode; Bun installs dependencies and runs the apps on the host, so Node.js is not required)
- Git
- Docker + Compose v2 (**required for developer and production**)
- Python/uv for `yt-engine`
- Go for the HTML-to-Markdown sidecar

PostgreSQL and Redis are not a separate install in either mode — they come from Docker.

Install Bun if it is not already on your machine:

```bash
curl -fsSL https://bun.sh/install | bash
# Windows: powershell -c "irm bun.sh/install.ps1 | iex"
bun --version   # 1.3.0 or newer; 1.4.5 recommended
```

> **Upgrading from pnpm:** HeadlessX now uses Bun as its package manager and runtime. In an existing clone, delete `node_modules` (including `apps/*/node_modules` and `packages/*/node_modules`) and run `bun install`. CLI-managed developer workspaces under `~/.headlessx/repo` are cleaned automatically by `headlessx init update` and `headlessx start`.

### Practical Sizing Notes

- 4 GB RAM is enough for light local testing
- 8 GB RAM is the better baseline for the web, API, worker, Redis, and browser runtime together
- 16 GB RAM is safer for heavier crawl jobs, YouTube flows, or multiple concurrent browser tasks

### CLI Bootstrap

HeadlessX is now CLI-first for installation and local lifecycle management.

```bash
npm install -g @headlessx-cli/core   # or: bun add -g @headlessx-cli/core
headlessx init
headlessx status
headlessx doctor
```

The CLI bootstraps HeadlessX into `~/.headlessx` by default and supports two setup modes:

- `developer`: clone the repo, keep app services local, **Docker required** for Postgres and Redis
- `production`: full Docker stack plus Caddy/domains (`dashboard.yourdomain.com` and `api.yourdomain.com`)

Useful examples:

```bash
headlessx init --mode developer
headlessx init --mode production --api-domain api.example.com --web-domain dashboard.example.com --caddy-email ops@example.com
headlessx init update
headlessx init update --branch develop
headlessx start
headlessx logs
headlessx restart
headlessx stop
```

For existing VPS or Docker installs, use `headlessx init update` to pull the latest repo state into `~/.headlessx/repo`, reconcile missing env keys for the saved mode, then run `headlessx restart`.
For `production`, `headlessx restart` rebuilds Docker images before bringing the stack back up.

HeadlessX intentionally uses uncommon localhost defaults to avoid conflicts with other tools:
`web=34872`, `api=38473`, `postgres=35432`, `redis=36379`, `html-to-md=38081`, `yt-engine=38090`.

For deeper setup details, direct repo development, env files, Docker internals, and MCP/client notes, see the [Self-Hosting Guide](https://headlessx.saify.me/docs/self-hosting/overview) and [Environment Variables](https://headlessx.saify.me/docs/self-hosting/environment-variables).

### Google AI Search First Run

The first Google AI Search run now uses a shared persistent browser profile instead of a seeded browser profile committed into the repo.

For Docker and VPS installs without a real display, the API container can expose that browser session through noVNC at `https://your-vnc-host/vnc.html`.

1. Open `/playground/operators/google/ai-search`
2. Click `Build Cookies`
3. Let the shared browser open Google
4. Browse normally and solve any Google or reCAPTCHA prompt once
5. Click `Stop Browser` to save the profile

After that, the saved shared profile is reused for later Google searches.

- Docker and VPS installs persist it in the `browser_profile` volume
- local repo runs persist it under `apps/api/data/browser-profile/default`
- the old tracked `apps/api/default-data/browser-profile` bundle has been removed

### YouTube Workspace

The YouTube operator is live only when `YT_ENGINE_URL` is configured.

- CLI `developer` and `production` init flows write it automatically
- custom local setups must point `YT_ENGINE_URL` at a reachable `yt-engine` instance

## API Summary

All non-health backend routes are protected with `x-api-key`.

Core backend surfaces:

- `GET /api/health`
- `GET/PATCH /api/config`
- `GET /api/dashboard/stats`
- `GET /api/logs`
- `GET/POST/PATCH/DELETE /api/keys`
- proxy CRUD under `/api/proxies`
- website operator routes under `/api/operators/website/*`
- Google AI Search routes under `/api/operators/google/ai-search/*`
- Tavily routes under `/api/operators/tavily/*`
- Exa routes under `/api/operators/exa/*`
- YouTube routes under `/api/operators/youtube/*`
- queue job routes under `/api/jobs/*`
- remote MCP endpoint at `/mcp`

See the full route reference in the [API Reference](https://headlessx.saify.me/docs/api-reference/overview).

## MCP

HeadlessX exposes a remote MCP endpoint from the API:

```text
http://localhost:38473/mcp
```

Use a normal API key created from the dashboard API Keys page.

Do not use `DASHBOARD_INTERNAL_API_KEY` for MCP clients.

Example client config:

```json
{
  "mcpServers": {
    "headlessx": {
      "transport": "http",
      "url": "http://localhost:38473/mcp",
      "headers": {
        "x-api-key": "hx_your_dashboard_created_key"
      }
    }
  }
}
```

## Monorepo Layout

```text
apps/
  api/                    Express API + worker + MCP
  web/                    Next.js dashboard
  yt-engine/              Python YouTube engine
  go-html-to-md-service/  Go HTML-to-Markdown sidecar
docs/
  setup-guide.md
  api-endpoints.md
infra/docker/
```

## Packages

| Package | Description | Status |
| --- | --- | --- |
| @headlessx-cli/core | Published CLI package for HeadlessX operators, jobs, and search workflows. Command: `headlessx` | Available |
| HeadlessX Agent Skills | Installable agent skill pack from this repository for Cursor, Claude Code, Warp, Windsurf, OpenCode, OpenClaw, Antigravity, and similar tools. | Available |

### Available

| Package | Description | Status |
| --- | --- | --- |
| headfox-js | Published TypeScript launcher and Playwright helper for Headfox, currently powered by Camoufox-compatible browser bundles. | Available |

### Coming Soon

| Package | Description | Status |
| --- | --- | --- |
| hexium-browser | Playwright `launch()` for Hexium (Chrome 151). HeadlessX **v2.5** will use this. Lives in [HeadlessXLabs](https://github.com/HeadlessXLabs/hexium-browser). | Public now |

## Notes

- The dashboard uses the internal dashboard key for server-side internal requests
- MCP uses normal user-created API keys, not the dashboard internal key
- Queue-backed features return degraded/unavailable behavior when Redis is missing
- Docker support now covers the full runtime stack, including yt-engine
- HeadlessX now uses Bun instead of pnpm; existing clones should remove `node_modules` and run `bun install`

## Contributing

Contributions are welcome — bug reports, docs fixes, new operators, UI polish, and tests all help.

- **Found a bug?** [Open a bug report](https://github.com/saifyxpro/HeadlessX/issues/new?template=bug_report.yml)
- **Have an idea?** [Request a feature](https://github.com/saifyxpro/HeadlessX/issues/new?template=feature_request.yml) or start a [discussion](https://github.com/saifyxpro/HeadlessX/discussions)
- **Want to code?** Pick a [`good first issue`](https://github.com/saifyxpro/HeadlessX/labels/good%20first%20issue) or [`help wanted`](https://github.com/saifyxpro/HeadlessX/labels/help%20wanted) issue
- **Security issue?** Report it privately via [GitHub Security Advisories](https://github.com/saifyxpro/HeadlessX/security/advisories/new) — never in a public issue

Quick start for contributors:

```bash
git clone https://github.com/saifyxpro/HeadlessX.git
cd HeadlessX
bun install
cp .env.example .env
bun run dev
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) for the full local setup, the checks to run per package, and pull request and commit guidelines.

### Contributors

Thanks to everyone who has helped build HeadlessX.

<a href="https://github.com/saifyxpro/HeadlessX/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=saifyxpro/HeadlessX" alt="HeadlessX contributors" />
</a>

## Star History

<a href="https://www.star-history.com/?repos=saifyxpro%2Fheadlessx&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=saifyxpro/headlessx&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=saifyxpro/headlessx&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=saifyxpro/headlessx&type=date&legend=top-left" />
 </picture>
</a>

## License

HeadlessX is open source under the [GNU Affero General Public License v3.0](LICENSE). Anyone may use, study, modify, and share it — individuals, teams, and companies. If you run a modified version as a network service, you must also share the source.

## Credits

v2.2.0 is powered by [Camoufox](https://camoufox.com/) — a Firefox-based anti-detect browser with C++ fingerprint patches.

**v2.5** will run [Hexium](https://github.com/HeadlessXLabs/hexium-browser) under [HeadlessXLabs](https://github.com/HeadlessXLabs).

### Crypto scam warning

Sketchy people are doing sketchy things with crypto tokens named "Camofox" now that this project is getting attention. Camofox is not a crypto project and will never be one. Any token, coin, or NFT using the Camofox name has nothing to do with us.
