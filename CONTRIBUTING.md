# Contributing to HeadlessX

Thanks for helping make HeadlessX better. Bug reports, docs fixes, new operators, UI polish, and tests are all welcome — small, focused pull requests get reviewed fastest.

<div align="center">

[Development Setup](https://headlessx.saify.me/docs/developers/development-setup) • [Monorepo Structure](https://headlessx.saify.me/docs/developers/monorepo-structure) • [Testing](https://headlessx.saify.me/docs/developers/testing) • [API Reference](https://headlessx.saify.me/docs/api-reference/overview)

</div>

## Table of contents

- [Ways to contribute](#ways-to-contribute)
- [Local development](#local-development)
- [Project map](#project-map)
- [Checks before you open a PR](#checks-before-you-open-a-pr)
- [Pull requests](#pull-requests)
- [Commit messages](#commit-messages)
- [Reporting security issues](#reporting-security-issues)

## Ways to contribute

| You want to… | Start here |
| --- | --- |
| Report a bug | [Open a bug report](https://github.com/saifyxpro/HeadlessX/issues/new?template=bug_report.yml) with steps, logs, and your setup mode |
| Suggest a feature | [Open a feature request](https://github.com/saifyxpro/HeadlessX/issues/new?template=feature_request.yml) |
| Ask a question or share an idea | [GitHub Discussions](https://github.com/saifyxpro/HeadlessX/discussions) |
| Pick up code | Look for [`good first issue`](https://github.com/saifyxpro/HeadlessX/labels/good%20first%20issue) or [`help wanted`](https://github.com/saifyxpro/HeadlessX/labels/help%20wanted) |
| Improve the docs | The docs site lives in [saifyxpro/headlessx-ui](https://github.com/saifyxpro/headlessx-ui) |
| Report a vulnerability | **Do not open a public issue** — see [Reporting security issues](#reporting-security-issues) |

For larger changes (new operators, schema changes, new dependencies), open an issue or discussion first so we can agree on the approach before you write the code.

## Local development

**Prerequisites:** Bun 1.3+ (recommended 1.4.5; install with `curl -fsSL https://bun.sh/install | bash`, or `powershell -c "irm bun.sh/install.ps1 | iex"` on Windows), Git, plus PostgreSQL and Redis (local or via Docker). Python/uv and Go are only needed for the `yt-engine` and HTML-to-Markdown sidecars.

1. **Install dependencies** (Bun only — npm, pnpm, and yarn are blocked):

   ```bash
   bun install
   ```

   If your clone was set up with pnpm before, delete `node_modules` (including `apps/*/node_modules` and `packages/*/node_modules`) first.

2. **Create your env file:**

   ```bash
   cp .env.example .env
   ```

   Fill in `DATABASE_URL`, `REDIS_URL`, `DASHBOARD_INTERNAL_API_KEY`, and `CREDENTIAL_ENCRYPTION_KEY` (any long random strings, e.g. `openssl rand -hex 32`).

3. **Set a dashboard password.** The dashboard requires a login. `headlessx init` does this for you; when working from a plain clone, generate the hash and session secret yourself:

   ```bash
   bun -e 'const c=require("node:crypto");const s=c.randomBytes(16);const h=c.scryptSync(process.argv[1],s,32,{N:16384,r:8,p:1});console.log(`DASHBOARD_PASSWORD_HASH=scrypt:16384:8:1:${s.toString("base64url")}:${h.toString("base64url")}`)' 'your-local-password'
   echo "DASHBOARD_SESSION_SECRET=$(openssl rand -hex 32)"
   ```

   Paste both lines into `.env`.

4. **Prepare the database and browser:**

   ```bash
   bun run db:push
   bunx headfox-js fetch
   ```

5. **Start everything:**

   ```bash
   bun run dev
   ```

   Dashboard: `http://localhost:34872` · API: `http://localhost:38473`

Good to know:

- `bun run dev` starts the app processes (API, worker, web, sidecars) but **not** PostgreSQL or Redis.
- Queue jobs and website crawl need Redis and the worker.
- Scraping `localhost`, private, or link-local addresses is blocked by default. To test against local pages, set `HEADLESSX_ALLOW_PRIVATE_NETWORK=true` in `.env` (never on a shared server). `file://` URLs are always blocked.
- Run the root `bun run dev` (not `bun run --filter headlessx-web dev`) so the root `.env` reaches every app.

## Project map

| Path | What lives there | Style |
| --- | --- | --- |
| `apps/api` | Express API, BullMQ worker, MCP endpoint, Prisma | Biome |
| `apps/web` | Next.js dashboard | Biome |
| `apps/yt-engine` | Python FastAPI YouTube sidecar | — |
| `apps/go-html-to-md-service` | Go HTML-to-Markdown sidecar | `gofmt` |
| `packages/cli` | Published `headlessx` CLI (`@headlessx-cli/core`) | Prettier |
| `packages/headfox-js` | Browser launcher and bundle manager | Biome |
| `infra/docker`, `infra/domain-setup` | Docker Compose stack and Caddy domain layer | — |

See [AGENTS.md](AGENTS.md) for a deeper tour of routes, services, and conventions.

## Checks before you open a PR

Run what applies to the area you changed:

| Changed | Command |
| --- | --- |
| Anything | `bun run lint` and `bun run build` |
| `apps/api` | `bun run --filter headlessx-api test` |
| `apps/web` | `bun run --filter headlessx-web build` |
| `packages/cli` | `bun run --filter @headlessx-cli/core test` |
| `packages/headfox-js` | `bun run --filter headfox-js test` |
| `infra/docker` | `docker compose -f infra/docker/docker-compose.yml --env-file infra/docker/.env config` |

Put the commands you actually ran (and their key output) in the PR description.

## Pull requests

- Keep each PR focused on one change — split unrelated fixes.
- Fill in the [pull request template](.github/pull_request_template.md).
- Update docs when behavior, setup, routes, env vars, or configuration change.
- Add screenshots or a short clip for UI changes.
- Call out new infrastructure requirements (Redis, PostgreSQL, Docker, external APIs) and any new env vars.
- Never commit secrets, real API keys, or proxy credentials — including in screenshots and logs.

## Commit messages

Use the imperative mood, keep the first line short, and prefer conventional, scoped messages:

```text
feat(api): add remote MCP endpoint
fix(web): align scraper run button styles
docs: refresh setup and API guides
```

## Reporting security issues

Please report vulnerabilities privately through [GitHub Security Advisories](https://github.com/saifyxpro/HeadlessX/security/advisories/new) or by email to `hello@saify.me` — not through public issues, discussions, or pull requests. Include affected versions, reproduction steps, and impact. Reporters are credited in the advisory once a fix ships.

---

By contributing, you agree that your contributions are licensed under the project's [AGPL-3.0 license](LICENSE). Thank you for making HeadlessX better.
