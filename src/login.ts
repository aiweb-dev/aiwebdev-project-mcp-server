import { AuthorizationError, CimdFetchError, type ConsentDescription } from '@cloudflare/workers-oauth-provider';
import type { Hono } from 'hono';
import type { Bindings } from './index.js';
import { getAuthorizationServer, type AuthProps } from './oauth.js';
import { PERSONAS, passwordFingerprint, verifyPersonaPassword } from './personas.js';

// The persona login is also the OAuth consent page: the student picks a
// simulated user, proves it with that persona's password, and allows the
// client to act as them. Follows the library's docs/consent-page.md.

const LOGIN_FAILED = 'Incorrect persona or password.';

const ROLE_HINTS: Record<string, string> = {
  admin: 'can do everything, including delete projects',
  member: 'can create and edit issues',
  viewer: 'read-only',
};

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const NO_FRAMING = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
};

// shadcn/ui look (zinc palette, new-york radius and rings) in plain CSS:
// the page is server-rendered with no build step, so no Tailwind or React.
const STYLES = `
:root{--background:0 0% 100%;--foreground:240 10% 3.9%;--card:0 0% 100%;--muted:240 4.8% 95.9%;--muted-foreground:240 3.8% 46.1%;--border:240 5.9% 90%;--input:240 5.9% 90%;--primary:240 5.9% 10%;--primary-foreground:0 0% 98%;--accent:240 4.8% 95.9%;--destructive:0 72% 51%;--warning:38 92% 50%;--ring:240 5.9% 10%;--radius:.5rem;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--background:240 10% 3.9%;--foreground:0 0% 98%;--card:240 10% 5.5%;--muted:240 3.7% 15.9%;--muted-foreground:240 5% 64.9%;--border:240 3.7% 15.9%;--input:240 3.7% 15.9%;--primary:0 0% 98%;--primary-foreground:240 5.9% 10%;--accent:240 3.7% 15.9%;--destructive:0 72% 60%;--ring:240 4.9% 83.9%;color-scheme:dark}}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:1.5rem;background:hsl(var(--muted)/.4);color:hsl(var(--foreground));font:14px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
.card{width:100%;max-width:26rem;background:hsl(var(--card));border:1px solid hsl(var(--border));border-radius:calc(var(--radius) + 4px);box-shadow:0 1px 3px rgb(0 0 0/.06),0 1px 2px rgb(0 0 0/.04)}
.header{padding:1.5rem 1.5rem 0}.content{padding:1.25rem 1.5rem}.footer{display:flex;flex-direction:row-reverse;gap:.5rem;padding:0 1.5rem 1.5rem}
.logo{display:inline-flex;align-items:center;justify-content:center;width:2.25rem;height:2.25rem;margin-bottom:1rem;border-radius:var(--radius);background:hsl(var(--primary));color:hsl(var(--primary-foreground))}
h1{margin:0;font-size:1.25rem;font-weight:600;letter-spacing:-.025em;line-height:1.3}
.description{margin:.375rem 0 0;color:hsl(var(--muted-foreground))}.description strong{color:hsl(var(--foreground));font-weight:500}
.alert{display:flex;gap:.625rem;margin:0 0 1rem;padding:.75rem 1rem;border:1px solid hsl(var(--border));border-radius:var(--radius);font-size:13px}
.alert svg{flex:none;margin-top:2px}.alert-warning{border-color:hsl(var(--warning)/.5);color:hsl(var(--foreground))}.alert-warning svg{color:hsl(var(--warning))}
.alert-destructive{border-color:hsl(var(--destructive)/.5);color:hsl(var(--destructive))}
fieldset{margin:0 0 1.25rem;padding:0;border:0}
.label{display:block;margin-bottom:.5rem;font-size:14px;font-weight:500;line-height:1}
.personas{display:grid;gap:.5rem}
.persona{position:relative;display:flex;align-items:center;gap:.75rem;padding:.75rem;border:1px solid hsl(var(--border));border-radius:var(--radius);cursor:pointer;transition:background-color .15s,border-color .15s}
.persona:hover{background:hsl(var(--accent)/.6)}
.persona:has(input:checked){border-color:hsl(var(--primary));background:hsl(var(--accent)/.6)}
.persona:has(input:focus-visible){outline:2px solid hsl(var(--ring));outline-offset:2px}
.persona input{position:absolute;opacity:0;pointer-events:none}
.avatar{flex:none;display:flex;align-items:center;justify-content:center;width:2.25rem;height:2.25rem;border-radius:9999px;background:hsl(var(--muted));font-weight:500}
.persona-text{flex:1;min-width:0}.persona-name{display:flex;align-items:center;gap:.5rem;font-weight:500}
.persona-hint{color:hsl(var(--muted-foreground));font-size:13px}
.badge{display:inline-flex;padding:0 .5rem;border:1px solid hsl(var(--border));border-radius:9999px;font-size:11px;font-weight:500;line-height:1.25rem;text-transform:capitalize;color:hsl(var(--muted-foreground))}
.check{flex:none;width:1rem;height:1rem;border:1px solid hsl(var(--primary));border-radius:9999px}
.persona:has(input:checked) .check{background:radial-gradient(circle,hsl(var(--primary)) 0 .25rem,transparent .3rem)}
.input{display:block;width:100%;height:2.25rem;padding:0 .75rem;border:1px solid hsl(var(--input));border-radius:var(--radius);background:transparent;color:inherit;font:inherit;box-shadow:0 1px 2px rgb(0 0 0/.04)}
.input:focus-visible{outline:none;border-color:hsl(var(--ring));box-shadow:0 0 0 3px hsl(var(--ring)/.2)}
.btn{display:inline-flex;flex:1;align-items:center;justify-content:center;height:2.25rem;padding:0 1rem;border:1px solid transparent;border-radius:var(--radius);font:inherit;font-weight:500;cursor:pointer;transition:background-color .15s,opacity .15s}
.btn:focus-visible{outline:2px solid hsl(var(--ring));outline-offset:2px}
.btn-primary{background:hsl(var(--primary));color:hsl(var(--primary-foreground))}.btn-primary:hover{opacity:.9}
.btn-outline{flex:0 0 auto;background:transparent;border-color:hsl(var(--input));color:inherit}.btn-outline:hover{background:hsl(var(--accent))}
.note{margin:1rem 0 0;text-align:center;color:hsl(var(--muted-foreground));font-size:12px}
`;

