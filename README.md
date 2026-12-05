# AscelStack One

**The company operating system for AscelStack.** It is a desktop app for macOS and Windows that runs CRM, quotations, agreements, projects, finance, people and approvals. It also runs the public website, ascelstack.com. Everything goes through one secured API.

| | |
|---|---|
| **Version** | 0.3.0 (Phase 2 — connected workspace) · see [CHANGELOG](CHANGELOG.md) |
| **Status** | Pre-release. It is not deployed. Production rollout needs founder approval. See [status](docs/IMPLEMENTATION_STATUS.md). |
| **Platforms** | macOS 12+ (Apple silicon and Intel) · Windows 10/11 |
| **Owner** | AscelStack, Kolkata, India |

---

## Architecture

```
 ┌──────────────────────┐        ┌───────────────────────────────┐        ┌──────────────────────────┐
 │ AscelStack One app   │  HTTPS │  AscelStack API               │  RPC   │  Supabase Postgres       │
 │ Tauri 2 · React 19   │ ─────► │  Cloudflare Worker · Hono     │ ─────► │  ascel_* tables + RPCs   │
 │ token kept in Rust   │  /v1   │  Clerk verify · rate limits   │ (svc)  │  permissions, audit,     │
 └──────────────────────┘        │  zod validation · CORS        │        │  GST, approvals, numbers │
 ┌──────────────────────┐        │                               │        └──────────────────────────┘
 │ ascelstack.com       │ ─────► │  /public/v1 (read-only +      │
 │ public website       │  HTTPS │  Turnstile-guarded enquiries) │
 └──────────────────────┘        └───────────────────────────────┘
```

| Path | What it is |
|---|---|
| [`apps/desktop`](apps/desktop) | Tauri 2 desktop app: React 19, TypeScript, Vite, Zustand and Recharts. The Rust bridge holds the session and allowlists API calls. |
| [`services/api`](services/api) | Cloudflare Worker API. Desktop routes under `/v1`, public website routes under `/public/v1`. |
| [`supabase/migrations`](supabase/migrations) | Database schema, row-level rules, business rules and the RPCs the API calls. |
| [`docs`](docs) | Setup, API reference, security model and status. |

## What the app does

- **Sales:** CRM pipeline, customers, a service catalogue that publishes to the website, GST quotations with discount approval, and agreements.
- **Work:** projects with staff assignment, and a task board.
- **Finance:** invoices that lock once issued, payments, expenses with approvals, and a ledger and overview built from real records.
- **People:** staff invites and suspension, announcements, an approval center (big expenses need two founders), and marketing campaigns.
- **Website:** ascelstack.com pages, blog posts and site details are edited in the app and served by the public API.
- **Dashboards:** an executive view, a dashboard for each founder role, and a staff workspace. All are built from live data the member is allowed to see.
- **System:** device approval and revocation, the audit log, the roles and permissions matrix (the CEO edits it), and company and GST settings. All personal preferences live in **Settings**.

## Security model

- **Invite-only sign-in.** Google sign-in through Clerk happens in the system browser. Every device must be approved by a founder.
- **No secrets in the app.** The desktop build holds only the API address. Clerk, Supabase and Turnstile secrets live in the Worker as `wrangler secret`s.
- **The database enforces access.** Every read and write goes through `SECURITY DEFINER` RPCs that check the member, device, session, role permissions and row ownership. No database role can read the tables directly.
- **Version checks and an audit trail.** Every change is checked against the record's version and written to an append-only audit log.
- **A hardened public surface.** The public API uses an exact-origin CORS list, rate limits, size limits, Cloudflare Turnstile, a honeypot field and duplicate suppression. It never returns unpublished content or private settings.
- **No preview code in releases.** The preview sample accounts and the developer role switcher are compiled out of release builds.

See [SECURITY.md](SECURITY.md) to report a vulnerability.

## Getting started (development)

Requirements: Node 22+, Rust (stable) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
# 1. API
cd services/api && npm ci && cp .dev.vars.example .dev.vars   # fill in development values
npm run dev                                                    # http://localhost:8787/health

# 2. Desktop app
cd ../../apps/desktop && npm ci && cp .env.example .env        # ASCELSTACK_API_ORIGIN=http://localhost:8787
npm run tauri -- dev
```

Apply both migrations in `supabase/migrations` to a **development** Supabase project first. The full walkthrough is in [docs/FOUNDATION.md](docs/FOUNDATION.md). Endpoints and how the website connects are in [docs/API.md](docs/API.md).

To explore the UI with sample data and no server, run `npm run dev` in `apps/desktop` and choose **Open with a sample account**. This mode exists in development builds only.

## Checks

```bash
cd services/api   && npm run check && npm test        # type-check + database integration tests (PGlite)
cd apps/desktop   && npm run build                    # TypeScript + production bundle
cd apps/desktop/src-tauri && cargo check              # Rust bridge
```

## Releases

Release builds need `ASCELSTACK_API_ORIGIN` set to an `https://` origin. To build a macOS DMG, run `npm run tauri -- build` from `apps/desktop`. Nothing in this repository deploys automatically. Changes to the API, the database or ascelstack.com go out only after a founder approves.

## Contributors

- **Sujoy Moulick** — [@Sujoymoulick](https://github.com/Sujoymoulick)

## License

Proprietary. © 2026 AscelStack. All rights reserved. See [LICENSE](LICENSE).
