import { configuredOrigin, type Env } from './config';

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
}

export function browserPage(env: Env, id: string) {
  const issuer = configuredOrigin(env.CLERK_ISSUER);
  if (!/^pk_(test|live)_[a-zA-Z0-9+/=]+$/.test(env.CLERK_PUBLISHABLE_KEY)) {
    throw new Error('Missing browser sign-in configuration');
  }
  const code = id.slice(0, 8).toUpperCase();
  const src = escapeHtml(issuer);
  const key = escapeHtml(env.CLERK_PUBLISHABLE_KEY);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AscelStack One · Approve desktop sign-in</title>
<style>
:root{color-scheme:light dark;font:16px system-ui;--outline:#87879c80}
main{width:min(440px,calc(100% - 40px));margin:8vh auto}
h1{letter-spacing:-.04em} p{line-height:1.5}
code{display:inline-block;border:1px solid var(--outline);border-radius:7px;padding:.4em .7em;letter-spacing:.12em}
button{font:inherit;font-weight:650;padding:.6em .9em;border:1px solid var(--outline);border-radius:7px;cursor:pointer}
button:disabled{cursor:wait}
</style>
<script defer crossorigin="anonymous" src="${src}/npm/@clerk/ui@1/dist/ui.browser.js"></script>
<script defer crossorigin="anonymous" data-clerk-publishable-key="${key}" src="${src}/npm/@clerk/clerk-js@6/dist/clerk.browser.js"></script>
<script defer src="/desktop/authorize.js"></script>
</head>
<body><main data-challenge="${id}">
<p>AscelStack One</p>
<h1>Approve desktop sign-in</h1>
<p>Confirm this code matches the one shown in your desktop app.</p>
<code>${code}</code>
<p id="message" role="status">Loading member sign-in…</p>
<div id="clerk-sign-in"></div>
<button id="approve" type="button" hidden>Approve sign-in</button>
</main></body></html>`;
}

export const browserScript = `(async () => {
  const message = document.querySelector('#message');
  const approve = document.querySelector('#approve');
  try {
    if (!window.Clerk) throw new Error('Clerk did not load');
    await window.Clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } });
    if (!window.Clerk.session) {
      window.Clerk.mountSignIn(document.querySelector('#clerk-sign-in'), {
        routing: 'hash',
        forceRedirectUrl: window.location.origin + window.location.pathname + window.location.search,
        withSignUp: false,
      });
      message.textContent = 'Sign in with your invited Google account.';
      return;
    }
    const email = window.Clerk.user?.primaryEmailAddress?.emailAddress;
    message.textContent = email ? 'Signed in as ' + email + '.' : 'Your account is signed in.';
    approve.hidden = false;
    approve.addEventListener('click', async () => {
      approve.disabled = true;
      try {
        const token = await window.Clerk.session.getToken({ skipCache: true });
        if (!token) throw new Error();
        const response = await fetch('/v1/desktop/authorize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ challengeId: document.querySelector('main').dataset.challenge }),
        });
        if (!response.ok) {
          message.textContent = response.status === 403
            ? 'This account or device is not eligible for access.'
            : response.status === 410 ? 'The request expired. Start again in the desktop app.'
            : response.status === 409 ? 'This request was already approved. Return to the desktop app.'
            : 'Could not approve sign-in. Try again.';
          approve.disabled = [403, 409, 410].includes(response.status);
          return;
        }
        approve.hidden = true;
        message.textContent = 'Sign-in approved. Return to AscelStack One to continue.';
      } catch {
        message.textContent = 'Could not approve sign-in. Try again.';
        approve.disabled = false;
      }
    });
  } catch {
    message.textContent = 'Member sign-in could not load. Reload the page to try again.';
  }
})();`;
