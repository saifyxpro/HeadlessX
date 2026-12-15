# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 2.2.x   | ✅        |
| < 2.2   | ❌        |

v2.2.0 fixes several security issues in earlier releases. If you run an older version, upgrade now — see [Upgrading to v2.2.0](README.md#upgrading-to-v220).

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues, discussions, or pull requests.

Report them privately instead:

- **Preferred:** [GitHub Security Advisories](https://github.com/saifyxpro/HeadlessX/security/advisories/new)
- **Email:** hello@saify.me

Include the affected version, steps to reproduce (a proof of concept helps), and the impact you observed. You should get a first response within 72 hours.

We confirm the issue, prepare a fix, and publish an advisory once a patched release is available. Reporters are credited in the advisory and release notes unless they prefer to stay anonymous, and we request a CVE for confirmed vulnerabilities.

## Deployment Hardening

- Keep the dashboard behind its password (set during `headlessx init`, reset with `headlessx dashboard set-password`)
- Never share `DASHBOARD_INTERNAL_API_KEY`; give clients normal API keys from the dashboard
- Keep PostgreSQL, Redis, the sidecars, and noVNC bound to `127.0.0.1` (the default)
- Only set `HEADLESSX_ALLOW_PRIVATE_NETWORK=true` on trusted, single-user setups
- Run `headlessx doctor` after upgrades and fix any security warnings
