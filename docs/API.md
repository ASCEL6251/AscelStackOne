# AscelStack API

One Cloudflare Worker (`services/api`) serves two audiences:

| Prefix | Caller | Auth |
|---|---|---|
| `/v1/*` | AscelStack One desktop app | Device session token (`Authorization: Bearer`), issued after Clerk sign-in and founder device approval |
| `/public/v1/*` | ascelstack.com | None. Read-only content, plus a Turnstile-protected enquiry form |
| `/auth/*`, `/desktop/*` | Sign-in handoff | See [FOUNDATION.md](FOUNDATION.md) |

The Worker never trusts the client for authorization. It validates the input with zod, then calls a `SECURITY DEFINER` Postgres function. That function resolves the member from the hashed session token and applies the role permission matrix and row scope.

## Desktop routes (`/v1`)

Rate limit: 600 requests per minute per session (`API_RATE_LIMIT`). Body limit: 256 KB on `/v1/r/*` and 8 KB elsewhere.

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/r/:resource?cursor=&q=` | 100 rows per page, newest first. `q` searches by text. |
| GET | `/v1/r/:resource/:id` | |
| POST | `/v1/r/:resource` | Body needs a client-generated `id` (UUID). |
| PATCH | `/v1/r/:resource/:id` | Body needs `rev`. A stale `rev` returns `409 conflict`. |
| DELETE | `/v1/r/:resource/:id?rev=` | Requires delete permission. |
| GET | `/v1/dashboard` | Aggregates limited to what the member may read. |
| POST | `/v1/approvals/:id/decision` | `{ decision: 'approve' \| 'reject', note? }` |
| GET / POST | `/v1/members` | List members, or invite a member (CEO and COO; staff accounts only). |
| PATCH | `/v1/members/:id` | Name, title, department, discount limit, active. |
| GET / PUT | `/v1/permissions` | Founders read the matrix. Only the CEO changes it. |
| GET | `/v1/audit?cursor=` | Founders only. |

Resources: `leads`, `customers`, `services`, `quotations`, `agreements`, `projects`, `tasks`, `invoices`, `payments`, `expenses`, `announcements`, `campaigns`, `approvals` (read-only), `settings` (founders), `site_pages`, `site_posts`.

Money is stored as **integer paise**, and percentages as basis points in the database. The API takes percent (`tax: 18`). The database computes GST totals: per-line discount and rounding, then CGST + SGST within the company's state or IGST otherwise.

Errors are `{ error: code }`. The codes are `permission_denied` (403), `not_found` (404), `conflict` (409), `invalid_input` (400) and specific 422 reasons such as `quotation_locked`, `invoice_locked`, `invoice_not_issued`, `expense_locked`, `record_in_use` and `invalid_items`.

## Public website routes (`/public/v1`)

Browsers may call these only from an origin listed in `SITE_ORIGINS`, matched exactly and comma-separated. Rate limit: 60 requests per minute per IP. GET responses are cacheable: browsers keep them 60 s and the CDN 5 min, so published changes appear within about 5 minutes.

### `GET /public/v1/site`
```json
{
  "settings": { "site.general": { "siteName": "AscelStack", "tagline": "…", "contactEmail": "…", "contactPhone": "…" } },
  "pages":    [{ "slug": "home", "title": "Home", "summary": "…", "body": [{ "type": "hero", "data": { "heading": "…" } }], "seo": {}, "updatedAt": "…" }],
  "services": [{ "slug": "…", "name": "…", "category": "…", "billing": "…", "summary": "…", "deliverables": [], "price": 4999900, "taxPercent": 18 }]
}
```
The response includes only published pages, settings marked public, and services that are both published and active. `price` is `null` unless the service has **Show price** turned on.

Page `body` is a list of blocks. Each block's `type` is one of `hero`, `text`, `features`, `services`, `testimonials`, `faq`, `cta`, `image`, `stats` or `contact`. Its `data` holds `heading`, `body`, `items[]`, `image`, `link` and `linkLabel`, all optional. FAQ items use the form `"Question | Answer"`.

### `GET /public/v1/posts?cursor=`
Returns `{ posts: [{ slug, title, excerpt, coverUrl, tags, publishedAt }], nextCursor }`, 20 per page.

### `GET /public/v1/posts/:slug`
Returns `{ post: { slug, title, excerpt, body (Markdown), coverUrl, tags, publishedAt, updatedAt, author } }`, or 404.

### `POST /public/v1/enquiries`
```json
{ "name": "…", "email": "…", "phone": "…", "company": "…", "service": "…", "message": "…", "page": "/contact",
  "turnstileToken": "<from the Turnstile widget>", "website": "" }
```
- Requires an `Origin` header listed in `SITE_ORIGINS` and a valid Cloudflare Turnstile token.
- `website` is a honeypot. Keep the field hidden and leave it empty.
- Each enquiry becomes a CRM lead with source **Website form**. Repeats from the same email within ten minutes are merged.
- Returns `202 { status: 'received' }`. Render the message as plain text; never inject it as HTML.

### Example (website)
```ts
const api = 'https://api.ascelstack.com';
const site = await fetch(`${api}/public/v1/site`).then((r) => r.json());
await fetch(`${api}/public/v1/enquiries`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ name, email, message, page: location.pathname, turnstileToken, website: '' }),
});
```

## Configuration

| Name | Where | Purpose |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | `wrangler secret put` | Database access. Server-only. |
| `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_ISSUER` | `wrangler secret put` | Sign-in verification |
| `FOUNDER_CEO_EMAIL` … `FOUNDER_CMO_EMAIL` | `wrangler secret put` | Founder allowlist |
| `BROWSER_AUTH_ORIGIN` | var | The API's own origin, used for sign-in pages |
| `SITE_ORIGINS` | var | For example `https://ascelstack.com,https://www.ascelstack.com` |
| `TURNSTILE_SECRET_KEY` | `wrangler secret put` | Enquiry bot protection |
| `DESKTOP_RATE_LIMIT`, `API_RATE_LIMIT`, `PUBLIC_RATE_LIMIT` | `wrangler.jsonc` | Rate limiter bindings |

The Worker has `workers_dev` and preview URLs turned off. A route such as `api.ascelstack.com` is added only when a release is approved.

## Going live (checklist — needs founder approval)

1. Create a **production** Supabase project. Apply both migrations in order, then confirm that `anon` and `authenticated` cannot select any `ascel_*` table.
2. Create a production Clerk instance with Google sign-in only and invitations only.
3. Set every secret with `wrangler secret put`, set `SITE_ORIGINS`, and add the `api.ascelstack.com` route.
4. Run `wrangler deploy` and check `GET /health`.
5. Build signed desktop releases with `ASCELSTACK_API_ORIGIN=https://api.ascelstack.com`.
6. Bootstrap the first founder device as described in [FOUNDATION.md](FOUNDATION.md). Founders then invite staff from **People → Staff**.
7. Point ascelstack.com at the `/public/v1` routes and add the Turnstile site key to its contact form.
