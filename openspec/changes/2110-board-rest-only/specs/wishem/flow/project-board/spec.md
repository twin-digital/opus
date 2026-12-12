# Spec Delta

## Purpose

Defines how the flow scripts read and write the project board (project 6 of `twin-digital`), so that no board call uses the GraphQL limit.

## ADDED Requirements

### Requirement: The flow uses no gh project

No flow script and no flow document SHALL use `gh project`. A flow script is each `.mjs` file in `nodejs/wishem/docs/flow-scripts/` that is not a test. A flow document is `nodejs/wishem/docs/autonomous-flow.md`, each `.md` file in `nodejs/wishem/docs/flow/`, and each `.md` file in `nodejs/wishem/docs/flow-scripts/`. A test SHALL fail when one of these files uses it.

#### Scenario: The guard test passes on the flow

- **WHEN** the guard test runs on the files of the flow after the change
- **THEN** it passes

#### Scenario: The guard test finds a use

- **WHEN** a flow document has the text `gh project item-add`, or a flow script calls `gh` with `project` as the first argument
- **THEN** the guard test fails and names the file and the line

### Requirement: Each board call of the flow is REST

Each read and each write of the project board by `board.mjs`, `ui-sweep.mjs`, and `state.mjs` SHALL be a REST call to `orgs/twin-digital/projectsV2/6/items`. None of them SHALL call `gh api graphql` for the board.

#### Scenario: A status write makes no GraphQL call

- **WHEN** `board.mjs 2110=blocked` runs with a fake `gh`
- **THEN** each call of the fake `gh` is `gh api` with a path that starts with `orgs/twin-digital/projectsV2/6/items`, and no call has `graphql` or `project` as its first or second argument

### Requirement: board.mjs adds an issue to the board

`board.mjs add <issue>...` SHALL add each issue of `twin-digital/opus` to the board and set its status to `Todo`. An issue that is already on the board SHALL keep its status, and the run SHALL not fail for it. The script SHALL print one line for each issue.

#### Scenario: A new issue

- **WHEN** `board.mjs add 2110` runs and #2110 has no item
- **THEN** the board has an item for #2110 with the status `Todo`, and the line is `#2110 added <item id> todo`

#### Scenario: An issue that is already on the board

- **WHEN** `board.mjs add 2110` runs and #2110 has an item with the status `In Progress`
- **THEN** the status stays `In Progress`, the line is `#2110 on the board <item id>`, and the exit code is 0

### Requirement: board.mjs sets the status of an issue

`board.mjs <issue>=<todo|progress|blocked|done>...` SHALL set the status of the item of each issue. An issue with no item SHALL be added first. The script SHALL print `#<issue> <status>` for each issue.

#### Scenario: Set Blocked

- **WHEN** `board.mjs 2110=blocked` runs and #2110 has an item
- **THEN** the status of the item is `Blocked`, and the line is `#2110 blocked`

#### Scenario: An issue with no item

- **WHEN** `board.mjs 2110=progress` runs and #2110 has no item
- **THEN** the board has an item for #2110 with the status `In Progress`

### Requirement: board.mjs refuses a bad argument

`board.mjs` SHALL refuse an argument list that is not `add <issue>...` or `<issue>=<status>...` with a known status (a bare issue with no `add`, a mix of the two forms, and each other argument are refused), with the usage line on stderr and exit code 2, before any GitHub call. An item ID (for example `PVTI_x=done` or `320528783=done`) is not an issue number when it is not a positive integer below 1000000.

#### Scenario: An item ID

- **WHEN** `board.mjs PVTI_lADOBTuvM84Bte_UzgTpZ3w=done` runs
- **THEN** stderr has the usage line, the exit code is 2, and no `gh` call is made

### Requirement: A board fault of board.mjs names the issue

When a GitHub call for one issue fails, `board.mjs` SHALL print `#<issue> failed: <first line of the error>`, go on with the next issue, and exit with code 1 at the end.

#### Scenario: One failed issue of two

- **WHEN** `board.mjs 11=done 12=done` runs and the call for #11 fails with `HTTP 502`
- **THEN** the output has `#11 failed: ` with the error line, then `#12 done`, and the exit code is 1

### Requirement: The board section of state.mjs is a REST read

The section "Project items that are not Todo and not Done" of `state.mjs` SHALL come from one paginated REST read of the items with the status `In Progress` or `Blocked`. It SHALL print `- In Progress: #<number> <title>` for each `In Progress` item, then `- Blocked: #<number> <title>` for each `Blocked` item, in the order of the read. When the read fails, the section SHALL print `unknown: the REST read of the project board failed (<error>)`.

#### Scenario: Two statuses

- **WHEN** the read gives #521 `In Progress`, #900 `Blocked`, and #713 `In Progress`
- **THEN** the lines are `- In Progress: #521 <title>`, `- In Progress: #713 <title>`, `- Blocked: #900 <title>`

#### Scenario: A refused read

- **WHEN** the REST rate limit refuses the read
- **THEN** the line starts with `unknown: the REST read of the project board failed (error: GitHub REST rate limit: 0 of 5000 left, reset at`
