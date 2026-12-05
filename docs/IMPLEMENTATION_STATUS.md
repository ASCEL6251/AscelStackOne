# Implementation status · v0.3.0

## Phase 1 — UI prototype ✅
- [x] All 32 screens with sample data, themes, a customizable sidebar, the ⌘K palette and full Settings
- [x] Role-based navigation; the developer role switcher is absent from release builds
- [x] Clerk sign-in in the system browser → Worker handoff → device approval → credential stored in Keychain or Credential Manager

## Phase 2 — connected workspace ✅ (built and tested locally, not deployed)
- [x] Workspace platform migration covering records, rules, permissions, audit and website content
- [x] Generic record API (`/v1/r/:resource`) with zod validation, cursor paging, search and `rev` conflicts
- [x] GST totals, document numbering, quotation and expense approvals, invoice lock, payment rules
- [x] Permission matrix: the CEO edits it, the database enforces it, `own`/`all` row scope
- [x] Member invites, binding the Clerk ID on first sign-in, suspension and discount limits
- [x] Public website API: site content, blog, Turnstile enquiries → CRM leads
- [x] Desktop pages on live data: dashboards, CRM, customers, catalogue, quotations, agreements, invoices, payments, expenses, ledger, projects, tasks, staff, announcements, approvals, campaigns, website, company settings, permissions, audit, devices
- [x] Tests: `services/api` integration suite (both migrations in PGlite), desktop `tsc` and build, `cargo check`

## Not yet connected (live mode shows an honest empty state)
- [ ] Payroll and payslips; attendance and leave
- [ ] Partner investments
- [ ] Encrypted offline cache and sync outbox (live mode saves directly to the server)
- [ ] Desktop backup destinations (server backups are handled by Supabase)
- [ ] Cashfree payment links; Meta and Google ads analytics; GitHub and deployment widgets on the CTO dashboard
- [ ] Code signing and notarization for releases; Windows native verification

## Release gates (founder approval required)
Production Supabase and Clerk, Worker secrets, the `api.ascelstack.com` route, connecting ascelstack.com. See [API.md → Going live](API.md#going-live-checklist--needs-founder-approval).
