# deployment-environments Specification

## Purpose

Defines the two environments the Issue Tracker MCP server runs in: development (local only) and production (hosted on Cloudflare, the only hosted environment). It also covers how they are kept isolated, and which test-only conveniences are allowed in each.

## Requirements

### Requirement: Two isolated environments
The system SHALL provide a development environment that runs only on a developer's machine, plus a production environment that runs on Cloudflare. Production SHALL have its own Worker, its own database and its own token-signing secret. Development SHALL use only locally simulated storage and never read or write production data.

#### Scenario: Local data is separate from production data
- **WHEN** a project is created through the local development server
- **THEN** that project does not exist in the production database

#### Scenario: A development token is rejected by production
- **WHEN** a client presents a token signed with the development secret to the production server
- **THEN** the production server responds with `401`

### Requirement: Environment identification
Each environment SHALL declare its name (`development` or `production`) to the running code, so environment-dependent behavior can be decided at runtime.

#### Scenario: Production reports its name
- **WHEN** the production Worker handles a request
- **THEN** the code sees the environment name `production`

#### Scenario: Local development reports its name
- **WHEN** a developer runs `pnpm dev` or the tests
- **THEN** the code sees the environment name `development`

### Requirement: The deployed configuration is production
The top level of `wrangler.jsonc` SHALL describe production, so that a plain deploy publishes production and nothing else. Development SHALL be selected only by local overrides (`pnpm dev` and the test configuration), which set the environment name and the local resource and authorization server URLs.

#### Scenario: Plain deploy publishes production
- **WHEN** a developer runs `pnpm deploy`
- **THEN** the Worker `issue-tracker-mcp-production` is deployed with the production database, KV namespace and `ENVIRONMENT` of `production`

#### Scenario: Forgetting the local overrides fails closed
- **WHEN** the Worker runs without the development overrides
- **THEN** `/auth/dev-token` responds `404`

### Requirement: Dev token endpoint is development-only
The test-fixture endpoint `POST /auth/dev-token` SHALL issue tokens only when the environment is `development`. In every other case, including a missing or unrecognised environment name, it SHALL respond `404`.

#### Scenario: Dev token issued locally
- **WHEN** a client posts `{"sub":"user-alice","scope":"admin"}` to `/auth/dev-token` in development
- **THEN** the response is `200` with an `access_token`

#### Scenario: Dev token endpoint hidden on production
- **WHEN** a client posts to `/auth/dev-token` on production
- **THEN** the response is `404`

#### Scenario: Unknown environment fails closed
- **WHEN** the environment name is missing or not one of the two known names
- **THEN** `/auth/dev-token` responds `404`

### Requirement: Requests to the configured hostname are served
Each environment SHALL serve requests whose Host matches the host of its configured resource URL, and SHALL refuse requests for any other Host with `403`. This keeps DNS-rebinding protection locally and makes hosted environments reachable.

#### Scenario: Hosted hostname is accepted
- **WHEN** a request reaches the production Worker with the production custom hostname
- **THEN** it is handled by the application rather than refused by Host validation

#### Scenario: Foreign hostname is refused
- **WHEN** a request arrives with a Host that does not match the configured resource URL
- **THEN** the response is `403`

### Requirement: Production is served on its custom hostname
Production SHALL be served only at `issue-tracker.course-projects.ai-web.dev`, over HTTPS. Its resource URL SHALL be its hostname followed by `/mcp`, and its authorization server URL SHALL be its hostname. The Worker SHALL NOT be reachable on a `workers.dev` hostname.

#### Scenario: Production advertises its custom hostname
- **WHEN** a client fetches `https://issue-tracker.course-projects.ai-web.dev/.well-known/oauth-protected-resource/mcp`
- **THEN** the response names `https://issue-tracker.course-projects.ai-web.dev/mcp` as the resource and `https://issue-tracker.course-projects.ai-web.dev` as the authorization server

#### Scenario: Unauthenticated MCP request is challenged on the custom hostname
- **WHEN** a client posts to `/mcp` on the custom hostname without a token
- **THEN** the response is `401` with a `WWW-Authenticate` header pointing at that hostname's protected resource metadata

#### Scenario: workers.dev hostname is not served
- **WHEN** a client requests `issue-tracker-mcp-production.enhancedigital.workers.dev`
- **THEN** the Worker does not handle the request

#### Scenario: Tokens from the old hostname are not accepted
- **WHEN** a client presents an access token issued before the move, for the old workers.dev resource URL
- **THEN** the server responds `401`, and the client must sign in again through the persona login
