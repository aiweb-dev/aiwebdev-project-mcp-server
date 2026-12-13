# Proposal

## Why

The course chatbot wants to show which persona it is acting as and that persona's role ("Connected as Bob, member"). An OAuth client must treat access tokens as opaque, and this server's production tokens are opaque (only dev tokens are JWTs), so the client has no correct way to learn who it is. The resource server is the right place to answer.

## What Changes

- New MCP tool `whoami`, no input. It returns the caller's persona id, display name and role, taken from the verified token (`sub` and scope).
- Every role may call it. It changes nothing and reads only the caller's own identity.
- README gains a short note on why a client asks the server instead of reading the token.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-authorization`: adds the caller identity requirement.

## Impact

- `src/tools/` (a new tool registered in `src/server.ts`) and its tests.
- README teaching narrative.
- A new course tag. The chatbot's change `connect-in-chat` pins its CI to that tag.
- No bindings, vars or migrations.
