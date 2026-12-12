# Design

## Context

See proposal.md "Why". All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise.

- `board.mjs` sets a status with `gh project item-edit` and a GraphQL item ID. Its export `readItems` makes a GraphQL read. Only `board.test.mjs` imports `readItems`.
- `ui-sweep.mjs` `fileBug` adds its issue with `gh project item-add`. Its `io.gh(args)` takes no stdin.
- `rate-limit.mjs` reads `unknown owner type` as a refusal and `args[0] === 'project'` as a GraphQL call.
- `state.mjs` reads the full board with `gh project item-list` (`--limit 2000`). The resume hook of the state folder copies `state.mjs`, `state-dir.mjs`, and `resource-log.mjs` into `<state>/main/`. A new import in `state.mjs` is not in that folder.
- `board-sync.mjs` and `break-test-issue.mjs` read and write the board with REST. The field ID of `Status` is `451429469`. The option IDs are `Todo` `d9fe5c0f`, `In Progress` `f04b0216`, `Blocked` `6e1cb228`, `Done` `f27ade21`.
- Probes of 2026-12-12: `POST orgs/twin-digital/projectsV2/6/items` with `{type, owner, repo, number}` adds an issue and returns the item (`id` is a number). For an issue that is on the board, it gives HTTP 422 `Content already exists in this project`. `GET .../items` accepts `q` with the board filter syntax: `q=status:"In Progress",Blocked` gives only those items, and `q=<number>` finds the item of one issue. Each item has `content.number`, `content.title`, `content.repository_url`, `content.html_url`, and `fields[]` with `{id: 451429469, value: {id: <option id>, name: {raw}}}`.

## Goals / Non-Goals

**Goals:** the board calls of `board.mjs`, `ui-sweep.mjs`, and `state.mjs` are REST. The documents name `board.mjs`. A guard test keeps `gh project` out of the flow.

**Non-Goals:** `board-sync.mjs` and `break-test-issue.mjs` keep their own REST code (no move to `board-rest.mjs`). No change of the state-folder copies (`<state>/lead-card.md`, `<state>/lead-resume-full.md`). Part B (old copies of the scripts) is #2124.

## Decisions

### D1: One module for the REST board calls

`board-rest.mjs` holds the constants and three functions (see "Interfaces"). Each function takes `gh(args, input)`: `args` for `gh`, `input` the stdin text or undefined; it returns stdout. The default `gh` is `execGh` of `rate-limit.mjs` with `GH_ORG=twin-digital`, `encoding: 'utf8'`, and stdin `pipe` only when `input` is given.

- `findItem(number, gh)`: `gh api --paginate -X GET 'orgs/twin-digital/projectsV2/6/items?per_page=100&fields[]=451429469&q=<number>'` with a `--jq` that gives one JSON line per item. It keeps the item whose `content.number` is `number`, whose `content.repository_url` ends with `/repos/twin-digital/opus`, and whose `content.html_url` has `/issues/`. It returns `{ id: String(id), status }` (`status` is the key of `STATUS_OPTIONS` of the option ID, or undefined), or undefined.
- `addIssue(number, gh)`: `POST orgs/twin-digital/projectsV2/6/items --input -` with `{"type":"Issue","owner":"twin-digital","repo":"opus","number":<n>}`. On success it calls `setStatus(id, 'todo')` and returns `{ id, added: true }`. When the error text matches `/Content already exists/`, it calls `findItem` and returns `{ id, added: false }`. When `findItem` gives undefined after that, it throws `Error('the board has the issue, but no item was found')`. Each other error goes up.
- `setStatus(id, status, gh)`: `PATCH orgs/twin-digital/projectsV2/6/items/<id> --input -` with `{"fields":[{"id":451429469,"value":"<option id>"}]}`. An unknown status throws before the call.

The 422 answer is the idempotent path: the POST is safe to repeat, and an add never changes the status of an item that exists.

### D2: board.mjs takes issue numbers

`main(argv, gh = defaultGh, out = console.log, err = console.error)` returns the exit code (sync); the `isMain` block sets `process.exitCode` to it.

- `add <issue>...`: for each issue, `addIssue`. Lines: `#<n> added <id> todo` or `#<n> on the board <id>`.
- `<issue>=<status>...`: for each pair, `findItem`; when undefined, `addIssue`; then `setStatus`. Line: `#<n> <status>`.
- An issue is `<n>` or `#<n>`, with `n` a positive integer below 1000000. A status is `todo`, `progress`, `blocked`, or `done`. Each argument is checked before the first GitHub call. A bad argument, no argument, `add` with no issue, a bare issue with no `add` (`2110`), or a mix of the two forms (`add 1 2=done`) gives `usage: node board.mjs add <issue>... | node board.mjs <issue>=<todo|progress|blocked|done>...` on stderr and exit code 2.
- A fault for one issue gives `#<n> failed: <first line of error.stderr or error.message>`. The run goes on, and the exit code is 1.

