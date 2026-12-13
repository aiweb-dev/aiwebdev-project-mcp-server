# Tasks

## 1. Tool

- [x] 1.1 Add the `whoami` tool (no input; name from `findPersona(sub)`, falling back to the id, and role from the token scope) and register it in `src/server.ts`. Verify with tests for Bob, Carol and an Alice dev token per the spec scenarios, and that the result never contains the token.
- [x] 1.2 Add the README note on why clients ask the server who they are rather than decoding the access token. Verify the README's auth narrative still reads accurately end to end.

## 2. Release

- [x] 2.1 Deploy to staging, then production. Verify by calling `whoami` against each with a persona login token.
- [x] 2.2 Push the course tag the chatbot names in `connect-in-chat` task 7.6, for its `ISSUE_TRACKER_REF` (deferred until the chatbot rebuilds its lesson checkpoints). Verify the tag exists on the remote. Done 2026-12-13: `whoami` added at `lesson-13` and `lesson-16` (the chatbot keeps `ISSUE_TRACKER_REF` at `lesson-16`), both force-pushed.

## Workflow follow-up

- Archive alongside the chatbot's `connect-in-chat`.
