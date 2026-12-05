# AscelStack One foundation

## Current slice

The native desktop app opens a live workspace after an invited member signs in through the system browser and an authorized founder approves the device. The live workspace supports listing and creating durable project records, assigning staff, and managing registered devices. Staff see assigned projects. The dashboard design preview uses its own sample accounts and remains available through Vite.

| Operation | Access |
| --- | --- |
| View company projects | CEO, CTO, CFO, COO, CMO |
| Create a project or manage its staff assignments | CEO, CTO, COO |
| View assigned projects | Staff |
| List, approve, or revoke registered devices | Active founders with an approved device |
| Provision member records | Trusted database operator in this slice |

The initial writer roles were chosen for this slice. Individual grants and in-app member invitations are still pending.

## Development setup

Use a separate development Supabase project, Clerk instance, and Worker configuration. The reference website and its Neon database have independent configuration.

1. Apply both migrations in order to the development database: [the foundation migration](../supabase/migrations/202612050001_desktop_foundation.sql), then [the workspace platform migration](../supabase/migrations/202612060001_workspace_platform.sql). They create tables and RPCs prefixed with `ascel_`. No database role gets direct table access; only the Worker’s service role may call the RPCs.
2. Configure the dedicated Clerk instance for invite-only registration and Google sign-in. Use the Clerk Frontend API origin as `CLERK_ISSUER`. Restrict sign-in methods to the approved company policy in Clerk.
3. In `services/api`, run `npm ci` and copy `.dev.vars.example` to `.dev.vars`. Set the Clerk keys, database origin and server-only legacy Supabase service role key, the founder role allowlist, and the exact browser sign-in origin. Run `npm run dev`. Verify `GET /health` on that origin.
4. Provision each invited account in `public.ascel_members` with its actual Clerk user ID, verified primary email in lowercase, display name, and approved role. Provisioning uses the dedicated development database’s operator connection. Each founder email must also match its explicit `FOUNDER_*_EMAIL` Worker binding. The verified email and Clerk user ID both have to match before a browser can authorize the request.
5. In `apps/desktop`, run `npm ci`. Copy `.env.example` to `.env` and set `ASCELSTACK_API_ORIGIN` (for example `http://localhost:8787`), then run `npm run tauri -- dev`. The build script reads only that key from `.env` at build time; a value set in the shell takes precedence. Use the same origin as `BROWSER_AUTH_ORIGIN`. If the standalone Vite preview already uses port 1420, stop it first. Rust and the relevant [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/) are needed.
6. Enter a recognizable device name and start sign-in in the desktop app. Compare the displayed code in both windows and approve the request in the system browser. The app waits for device approval.
7. A trusted development database operator approves the first founder device after checking the device label and matching member. Use the selected device UUID with the example below. That founder can approve later devices from the **Devices** page.

```sql
-- First founder device only. Substitute the reviewed device UUID.
with approved as (
  update public.ascel_devices d
     set status = 'approved'
    from public.ascel_members m
   where d.id = '<reviewed-dev-device-uuid>'::uuid
     and d.member_id = m.id and m.active and m.role <> 'Staff' and d.status = 'pending'
  returning d.id, d.member_id
)
insert into public.ascel_audit (actor_id, action, subject_id)
select member_id, 'device.bootstrap_approved', id from approved;
```

To test a staff assignment, open **Manage staff** on a project with a CEO, CTO, or COO account and enter an active staff member’s email. That project appears in **My projects** for the assigned member.

## Session and storage behavior

The Worker verifies the browser’s Clerk identity and binds a ten-minute handoff to the desktop verifier. The database consumes a successful handoff once. The native app keeps the device credential in macOS Keychain or Windows Credential Manager and keeps the online session token in Rust memory. Each project request checks the active member, approved device, and unexpired session in PostgreSQL. The longest session is eight hours. The UI checks authorization periodically and signs out after ten minutes of inactivity. Revocation removes the device’s online sessions. The Worker prunes expired handoffs and sessions hourly.

Release builds use HTTPS for the configurable API origin. The operating-system bridge exposes the named workspace operations and opens the configured sign-in page in the default browser. The PostgreSQL tables enable row-level security and grant direct API access to the service role needed by the Worker. Client roles receive no direct table access. Production needs a dedicated Supabase project and managed Worker secrets.

## Verification and pending work

- From `services/api`, run `npm run check` and `npm test`. The integration test runs the actual SQL migration in a local PostgreSQL runtime and supplies fixture Clerk identities.
- From `apps/desktop`, run `npm run build` for the React and TypeScript build.
- Live Google OAuth and hosted Supabase verification require the dedicated environment. Native Windows verification is a separate platform check.
- See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for what is connected and what remains, and [API.md](API.md) for endpoints and the public website integration.