const ICON_LOCK =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
const ICON_ALERT =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>';

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${STYLES}</style>
<body>
<main class="card">
${body}
</main>
</body>
</html>`;
}

export function renderLoginPage(details: ConsentDescription, handle: string, error?: string): string {
  const client = escape(details.clientName);
  const origin = details.clientDomain
    ? `Published by <strong>${escape(details.clientDomain)}</strong>.`
    : 'This app registered itself; its name is not verified.';
  const personas = PERSONAS.map(
    (persona, i) => `
      <label class="persona">
        <input type="radio" name="persona" value="${escape(persona.id)}"${i === 0 ? ' checked' : ''}>
        <span class="avatar" aria-hidden="true">${escape(persona.name.charAt(0))}</span>
        <span class="persona-text">
          <span class="persona-name">${escape(persona.name)} <span class="badge">${persona.role}</span></span>
          <span class="persona-hint">${ROLE_HINTS[persona.role]}</span>
        </span>
        <span class="check" aria-hidden="true"></span>
      </label>`,
  ).join('');
  return page(
    'Sign in to Issue Tracker MCP',
    `<div class="header">
  <div class="logo">${ICON_LOCK}</div>
  <h1>Sign in to Issue Tracker MCP</h1>
  <p class="description"><strong>${client}</strong> wants to use the issue tracker as you. ${origin}
  Access will be sent to <strong>${escape(details.redirectHost)}</strong>.</p>