`readItems` and its GraphQL query are removed. The header comment names the two forms.

### D3: ui-sweep.mjs uses addIssue

In `fileBug`, the step list keeps the `type=Bug` PATCH. The `gh project item-add` step becomes `addIssue(number, io.gh)` in its own `try`, with the line `UI-SWEEP: board add failed for #<n>: <first line>` on a fault. The issue number is still returned. `io.gh` takes `(args, input)`, and passes `input` to `execGh` (stdin `pipe` when given). The tests inject `io.gh` and see the calls.

### D4: rate-limit.mjs has no gh project branch

`REFUSED` loses `|unknown owner type` and its comment. `describeRefusal` drops `args[0] === 'project' ||`. A refused REST call of `projectsV2` names the REST (core) limit.

### D5: state.mjs with one inline REST read

No new import: the copy of the resume hook must run. The section uses `jsonList` with the path `orgs/twin-digital/projectsV2/6/items?per_page=100&fields[]=451429469&q=` plus `encodeURIComponent('status:"In Progress",Blocked')`, and the jq `.[] | {number: .content.number, title: .content.title, option: ([.fields[] | select(.id == 451429469) | .value.id] | first)} | @json`. It maps `f04b0216` to `In Progress` and `6e1cb228` to `Blocked`, prints the `In Progress` items and then the `Blocked` items, each in the order of the read, with the line `- <status>: #<number> <title>`. An item with another option is not printed. A failed read gives `unknown('REST read of the project board', error)`. The comment "The project board has no REST API" is removed.

### D6: The guard test

`no-gh-project.test.mjs` reads the files of the spec requirement "The flow uses no gh project" (recursive, no `node_modules`). It fails for each line that matches `/\bgh project\b/` in any of these files, or `/\[\s*['"]project['"]\s*,/` in a flow script. Its message lists `<path>:<line>`. A second test feeds a string with each form to the same match function and expects a hit (so the guard can fail).

### D7: The documents

- `autonomous-flow.md` line 66: add with `board.mjs add <issue>`, set a status with `board.mjs <issue>=<status>`. Line 191: GraphQL only for `gh pr ready` and the auto-merge call.
- `flow/scripts.md` "The commands for the project": the two `board.mjs` forms and the REST list command `gh api --paginate -X GET 'orgs/twin-digital/projectsV2/6/items?per_page=100&fields[]=451429469&q=status:Blocked'`; keep the option table. "A call that a rate limit refuses": remove the `unknown owner type` text. "The scripts": the `board.mjs` sentence with the new forms, and one sentence for `board-rest.mjs`.
- `flow/lead-card.md` "The board": add each new issue with `board.mjs add <issue>`.

## Interfaces

```js
// board-rest.mjs
export const ITEMS_PATH = 'orgs/twin-digital/projectsV2/6/items'
export const STATUS_FIELD = 451429469
export const STATUS_OPTIONS = { todo: 'd9fe5c0f', progress: 'f04b0216', blocked: '6e1cb228', done: 'f27ade21' }
export const defaultGh = (args, input) => string
export const findItem = (number, gh = defaultGh) => ({ id: string, status: string | undefined } | undefined)
export const addIssue = (number, gh = defaultGh) => ({ id: string, added: boolean })
export const setStatus = (id, status, gh = defaultGh) => void
// board.mjs
export const main = (argv, gh = defaultGh, out = console.log, err = console.error) => number // exit code
```

## Examples

```
$ node nodejs/wishem/docs/flow-scripts/board.mjs add 2110 2124
#2110 on the board 345678901
#2124 added 346000123 todo
$ node nodejs/wishem/docs/flow-scripts/board.mjs 2124=blocked
#2124 blocked
$ node nodejs/wishem/docs/flow-scripts/board.mjs PVTI_lADOBTuvM84=done
usage: node board.mjs add <issue>... | node board.mjs <issue>=<todo|progress|blocked|done>...
$ echo $?
2
```

## Failure Modes

| Failure                              | Behavior                                                      | Recovery                           |
| ------------------------------------ | ------------------------------------------------------------- | ---------------------------------- |
| POST for an issue on the board (422) | `findItem`, `added: false`, status kept                       | none needed                        |
| `findItem` finds no item after 422   | `#<n> failed: the board has the issue, but no item was found` | run again                          |
| REST rate limit                      | the error starts with the REST limit line (`rate-limit.mjs`)  | run after the reset                |
| PATCH fails after an add             | `#<n> failed: ...`; the item stays with `Todo`                | run `board.mjs <n>=<status>` again |
| `state.mjs` read fails               | `unknown: the REST read of the project board failed (...)`    | the next run                       |
| Two runs at the same time            | each POST is safe (422); the last PATCH wins                  | none                               |

