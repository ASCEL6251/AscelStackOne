# Security policy

## Reporting a vulnerability

Please **do not open a public issue**. Report security problems privately through GitHub's **Report a vulnerability** button (the repository's Security tab). Include steps to reproduce and the impact. We aim to acknowledge reports within 3 working days.

## Supported versions

Only the latest release line receives security fixes. Today that is 0.3.x.

## Principles this codebase follows

- Secrets never live in the desktop app or in this repository. Configure them with `wrangler secret put`. `.env`, `.dev.vars` and release artifacts are git-ignored.
- Authorization is enforced in PostgreSQL, not in the UI. The UI only hides actions a member can't perform.
- Every write is versioned and audited. The audit log can't be edited or disabled from the app.
- Development-only code (the sample accounts and the role switcher) is compiled out of release builds.
- Production changes to the database, the API or ascelstack.com need founder approval.