</div>
<form method="post">
  <div class="content">
    ${details.redirectIsLoopback ? `<div class="alert alert-warning">${ICON_ALERT}<p style="margin:0"><strong>This sends access to an app on your computer.</strong> Continue only if you just started signing in from it.</p></div>` : ''}
    ${error ? `<div class="alert alert-destructive" role="alert">${ICON_ALERT}<span>${escape(error)}</span></div>` : ''}
    <input type="hidden" name="handle" value="${escape(handle)}">
    <fieldset>
      <legend class="label">Sign in as</legend>
      <div class="personas">${personas}
      </div>
    </fieldset>
    <label class="label" for="password">Password</label>
    <input class="input" id="password" type="password" name="password" autocomplete="current-password" required>
  </div>
  <div class="footer">
    <button class="btn btn-primary" name="decision" value="approve">Sign in and allow</button>
    <button class="btn btn-outline" name="decision" value="deny" formnovalidate>Deny</button>
  </div>
</form>`,
  );
}

function errorPage(message: string, status: number): Response {
  return new Response(
    page(
      'Sign-in problem',
      `<div class="header"><div class="logo">${ICON_ALERT}</div><h1>Sign-in problem</h1></div>
<div class="content"><div class="alert alert-destructive" role="alert">${ICON_ALERT}<span>${escape(message)}</span></div>
<p class="description" style="margin:0">Start signing in again from your MCP client.</p></div>`,
    ),
    { status, headers: NO_FRAMING },
  );
}

// Errors from the library: redirect only when it has validated where to send them.
function handleAuthorizationError(error: unknown): Response {
  if (error instanceof AuthorizationError && error.redirectTo) {
    return Response.redirect(error.redirectTo, 302);
  }
  if (error instanceof AuthorizationError) return errorPage(error.description, 400);
  if (error instanceof CimdFetchError) return errorPage('This app could not be verified.', 400);
  throw error; // a bug or an outage: let it surface as a 500
}

export function registerLoginRoutes(app: Hono<{ Bindings: Bindings }>): void {
  app.get('/authorize', async (c) => {
    try {
      const oauth = getAuthorizationServer(c.env).getOAuthApi(c.env);
      const request = await oauth.parseAuthRequest(c.req.raw);
      const details = await oauth.describeConsent(request);
      const consent = await oauth.beginConsent(request);
      for (const [name, value] of Object.entries(NO_FRAMING)) consent.headers.set(name, value);
      return new Response(renderLoginPage(details, consent.handle), { headers: consent.headers });
    } catch (error) {
      return handleAuthorizationError(error);
    }
  });

  app.post('/authorize', async (c) => {
    try {
      const oauth = getAuthorizationServer(c.env).getOAuthApi(c.env);
      const form = await c.req.formData();
      const handle = String(form.get('handle') ?? '');

      if (form.get('decision') !== 'approve') {
        const denied = await oauth.denyConsent(c.req.raw, handle);
        denied.headers.set('Location', denied.redirectTo);
        return new Response(null, { status: 302, headers: denied.headers });
      }

      const persona = await verifyPersonaPassword(
        c.env,
        String(form.get('persona') ?? ''),
        String(form.get('password') ?? ''),
      );
      if (!persona) {
        // The handle is only spent by approve/deny, so the same form can be shown again.
        const request = await oauth.parseAuthRequest(c.req.raw);
        const details = await oauth.describeConsent(request);
        return new Response(renderLoginPage(details, handle, LOGIN_FAILED), { status: 401, headers: NO_FRAMING });
      }

      // The role comes from the persona, never from what the client asked for.
      const scope = [persona.role];
      const approved = await oauth.approveConsent(c.req.raw, handle, { scope });
      const props: AuthProps = {
        userId: persona.id,
        role: persona.role,
        pwfp: await passwordFingerprint(c.env, persona),
      };
      const { redirectTo } = await oauth.completeAuthorization({
        request: approved.request, // from storage, not from the form
        userId: persona.id,
        metadata: { persona: persona.id },
        scope,
        props,
      });
      approved.headers.set('Location', redirectTo);
      return new Response(null, { status: 302, headers: approved.headers });
    } catch (error) {
      return handleAuthorizationError(error);
    }
  });
}