## Risks / Trade-offs

- [The `q` filter is not in the REST documents] → the test guide runs it on the real board; `findItem` also filters on the number and the repository.
- [The lead uses item IDs from habit] → the usage line and exit code 2, before any write.
- [The copy `<state>/main/rate-limit.mjs` is old] → `state.mjs` uses only `execGh`, which the old copy has.

## Migration Plan

After the merge, the state-folder texts (`<state>/lead-card.md`, `<state>/lead-resume-full.md` line 250) still name item IDs. The lead agent copies the new text there. Rollback: revert the merge commit.

## Package Impact

No package changes. `nodejs/wishem/docs/` is in no package. The change has one empty changeset.

## Open Bug issues

No open `Bug` issue of `app:wishem` touches `board.mjs`, `state.mjs`, or `rate-limit.mjs`.

Open Bug #2117 touches `ui-sweep.mjs` (the parse of the failing spec names), not `fileBug`. This change does not fix it and does not touch that code.

## The test guide

Results are the results after the change. Run from the root of the worktree with `GH_ORG=twin-digital`.

1. Run `node nodejs/wishem/docs/flow-scripts/state.mjs` (with `WISHEM_STATE_DIR` of the lead). Result: the section "Project items that are not Todo and not Done" has the same lines as `gh api --paginate -X GET 'orgs/twin-digital/projectsV2/6/items?per_page=100&fields[]=451429469' --jq '.[] | select(([.fields[] | select(.id == 451429469) | .value.name.raw] | first) as $s | $s == "In Progress" or $s == "Blocked") | .content.number'` (the same numbers; `In Progress` first).
2. Read the status of #2110 with `gh api 'orgs/twin-digital/projectsV2/6/items?per_page=100&fields[]=451429469&q=2110' --jq '.[] | select(.content.number == 2110) | ([.fields[] | select(.id == 451429469) | .value.name.raw] | first)'`. Then run `node nodejs/wishem/docs/flow-scripts/board.mjs add 2110` and read the status again. Result: `#2110 on the board <id>`, exit code 0, and the two status values are the same.
3. Run `node nodejs/wishem/docs/flow-scripts/board.mjs 2110=progress`. Then read the status of #2110 with the command of step 2. Result: `#2110 progress`, exit code 0, and the status read is `In Progress`.
4. Run `node nodejs/wishem/docs/flow-scripts/board.mjs PVTI_x=done`. Result: the usage line, exit code 2.

## Tests and fixtures

All tests use `node --test` and a fake `gh`. No test calls GitHub.

- `board-rest.test.mjs`: `findItem` keeps only the item of the number and of `twin-digital/opus` (fixture with a pull request item, an item of another repository, and two pages); undefined for no match. `addIssue`: POST body, then the `Todo` PATCH; 422 gives `findItem` and no PATCH; 422 with no item throws; another error goes up. `setStatus`: PATCH body; an unknown status throws with no call.
- `board.test.mjs`: the forms of D2 and their lines; an issue with no item is added and then set; each bad argument gives exit 2 and no call (including `2110` and `add 1 2=done`); one fault of two issues gives exit 1; no call has `graphql` or `project`.
- `ui-sweep.test.mjs`: the board add is a POST to `ITEMS_PATH`; a failed add gives the `UI-SWEEP: board add failed` line, and the issue number is kept.
- `rate-limit.test.mjs`: `unknown owner type` is not a refusal; a refused `projectsV2` REST call names the REST limit.
- `state.test.mjs`: the fake `gh` answers the `orgs/.../projectsV2/6/items` path; the lines of the spec scenario "Two statuses"; a refused read; no call has `project` or `graphql` as its first argument.
- `no-gh-project.test.mjs`: D6.

**Margins and repeat runs.** Each test runs in less than 2 s. No test starts a process that stays, has a timer, or reads the real state folder. `state.test.mjs` starts `state.mjs` and the fake `gh` as child processes. Each `spawnSync` of the helper `state()` has `timeout: 30_000` (expected under 2 s), and the test asserts that `result.error` is undefined. Each test of `state.test.mjs` has `{ timeout: 60_000 }`. The same rule holds for each child process of `board.test.mjs` (the exit-2 cases, the exit-1 case, and each run with the fake `gh`) and for each process that a new test of `ui-sweep.test.mjs`, `rate-limit.test.mjs`, or `no-gh-project.test.mjs` starts: `timeout: 30_000` on the `spawnSync` call, an assert that `result.error` is undefined, and `{ timeout: 60_000 }` on each test. A test that starts no process needs no limit. Run each new or changed test file 5 times in one `heavy.mjs` call, and the 5 runs pass.
