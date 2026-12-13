# Design

## Context

- `src/index.ts` creates a new `Store` and `McpServer` for **every request**: `new Store(env.DB, { userId, scopes })` is passed to `createServer(store, bus)`. Any callback registered in `createServer` closes over a store already scoped to the signed-in user.
- `Store.listProjects()` already joins on `members` when `auth.userId` is set, so it returns only the caller's projects. There's no membership-scoped way to list issue IDs: `listIssues(projectId)` doesn't check membership, and `searchIssues` matches title and description, not ID.
- SDK 2.0.0: wrapping a prompt arg with `completable(schema, cb)`, or passing `complete: { var: cb }` to a `ResourceTemplate`, makes `McpServer` call `registerCapabilities({ completions: {} })` and install the `completion/complete` handler. The handler sends the callback's array through `createCompletionResult`, which keeps the first 100 values and sets `total` and `hasMore`. Args that aren't completable return an empty result, not an error. That already satisfies the "free-text arguments" requirement.
- The docs problems are listed in proposal.md. The real Tasks wire shapes can be checked against the `TaskAugmentedRequestParamsSchema`, `CreateTaskResultSchema`, `ToolExecutionSchema`, and `ServerTasksCapabilitySchema` definitions in `@modelcontextprotocol/core`. The logging deprecation text (SEP-2577: "migrate to stderr logging (STDIO servers) or OpenTelemetry") and the `TRACEPARENT_META_KEY`/`TRACESTATE_META_KEY` (SEP-414) and `LOG_LEVEL_META_KEY` exports come from the same package.

## Goals / Non-Goals

**Goals:**
- Completion callbacks reuse the store's existing membership scoping, so authorization stays in one place (`Store`), not in each callback.
- Docs describe only APIs and IDs that exist in the installed SDK.

**Non-Goals:**
- Using `context.arguments` for dependent completion (for example, narrowing `issueId` by a chosen project). No current template has two variables.
- Completions for tool arguments. The protocol only defines completion for prompts and resource templates.
- Adding `list` callbacks to the resource templates, emitting OpenTelemetry spans, or declaring a custom `experimental`/`extensions` entry. The README explains these; the server doesn't implement them.
- Fixing the unrelated `@modelcontextprotocol/hono` row in MIGRATION's SDK table.

## Decisions

### 1. Authorize inside the store, not in the completion callbacks
Callbacks call store methods that already filter by `auth.userId`. Project completions use `store.listProjects()`. Issue completions use a new `store.listAccessibleIssueIds(prefix)`, which joins `issues` to `members` the same way `getIssue`/`searchIssues` do.
- *Alternative:* call `listIssues` per project inside the callback. That spreads the membership rule across callers, and it's the mistake the store comment about the non-member "not found" behaviour exists to prevent.
- *Teaching point:* a completion endpoint is a read endpoint. If it skipped the membership join, it would let anyone list issues they can't see. The README Completions section says so.

### 2. Prefix filtering: SQL for issues, in memory for projects
Issue IDs are matched in SQL (`LOWER(i.id) LIKE LOWER(?) || '%'`, with `%`/`_` escaped and `ESCAPE '\'`, ordered by ID). Project lists are already small and per-user, so they're filtered in memory with a case-insensitive `startsWith` on the name or ID.
- *Alternative:* one generic in-memory filter for both. That loads every issue in the user's projects on each keystroke; matching in SQL keeps the query proportional to the matches.

### 3. Let the SDK enforce the 100-value cap
Callbacks return every match; `createCompletionResult` truncates to 100 and fills `total` and `hasMore` correctly.
- *Alternative:* `LIMIT 101` in SQL. That's cheaper at scale, but then `total` is wrong. The demo data resets hourly and stays small, so correct metadata is worth more here. Revisit if the store ever holds real volumes.

### 4. Shared prefix helper
A small `matchesPrefix(candidate, typed)` helper (case-insensitive, empty matches all) lives next to the completion callbacks, so the board template, activity template, and prompt all match the same way.

### 5. Docs structure
- **README "MCP Features Demonstrated":** add a **Completions** subsection (what's completed, the membership rule, an example `completion/complete` exchange). Replace the Progress Notifications note with an accurate "What happened to Tasks" note. Add **Logging** and **Experimental & Extensions** subsections. Add a Completions column or notes to the Prompts and Resources tables.
- **README "Spec Version":** reword the Tasks bullet. Add bullets for logging deprecation and completions.
- **MIGRATION section 4:** rename it to "Tasks → progress notifications (and durable jobs)". Replace the "Before" snippet with the real wire exchange (task-augmented `tools/call` with `params.task.ttl` → `CreateTaskResult` → `tasks/get`/`tasks/result`, plus `notifications/tasks/status` and `execution.taskSupport`). Rewrite "Why" to cover the lifetime difference: progress dies with the request, a task handle didn't. Then point to the `start_x`/`get_x_status` tool pattern for work that has to survive a disconnect.
- **MIGRATION quick-reference:** fix the Tasks row, and expand the logging row to "stderr / OpenTelemetry (`traceparent` in `_meta`)".

## Risks / Trade-offs

- [The completion callbacks capture the store at server creation; a future refactor that shares one `McpServer` across requests would leak one user's suggestions to another] → A test asserts that a non-member gets empty results on the same isolate right after a member's request. The design note in `server.ts` stays: "callbacks rely on the per-request store".
- [`LIKE` on `LOWER(id)` can't use an index] → Acceptable at demo scale (Decision 3). The join on `members` still limits rows to the user's projects.
- [The README examples could drift from SDK output] → Write the examples' `completion/complete` request and response from what the new tests actually see.
- [SEP-2577 keeps `logging` in the spec for at least 12 months, so 2025-era clients may still call `logging/setLevel`] → The README says it's deprecated, not removed. The server doesn't register the handler.

## Migration Plan

This only adds things: new capability, new request handler, docs. Deploy through the usual `deploy:staging` then `deploy:production`. No schema or data migration. To roll back, redeploy the previous version.
