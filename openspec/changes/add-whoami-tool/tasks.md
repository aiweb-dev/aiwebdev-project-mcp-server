# Tasks

## 1. Tool

- [x] 1.1 Add the `whoami` tool (no input; name from `findPersona(sub)`, falling back to the id, and role from the token scope) and register it in `src/server.ts`. Verify with tests for Bob, Carol and an Alice dev token per the spec scenarios, and that the result never contains the token.
- [x] 1.2 Add the README note on why clients ask the server who they are rather than decoding the access token. Verify the README's auth narrative still reads accurately end to end.

## 2. Release

- [ ] 2.1 Deploy to staging, then production. Verify by calling `whoami` against each with a persona login token.
- [ ] 2.2 Push the next course tag after `lesson-16` for the chatbot's `ISSUE_TRACKER_REF`. Verify the tag exists on the remote.

## Workflow follow-up

- Archive alongside the chatbot's `connect-in-chat`.
