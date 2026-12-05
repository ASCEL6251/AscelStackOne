# Feature migration checklist

Reference: `ASCEL6251/ascelstack` @ `57caa56` (Astro + Neon/Drizzle, Cloudflare Workers). The website is **not modified**.

| Existing web admin feature | Source | Desktop location | Status |
| --- | --- | --- | --- |
| Admin overview (users, quotations, pending review, activity) | `src/pages/admin/index.astro` | Executive workspace, Company overview | UI prototype |
| Users list / profile with quotation history | `admin/users/*` | Customers (+ drawer) | UI prototype |
| Quotations list, 12-stage status, payment status, progress, pricing breakdown, internal vs customer notes, change history | `admin/quotations/*`, `api/admin/quotations/*` | Quotations, Builder, PDF preview, version history | UI prototype — status model mapped to spec's 8 statuses; payment status moves to Invoices |
| Pricing management / toggle status | `admin/pricing.astro` | Service catalogue (versioned, founder-only edit) | UI prototype |
| Agreements, templates, signing, audit log | `admin/agreements/*` | Agreements, Agreement builder (protected clauses), PDF | UI prototype |
| Activity / admin logs | `admin/logs.astro` | Security → Audit log | UI prototype |
| Company settings | `api/admin/company-settings.ts` | Settings (device prefs) + document header data | Partial |
| SSE / delta sync | `api/admin/sync.ts` | Sync center (outbox, cursors, conflicts) | UI prototype |
| Admin Google sign-in via `ADMIN_EMAILS` | `lib/admin-auth.ts` | Clerk Google → Worker handoff → `ascel_members` + `FOUNDER_*_EMAIL` | **Live (foundation slice)** |

Schema tables to reconcile in Phase 2: `users, businesses, services, service_pricing, quotations, service_requests, quotation_history, activity_logs, admin_activity_logs, agreement_templates, company_settings, agreements, agreement_signatures, agreement_audit_logs` (Neon). The desktop uses new `ascel_`-prefixed tables in a separate Supabase project — no naming conflicts.
