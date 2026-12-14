# Environments: Development and Production

This guide covers how the Issue Tracker MCP server is configured for its two environments, how to set up production from scratch, and how to ship a change from your laptop to production.

## TL;DR

| | Development | Production |
|---|---|---|
| **Runs** | Your machine (`pnpm dev`) | Cloudflare |
| **Worker** | n/a | `issue-tracker-mcp-production` |
| **URL** | `http://localhost:8787` | `https://issue-tracker.course-projects.ai-web.dev` |
| **D1 database** | Local SQLite in `.wrangler/state` | `issue-tracker-db-production` |
| **OAuth KV (grants, tokens)** | Local, in `.wrangler/state` | `OAUTH_KV` |
| **Secrets live in** | `.dev.vars` | `wrangler secret` |
| **Persona login** (`/authorize`) | Enabled | Enabled |
| **`/auth/dev-token`** | Enabled | 404 |
| **Demo data reset** | `pnpm db:reset:local` | Hourly + `pnpm db:reset:production` |
| **Logs** | Terminal | `pnpm tail` |
| **Deploy** | Never | `pnpm deploy`, or a push to `main` if Workers Builds is connected |

There is one hosted environment. Development never touches it: Wrangler simulates D1 and KV locally.

## How the Config Works

`wrangler.jsonc` describes production. Its top level is exactly what gets deployed, with no `env` blocks:

```jsonc
{
  "name": "issue-tracker-mcp-production",
  "routes": [{ "pattern": "issue-tracker.course-projects.ai-web.dev", "custom_domain": true }],
  "d1_databases": [ /* production database */ ],
  "kv_namespaces": [ /* production OAuth KV */ ],
  "vars": { "ENVIRONMENT": "production", "RESOURCE_URL": "https://…/mcp", ... }
}
```

Local runs override what differs:

- **`pnpm dev` passes `--var`** for `ENVIRONMENT` (`development`), `RESOURCE_URL` and `AUTH_SERVER_URL` (both `localhost:8787`). It also passes `--local-upstream localhost:8787`, because otherwise `wrangler dev` rewrites the request Host to the Custom Domain and Host validation answers `403`.
- **The tests** do the same through `miniflare.bindings` in `vitest.config.ts`.
- **D1 and KV are simulated locally** unless a binding sets `remote: true`, so the production ids in the file are never contacted by `pnpm dev` or `pnpm test`.
- **`ENVIRONMENT` tells the code where it's running.** `src/index.ts` reads it to decide whether `/auth/dev-token` exists. The check is fail-closed: anything other than `development`, including a missing value, disables the endpoint. Forgetting the override locally therefore fails safe rather than exposing anything.

> **Gotcha:** Don't run `wrangler dev` directly. Without the `--var` overrides it runs as `production`: the dev-token endpoint is off and requests for `localhost` are refused. Use `pnpm dev`.

> **Gotcha:** Git-connected Workers Builds run a bare `npx wrangler deploy` by default. That now works as-is, because the top level is production. If you ever set a different deploy command there, keep it free of `--env`.

## Development (Local)

Development needs no Cloudflare account. Wrangler simulates D1 with a local SQLite file.

```bash
pnpm install
cp .dev.vars.example .dev.vars   # AUTH_SECRET + the three persona passwords
pnpm db:migrate:local            # create tables in the local D1
pnpm db:reset:local              # load the shared demo project (seed.sql)
pnpm dev                         # http://localhost:8787
```

