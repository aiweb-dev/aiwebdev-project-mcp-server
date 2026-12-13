# Proposal

## Why

Students using the server's prompts and resource templates have to type project and issue IDs (`proj-demo`, `demo-issue-3`) from memory, because the server offers no completions, even though completions are one of the few server capabilities still current in 2026-07-28. The docs also describe the 2025-11-25 Tasks feature with an API and extension ID that don't appear in the installed SDK, and they don't explain what replaced logging or how `experimental`/`extensions` work. The README's teaching narrative has to stay accurate, so both gaps need fixing.

## What Changes

- Add argument completions, so the server advertises the `completions` capability and answers `completion/complete` for:
  - the `sprint_summary` prompt's `project_name` argument,
  - `{projectId}` in `tracker://projects/{projectId}/board` and `tracker://projects/{projectId}/activity`,
  - `{issueId}` in `tracker://issues/{issueId}`.
- Make completions respect authorization. Suggestions come only from projects the signed-in user belongs to, and from issues in those projects. A non-member gets no suggestions for a project, so completions can't be used to list projects or issues they can't see.
- Correct the Tasks material in `README.md` and `MIGRATION.md` to describe the real 2025-11-25 wire vocabulary: task-augmented requests, `CreateTaskResult`, `tasks/get|result|list|cancel`, `notifications/tasks/status`, and `execution.taskSupport`. Drop the invented `server.createTask` API and `io.modelcontextprotocol/tasks` ID. State honestly that progress notifications only cover the in-request part of what Tasks did; work that has to survive a disconnect needs a durable job pattern.
- Add a README section on the deprecated `logging` capability (SEP-2577): why it went away in a stateless protocol, and what replaces it in this project (Workers observability and `wrangler tail`, stderr for stdio servers, OpenTelemetry with the `traceparent`/`tracestate` `_meta` keys).
- Add a README section on the `experimental` and `extensions` capability maps: what each is for and how negotiation works. This is explanation only; the server adds no custom extension.
- Update the README's "MCP Features Demonstrated" section and the MIGRATION quick-reference table to match.

## Capabilities

### New Capabilities
- `argument-completion`: Completion suggestions the server gives for prompt arguments and resource-template variables, including which values each one suggests and how a user's project membership limits them.

### Modified Capabilities
<!-- None. The docs changes don't alter spec-level behaviour, and completions reuse the existing membership rules without changing any mcp-authorization requirement. -->

## Impact

- **Code:** `src/prompts/index.ts` (wrap `project_name` with `completable`), `src/resources/projects.ts` and `src/resources/issues.ts` (add `complete` callbacks to the `ResourceTemplate`s), `src/store.ts` (a membership-scoped issue-ID lookup for completion).
- **Protocol surface:** `server/discover` now includes `capabilities.completions`, and `completion/complete` starts answering. No existing operation changes.
- **Tests:** new completion tests in `test/` covering a member, a viewer, and a non-member.
- **Docs:** `README.md` (Resources/Prompts tables, Progress Notifications note, new Completions, Logging, and Experimental & Extensions sections, Spec Version bullets) and `MIGRATION.md` (section 4 and the quick-reference table).
- **Dependencies:** none. `completable` and `ResourceTemplate` completion come with `@modelcontextprotocol/server@2.0.0`.
