# Spec Delta

## ADDED Requirements

### Requirement: Caller identity tool
The server SHALL offer a `whoami` tool, callable by every role, that returns the authenticated caller's persona id, display name and role as determined from the verified token. It MUST NOT return the token or any other user's data.

#### Scenario: Member asks who they are
- **WHEN** Bob calls `whoami`
- **THEN** the result is id `user-bob`, name "Bob", role `member`

#### Scenario: Viewer can call it
- **WHEN** Carol calls `whoami`
- **THEN** the result is id `user-carol`, name "Carol", role `viewer`, not `Forbidden`

#### Scenario: Dev token caller
- **WHEN** a development client calls `whoami` with a dev token minted for `user-alice`
- **THEN** the result is id `user-alice`, name "Alice", role `admin`
