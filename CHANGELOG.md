# Changelog

All notable changes to AscelStack One. Versions follow [Semantic Versioning](https://semver.org/). Before 1.0, minor versions may change data formats.

## [0.3.0] — 2026-12-05 · Phase 2: connected workspace

### Added
- **Workspace platform migration** (`202612060001_workspace_platform.sql`).
  - Tables: customers, leads, services, quotations, agreements, tasks, invoices, payments, expenses, approvals, announcements, campaigns, settings, website pages and posts.
  - A generic, permission-checked record API, implemented as RPCs.
  - A role permission matrix with `none`/`own`/`all` scopes.
  - Optimistic concurrency (`rev`) and an audit entry for every write.
- **Business rules in the database.**
  - GST totals with CGST + SGST or IGST by state code.
  - Document numbers (for example `ASC-Q-2026-0001`).
  - Quotation discount and minimum-price approvals.
  - Expense approvals: any staff expense, and two founders for ₹1,00,000 or more.
  - Issued invoices are locked; payments are allowed only against issued invoices.
- **API.**
  - `/v1` desktop routes for records, the dashboard, approvals, members, permissions and audit.
  - `/public/v1` routes for ascelstack.com: site content, the blog and Turnstile-protected enquiries that become CRM leads.
- **Desktop.**
  - Every module reads and writes live data when signed in, including dashboards, CRM, quotations, agreements, invoices, payments, expenses, projects, tasks, staff, announcements, approvals and campaigns.
  - New **Website** module for ascelstack.com pages, posts and site details.
  - Settings now include **Company** (GST details) and **Roles & permissions** (the CEO edits).
  - Security shows the live **Audit log**.
  - Command palette search runs on the server.
  - Notifications come from pending approvals.
- **Rust bridge.** The `live_call` command allowlists paths, methods and query keys, and the session token never reaches JavaScript.
- Integration tests run both migrations end-to-end in PGlite.

### Security
- Separate rate limits for sign-in, signed-in API calls and public traffic.
- HSTS, a restrictive CSP and CORP headers.
- Size limits on request bodies.
- No direct table access for any database role.

### Not yet connected
- Payroll, attendance, partner investments.
- The encrypted offline cache and sync outbox; the app works online-only in live mode.
- Cashfree payment links, ad-account analytics, desktop backup destinations.

## [0.2.0] — 2026-12-05 · Phase 1 UI prototype
- All 32 modules with sample data, a customizable sidebar, ⌘K palette, themes and full Settings.
- Live Clerk sign-in, device approval, projects and devices from the foundation slice.

## [0.1.0] — 2026-12-05 · Foundation
- Desktop sign-in handoff, device enrollment, role-scoped projects, Worker API and foundation migration.