`pnpm dev` sets `RESOURCE_URL`, `AUTH_SERVER_URL` and `ENVIRONMENT` itself (see [How the Config Works](#how-the-config-works)). To run on a different port, pass `--port` and matching overrides, as shown in [Troubleshooting](#troubleshooting).

Get a token and make a request:

```bash
TOKEN=$(curl -s -X POST http://localhost:8787/auth/dev-token \
  -H "Content-Type: application/json" \
  -d '{"sub":"user-alice","scope":"admin"}' | jq -r .access_token)

curl -X POST http://localhost:8787/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

### Demo Data

Both environments hold one shared demo project, `proj-demo`. Alice (`admin`), Bob (`member`) and Carol (`viewer`) are all members of it, and it has 8 issues covering every status and priority. Its contents come from `seed.sql`.

A reset wipes **all** projects, issues, comments, members and activity, including anything students created, then reloads `seed.sql`. It never signs anyone out.

| Environment | When it resets |
|---|---|
| Development | Only when you run `pnpm db:reset:local` |
| Production | Every hour, on the hour (cron trigger), or on demand with `pnpm db:reset:production` |

To start completely fresh locally, delete `.wrangler/state` and run `pnpm db:migrate:local && pnpm db:reset:local`.

## Setting Up Production

Do this once, in your own Cloudflare account. This project's ids and hostname are already in `wrangler.jsonc`; swap in yours.

### Prerequisites

```bash
npx wrangler login     # opens a browser
npx wrangler whoami    # confirm you're on the right account
```

### 1. Create the D1 Database

```bash
npx wrangler d1 create issue-tracker-db-production
```

Copy the `database_id` from the output into `wrangler.jsonc`:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "issue-tracker-db-production",
    "database_id": "<paste here>"
  }
],
```

Keep the binding name `DB`. The code only knows `c.env.DB`.

Then create the KV namespace that holds OAuth grants and tokens, and paste its `id` into `kv_namespaces`:

```bash
npx wrangler kv namespace create OAUTH_KV
```

### 2. Choose the Hostname

Production is served on its own hostname, attached to the Worker as a [Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/). Pick a hostname in a zone that's on the same Cloudflare account as the Worker, with no existing DNS record. On deploy, Cloudflare creates the DNS record and the certificate for you. This project uses `issue-tracker.course-projects.ai-web.dev`. Swap in your own:

```jsonc
"workers_dev": false,
"routes": [{ "pattern": "issue-tracker.example.com", "custom_domain": true }],
...
"vars": {
  "ENVIRONMENT": "production",
  "RESOURCE_URL": "https://issue-tracker.example.com/mcp",
  "AUTH_SERVER_URL": "https://issue-tracker.example.com"
}
```

`RESOURCE_URL` must match the deployed URL **exactly**, including `/mcp` and with no trailing slash. It's compared against the `aud` claim of every token. A mismatch means every request fails with `401 Token resource mismatch`.

`workers_dev: false` turns off the `*.workers.dev` URL. The Host check only serves the host in `RESOURCE_URL`, so the workers.dev URL could only ever answer `403`.

> **Changing the hostname later** changes the OAuth issuer and token audience. Existing sessions stop working, and every client has to remove the server, add the new URL and sign in again. Persona passwords don't change.

### 3. Apply the Schema and Load the Demo Data

```bash
pnpm db:migrate:production
pnpm db:reset:production
```

The first command runs `schema.sql` against the remote database. Every statement uses `IF NOT EXISTS`, so running it again is harmless once the database is up to date. A database created before lesson 16 needs the one-off migration in [Schema Changes](#schema-changes) first. The second loads the demo project from `seed.sql`. After the first deploy, the hourly cron keeps it in that state.

### 4. Set the Secrets

Four secrets. For each one, generate a random value and paste it when Wrangler prompts:

```bash
openssl rand -hex 32                                  # AUTH_SECRET (dev-token signing key)
npx wrangler secret put AUTH_SECRET

openssl rand -base64 18                               # one per persona, e.g. "q3J8…"
npx wrangler secret put PERSONA_PASSWORD_ADMIN        # Alice
npx wrangler secret put PERSONA_PASSWORD_MEMBER       # Bob
npx wrangler secret put PERSONA_PASSWORD_VIEWER       # Carol
```

If the Worker doesn't exist yet, Wrangler offers to create it. **Use values that differ from your `.dev.vars`**, so local passwords can't sign in to production. The persona passwords are what you give students. Keep them somewhere private, such as your course platform, not the repo. A persona whose password isn't set can't sign in at all.

Never put the secret in `wrangler.jsonc` or pass it as a command-line argument. The config file is committed, and CLI arguments end up in shell history.

### 5. Deploy

```bash
npx wrangler deploy --dry-run   # optional: check bindings first
pnpm deploy
```

The dry-run prints the bindings table. Check that `env.DB` points at `issue-tracker-db-production` and that `ENVIRONMENT` is `"production"`.

The deploy output lists the Custom Domain under the triggers. On the first deploy to a new hostname, Cloudflare still has to issue the certificate, so HTTPS requests can fail for a minute or two.

### 6. Verify

```bash
URL=https://issue-tracker.course-projects.ai-web.dev

# Unauthenticated MCP request → 401 with a WWW-Authenticate header
curl -i -X POST $URL/mcp

# Protected resource metadata → JSON with your RESOURCE_URL
curl $URL/.well-known/oauth-protected-resource/mcp

# Dev token endpoint → 404 (disabled outside development)
curl -i -X POST $URL/auth/dev-token

# The workers.dev URL is off → Cloudflare's own error, not a response from the Worker
curl -i https://issue-tracker-mcp-production.<subdomain>.workers.dev/mcp
```

Then sign in end to end with Claude Code:

```bash
claude mcp add --transport http issue-tracker $URL/mcp
```

Run `/mcp`, authenticate, and sign in as Carol on the login page that opens. Ask Claude to search the demo issues (this should work), then to create an issue (this should be refused with `Forbidden`). If both behave as described, production is set up.

## Shipping a Change

```
local (pnpm dev)  →  production
```

1. **Develop and test locally** with `pnpm dev`. Run `pnpm typecheck` and `pnpm test` before you commit.
2. **Deploy to production** with `pnpm deploy`, or push to `main` if the Worker is connected to Workers Builds. Watch `pnpm tail` while you check it from Claude Code.

There's no staging step, so test locally first. Each `pnpm deploy` bundles your working tree, so uncommitted edits ship too. Pushing to `main` deploys exactly the pushed commit.

### Schema Changes

Apply schema changes **before** the code that depends on them:

```bash
pnpm db:migrate:production   # then deploy
```

If the change touches tables the demo uses, update `seed.sql` in the same commit and check it with `pnpm db:reset:local`. The hourly cron runs `seed.sql` in production, so a seed that no longer matches the schema breaks the reset.

`schema.sql` only creates objects that don't exist. It can't alter an existing table. Columns added later ship twice: in `schema.sql` for fresh databases, and as a one-off file in `migrations/` for databases that already exist.

| File | Adds | Needed by |
|---|---|---|
| `migrations/0001_issue_external_id.sql` | `issues.external_id` and its unique index | Databases created at lesson 13 or earlier |

For each existing database, run the one-off file **once**, then `schema.sql`, then deploy:

```bash
npx wrangler d1 execute DB --remote --file=migrations/0001_issue_external_id.sql
pnpm db:migrate:production   # then deploy
```

The order matters. The new `schema.sql` creates an index on the new column, so it fails with `no such column: external_id` on a database that hasn't been migrated. The new code writes the column on every `create_issue`. Old code ignores the extra column, so migrating first is always safe. Running the one-off file a second time fails harmlessly with `duplicate column name`.

These aren't `wrangler d1 migrations` files: nothing records which databases have had them. Don't run `wrangler d1 migrations apply` on this folder. If this project grows more of them, switch to D1 migrations properly, which track what each database has already applied.

### Rolling Back

```bash
npx wrangler deployments list
npx wrangler rollback            # previous version
npx wrangler rollback <VERSION_ID>
```

Rollback restores code, not data. A rollback doesn't undo a schema change or rows written in the meantime.

## Adding a Variable or Binding

A new var or binding goes in **three** places:

1. `wrangler.jsonc` (production)
2. A local override, if development needs a different value: add `--var NAME:value` to `dev` in `package.json`, and to `miniflare.bindings` in `vitest.config.ts`. Bindings need nothing, since they're simulated locally.
3. The `Bindings` type in `src/index.ts`

For a new **secret**, skip `wrangler.jsonc`. Add it to `.dev.vars` and `.dev.vars.example` (placeholder value only), run `wrangler secret put <NAME>`, and add it to the `Bindings` type. Add a test-only value to `miniflare.bindings` in `vitest.config.ts`.

Run `npx wrangler deploy --dry-run` afterwards and confirm the new binding appears in the table.

## Authentication per Environment

| Environment | How clients get a token |
|---|---|
| Development | The persona login (OAuth, via `/authorize`) **or** `POST /auth/dev-token` (HS256, signed with `.dev.vars` `AUTH_SECRET`). Both kinds of token are accepted at `/mcp`. |
| Production | The persona login only. Dev tokens get `401` even if someone has the signing secret. |

## Rotating Persona Passwords

Between cohorts, or if a password leaks:

```bash
npx wrangler secret put PERSONA_PASSWORD_VIEWER   # and/or _ADMIN, _MEMBER
```

That's the whole procedure, with no script to run. Each token records a fingerprint of the persona's password at sign-in. Once the password changes, existing sessions for that persona get `401` on their next request, and Claude Code sends the student back to the login page. Give students the new password.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `This Worker requires compatibility date "…", but the newest date supported by this server binary is "…"` | `compatibility_date` is newer than your installed Wrangler's runtime | Lower the date to the one in the message, or upgrade Wrangler: `pnpm add -D wrangler@latest` |
| `401 Token resource mismatch` | `RESOURCE_URL` doesn't match the token's `aud` | Make `RESOURCE_URL` exactly the deployed `/mcp` URL and get a fresh token |
| `5xx` on `/mcp` or `/oauth/token` in production | `OAUTH_KV` has a wrong id, or the namespace doesn't exist | `npx wrangler kv namespace create OAUTH_KV` and paste the id |
| `/auth/dev-token` returns `500` in development | `AUTH_SECRET` missing from `.dev.vars` | Copy it from `.dev.vars.example` and restart `pnpm dev` |
| `no such table: issues` | Schema not applied to that database | `pnpm db:migrate:local` or `pnpm db:migrate:production` |
| `no such column: external_id` from `create_issue` or `db:migrate:production` | Database created before lesson 16 | Run `migrations/0001_issue_external_id.sql` once on it (see [Schema Changes](#schema-changes)) |
| Login fails with "This app could not be verified." | The client's Client ID Metadata Document couldn't be fetched (it's private, unreachable, or the `global_fetch_strictly_public` flag blocked a private address) | Check the client's `client_id` URL is public. Clients can still register through `/oauth/register` instead. |
| "Incorrect persona or password." with the right password | That persona's `PERSONA_PASSWORD_*` isn't set in this environment | `npx wrangler secret list`, then `secret put` the missing one |
| `403 Forbidden: unexpected Host` on every request | The request's host doesn't match the host in `RESOURCE_URL` (DNS-rebinding protection) | Set `RESOURCE_URL` to exactly the deployed URL. Locally, run `pnpm dev` rather than `wrangler dev` directly, and keep to the port in its `--var` overrides |
| `403` with `error code: 1050` on every path, and `wrangler tail` shows no requests | A Cloudflare Zero Trust Access application covers this hostname (often a wildcard such as `*.example.com`), so the edge blocks requests before the Worker runs | In Zero Trust → Access → Applications, add a self-hosted app for exactly this hostname with a **Bypass / Everyone** policy. MCP clients can't complete an Access login; the server's own OAuth is the auth layer. |
| TLS or handshake errors right after the first deploy to a new hostname | The Custom Domain's certificate is still being issued | Wait a minute or two and retry. If it persists, check the Worker's **Settings → Domains & Routes** in the dashboard |
| `wrangler dev` answers `403` on every request, or `/auth/dev-token` is `404` locally | `wrangler dev` was run directly, so it used the production `vars` and rewrote the Host to the Custom Domain | Use `pnpm dev` |
| Deploy fails saying the hostname already has a DNS record | A Custom Domain can't take over an existing record | Delete the old record in the zone's DNS settings, then deploy again |
| `pnpm dev` says port 8787 is in use | Another `wrangler dev` is still running | Stop it, or run on another port with matching overrides: `pnpm dev --port 8788 --local-upstream localhost:8788 --var RESOURCE_URL:http://localhost:8788/mcp --var AUTH_SERVER_URL:http://localhost:8788` |
