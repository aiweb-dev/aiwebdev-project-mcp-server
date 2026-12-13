# Spec Delta

## Purpose

Lets a person filling in a prompt argument or a resource-template variable in an MCP client get suggestions from live tracker data, limited to the projects and issues they're allowed to see.

## ADDED Requirements

### Requirement: Completions capability is advertised
The server SHALL advertise the `completions` capability and SHALL answer `completion/complete` requests.

#### Scenario: Discovery lists completions
- **WHEN** a signed-in client calls `server/discover`
- **THEN** the result's `capabilities` includes `completions`

### Requirement: Project suggestions for project arguments
The server SHALL suggest projects for the `project_name` argument of the `sprint_summary` prompt (by project name) and for the `projectId` variable of the `tracker://projects/{projectId}/board` and `tracker://projects/{projectId}/activity` templates (by project ID).

#### Scenario: Project name suggested for sprint_summary
- **WHEN** Bob requests completion of `sprint_summary`'s `project_name` with the value `Demo`
- **THEN** the suggestions include `Demo: Course Issue Tracker`

#### Scenario: Project ID suggested for the board template
- **WHEN** Bob requests completion of `projectId` in `tracker://projects/{projectId}/board` with the value `proj-`
- **THEN** the suggestions include `proj-demo`

#### Scenario: Project ID suggested for the activity template
- **WHEN** Bob requests completion of `projectId` in `tracker://projects/{projectId}/activity` with an empty value
- **THEN** the suggestions include `proj-demo`

### Requirement: Issue suggestions for the issue template
The server SHALL suggest issue IDs for the `issueId` variable of the `tracker://issues/{issueId}` template.

#### Scenario: Issue ID suggested
- **WHEN** Bob requests completion of `issueId` with the value `demo-issue-`
- **THEN** the suggestions include `demo-issue-1` and every other demo issue ID

### Requirement: Suggestions match by prefix
A suggestion SHALL be returned only when it starts with the typed value, ignoring letter case. An empty value SHALL match every suggestion the user is allowed to see.

#### Scenario: Case is ignored
- **WHEN** Bob requests completion of `sprint_summary`'s `project_name` with the value `demo:`
- **THEN** the suggestions include `Demo: Course Issue Tracker`

#### Scenario: Non-matching prefix
- **WHEN** Bob requests completion of `issueId` with the value `zzz`
- **THEN** the suggestion list is empty

### Requirement: Suggestions respect project membership
Suggestions SHALL include only projects the signed-in user is a member of, and only issues in those projects. This SHALL hold for every role, so viewers get suggestions for projects they belong to. A non-member SHALL get the same empty result as for a value that matches nothing, so completions can't be used to discover projects or issues.

#### Scenario: Viewer gets suggestions
- **WHEN** Carol requests completion of `projectId` in `tracker://projects/{projectId}/board` with the value `proj-`
- **THEN** the suggestions include `proj-demo`

#### Scenario: Non-member gets no project suggestions
- **WHEN** a signed-in user who is not a member of the demo project requests completion of `projectId` in `tracker://projects/{projectId}/board` with the value `proj-demo`
- **THEN** the suggestion list is empty

#### Scenario: Non-member gets no issue suggestions
- **WHEN** a signed-in user who is not a member of the demo project requests completion of `issueId` with the value `demo-issue-`
- **THEN** the suggestion list is empty

#### Scenario: Non-member gets no project-name suggestions
- **WHEN** a signed-in user who is not a member of the demo project requests completion of `sprint_summary`'s `project_name` with the value `Demo`
- **THEN** the suggestion list is empty

### Requirement: Completions require sign-in
A `completion/complete` request without a valid token SHALL be challenged like any other MCP request.

#### Scenario: Unauthenticated completion request
- **WHEN** a client sends `completion/complete` to `POST /mcp` with no token
- **THEN** the response is `401` with a `WWW-Authenticate` header containing a `resource_metadata` URL

### Requirement: Suggestion list is bounded
A completion result SHALL contain at most 100 suggestions. When more suggestions match than are returned, the result SHALL say there are more.

#### Scenario: Result reports more matches
- **WHEN** a user belongs to projects with more than 100 issues whose IDs start with the typed value and requests completion of `issueId`
- **THEN** the result contains 100 suggestions and indicates that more are available

### Requirement: Free-text arguments get no suggestions
Prompt arguments that take free text (`triage_issue`'s `title` and `description`, `bug_report`'s `error_message`) SHALL return an empty suggestion list rather than an error.

#### Scenario: Completion on a free-text argument
- **WHEN** Bob requests completion of `triage_issue`'s `title` with the value `Bug`
- **THEN** the result is an empty suggestion list and not an error
