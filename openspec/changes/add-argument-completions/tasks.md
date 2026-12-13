# Tasks

## 1. Membership-scoped issue lookup

- [ ] 1.1 Add `Store.listAccessibleIssueIds(prefix)` in `src/store.ts`. It joins `issues` to `members` on `auth.userId`, matches the ID by case-insensitive prefix with `%`/`_` escaped, and orders by ID (design Decision 2). Add Store-level tests in a new `test/completions.test.ts`: Bob gets every `demo-issue-*` ID, a non-member (`user-dave`) gets `[]`, and a prefix containing `%` matches literally. Verify with `pnpm test`.

## 2. Completion callbacks

- [ ] 2.1 Add the shared `matchesPrefix` helper (case-insensitive, empty value matches everything; design Decision 4). Cover it with unit cases in `test/completions.test.ts`.
- [ ] 2.2 Wrap `sprint_summary`'s `project_name` in `src/prompts/index.ts` with `completable(...)`, suggesting the names from `store.listProjects()`. This means `registerPrompts` now takes the store, so update the call in `src/server.ts`. Verify with an MCP-level test: `completion/complete` for `ref/prompt` returns `Demo: Course Issue Tracker` for Bob with `Demo` and with `demo:`.
- [ ] 2.3 Add `complete: { projectId }` to both project `ResourceTemplate`s in `src/resources/projects.ts`, suggesting IDs from `store.listProjects()`. Verify with MCP-level tests: Bob (board, `proj-`), Bob (activity, empty value), and Carol (board, `proj-`) all get `proj-demo`.
- [ ] 2.4 Add `complete: { issueId }` to the issue `ResourceTemplate` in `src/resources/issues.ts`, using `store.listAccessibleIssueIds`. Verify with MCP-level tests: Bob with `demo-issue-` gets every demo issue ID, and `zzz` gets `[]`.
- [ ] 2.5 Add a comment in `src/server.ts` explaining that completion callbacks rely on the per-request, user-scoped store (design Risks).

## 3. Authorization and protocol checks

- [ ] 3.1 Add MCP-level tests for the spec's "Suggestions respect project membership" scenarios. A dev token for a non-member gets empty `values` for the board `projectId`, `issueId`, and `sprint_summary.project_name`. Run each straight after a member request in the same test, to catch leakage across requests.
- [ ] 3.2 Add tests for the remaining requirements: `server/discover` includes `capabilities.completions`; `completion/complete` with no token returns `401` with a `resource_metadata` challenge; `triage_issue.title` returns empty `values` without an error; and more than 100 matching issues give exactly 100 values with `hasMore: true` (insert extra issues into `proj-demo` inside the test). Verify with `pnpm test`, then `pnpm typecheck`.

## 4. README: completions, logging, experimental and extensions

- [ ] 4.1 Add a **Completions** subsection under "MCP Features Demonstrated" in `README.md`: what gets completed, the membership rule and why a completion endpoint is a read endpoint, and a `completion/complete` request/response example copied from what the tests in group 3 observe. Mark the completable argument and variables in the Prompts and Resources tables.
- [ ] 4.2 Add a **Logging** subsection. Cover the `logging` capability's deprecation (SEP-2577, kept for at least 12 months), why it doesn't fit a stateless protocol (`logging/setLevel` was session state, and `notifications/message` went to the client rather than the developer), and what to use here instead: `observability.enabled` in `wrangler.jsonc`, `pnpm tail:staging`/`tail:production`, stderr for stdio servers, and OpenTelemetry with the `traceparent`/`tracestate` `_meta` keys (SEP-414). Check every named script and setting against `package.json` and `wrangler.jsonc`.
- [ ] 4.3 Add an **Experimental & Extensions** subsection explaining the `experimental` and `extensions` capability maps on both client and server: what each is for, and that both sides must opt in. State that this server declares neither. Check the field names against `ServerCapabilitiesSchema` in `@modelcontextprotocol/core`.

## 5. Tasks correction (README + MIGRATION)

- [ ] 5.1 Replace the Tasks note under "Progress Notifications" in `README.md` with an accurate "What happened to Tasks" note: the real 2025-11-25 wire vocabulary, deprecated with no SDK runtime, and progress covering only in-request work. Update the "Spec Version" bullets (Tasks wording; add the logging deprecation and completions). Verify `grep -n "io.modelcontextprotocol/tasks\|createTask" README.md` returns nothing.
- [ ] 5.2 Rewrite `MIGRATION.md` section 4 as described in design Decision 5: the real "Before" wire exchange (`params.task.ttl` → `CreateTaskResult` → `tasks/get`/`tasks/result`, `notifications/tasks/status`, `execution.taskSupport`), the current progress example, a "Why" that explains the lifetime difference, and the `start_x`/`get_x_status` durable-job pattern for work that has to survive a disconnect. Check every method and field name against the schemas in `@modelcontextprotocol/core`, then verify the same grep returns nothing in `MIGRATION.md`.
- [ ] 5.3 Update the `MIGRATION.md` quick-reference rows for Tasks and `notifications/message` (logging), keeping their wording in line with sections 4.2 and 5.2.

## 6. Integration check

- [ ] 6.1 Run `pnpm test` and `pnpm typecheck` and confirm both pass. Then run `pnpm dev` and use `pnpm inspect` to request a completion for `tracker://issues/{issueId}` as Carol, and check that the suggestions match what the README documents.

## Workflow follow-up

- Deploy to staging (`pnpm deploy:staging`) and check completions as Carol from Claude Code before deploying to production.
- Archive the change with `/opsx:archive` once it's reviewed. That creates `openspec/specs/argument-completion/spec.md`.
