# Design

## Context

- `check-change.mjs run --ui` adds the full `test:ui` of each changed package and of each dependent that has the script (`planParts`). `UI_SPLITS` splits `workbench-app` into 4 style guide shards and 8 shards of the other spec files. `verify --need ui` needs each part of that full set (`checkKind`).
- `review-gate.mjs` calls `verify <receipt> --need build,typecheck,lint,test,ui` and fails on a `NARROWED` line of `--packages` or `--base`.
- `heavy.mjs` refuses a full UI run (no spec file, no `--grep`, no `--project`) unless `WISHEM_UI_GATE=1`. `check-change.mjs` sets that variable for each part. A command with spec files after `--` is a narrow run.
- Seven packages have `test:ui`. `workbench-app` (58 spec files, one Playwright project for each group of specs) and `pixi-page` (3 spec files) run only Playwright. `bench`, `three-renderers`, `workbench-archive`, `renderer-godot`, and `product-build` run `node --test` files (and `product-build` also Playwright) from one script with no narrow form.
- Due items are files in `<state>/control/due/`. The owner and the concierge write them. The lead agent sees a `DUE` line through the hook and at the hourly heartbeat, does the item, and runs `due.mjs done <id>`.
- `main-health.mjs` exports `failedTests(log)`, which reads the failed tests of a Playwright list reporter log and of a vitest log.
- `mail-lib.mjs` has the senders `lead`, `concierge`, and `owner`. A mail is an event of the lead agent.
- CI (`ci.yaml`) runs `turbo run test:ui --affected` on each pull request. This change does not change CI.

## Goals / Non-Goals

**Goals:**

- The gate of a change with no UI code runs no UI part. The gate of a change with UI code runs the specs of that code.
- The receipt check and the gate agree on the selection.
- The full UI suite runs on `origin/main` every 2 hours, through `heavy.mjs`, with no wait of the lead agent.
- A failed periodic run gives a bug, a mail, and a fixer at once. Each run is a log row.

**Non-Goals:**

- The graphs of the Metrics tab (#2068) and #2069.
- A lock for UI runs in `heavy.mjs` (#1756).
- A change to CI or to the screenshot rule (only CI compares screenshots).
- A narrow run for the `node --test` UI packages.

## Decisions

### D1: The UI map lives in the flow scripts

`ui-select.mjs` holds the constant `UI_MAP`: a list of entries `{ package, name, sources, specs }`. `sources` are path prefixes from the repository root (a prefix that ends with `/` is a folder). `specs` are paths relative to the package. A source can be in a different package (for example a file of `hub` that a spec of `workbench-app` exercises). One entry for each Playwright project of `workbench-app` (the `name` is the project name) and one for `pixi-page`. The implementer reads each spec to find the source files that it exercises. A source that no entry names selects `all` (the spec requirement "Each other file of a UI package selects all its specs"), so a coarse map is safe: it only runs more specs.

Alternative: a map file in each package. Rejected: it changes package files, needs package changesets, and splits one rule into many files.

### D2: The selection rules

`selectUi(packages, files, root)` applies the rules of the spec `wishem/flow/ui-gate`. The import scan of the requirement "A spec and its support files select the specs that they hold" reads each file of `tests/` of the package with one regular expression for `import ... from '<relative path>'` and `import('<relative path>')`, and follows the relative paths. A spec-level package is a package in `SPEC_LEVEL` (`@thrashplay/wishem-workbench-app`, `@thrashplay/wishem-pixi-page`). Each other package with `test:ui` is package-level: it gets `none` or `all`.

A change in a package with no `test:ui` selects UI specs only through the UI map. A dependent with `test:ui` of a changed package gets no automatic run (for example `three-renderers` and `@thrashplay/wishem` for a change of `workbench-app`). The required CI check `ui-tests` runs `turbo run test:ui --affected` on each pull request, so a fault that the map misses fails the pull request before the merge. The sweep (D5) finds a fault on `main` that CI does not find.

A spec file that the change deletes (a rename is a delete and an add) selects nothing, and a list holds only spec files that exist at the commit.

### D3: The parts of a selection

`uiParts(name, selection)` in `check-change.mjs` gives the parts:

- `all`: the parts of the full `test:ui` (the shards of `UI_SPLITS`, or one `ui` part), as now.
- A list: the list without `tests/style-guide.spec.ts`, in sorted order, in parts of at most `UI_SPECS_PER_PART` (7) files. The command is `commandFor('ui', name)` with `--` and the files. The part has `specs` (the files) and the id `ui-specs:g<i>of<n>`. When the list holds `tests/style-guide.spec.ts`, the 4 style guide shards of `UI_SPLITS` are also parts.

`run --ui` prints `CHECK ui: <package> none`, `... all`, or `... <n> specs` for each package with `test:ui` in the scope. `--ui-all` sets `all` for each such package. `--ui-only` plans the build group and the UI parts only. `FORMAT` goes to 3, so an old receipt is not resumed.

### D4: The receipt check uses the same selection

The receipt gets `ui`: an object of package name to `'all'` or a list of spec files. `verify` calls `selectUi` on the diff between the merge base and the commit of the receipt (or uses `all` for each package when `--packages` is given). For the need `ui` of a package:

- `none`: no part is needed.
- `all`: the full parts, as now.
- A list: either the full parts, or passed list parts whose `specs` together equal the list (without the style guide spec) with the expected commands, plus the style guide shards when the list holds that spec.

`review-gate.mjs` does not change its code. A new test of `review-gate.test.mjs` runs the real `verify` on a receipt fixture of each case.

### D5: The sweep is a detached run of check-change on its own worktree

`ui-sweep.mjs` has four commands:

- `start`: checks the lock `<state>/ui-sweep/run.lock`, removes the lock of a process that ended, spawns `ui-sweep.mjs run` as a detached process with its output in `<state>/ui-sweep/<time>.log`, and returns.
- `run`: takes the lock (`wx`), fetches `origin/main`, sets the worktree `<repo>/.claude/worktrees/ui-sweep` to it (`worktree add --detach` once, then `checkout --detach --force`, `reset --hard`, `clean -fd`), runs `pnpm install --frozen-lockfile`, and runs `check-change.mjs run --ui-only --ui-all --packages <names>` of that worktree until the exit code is not 3, at most 3 hours. It reads the receipt that the last output line names, writes the row, files the bug, sends the mail, and removes the lock.
- `bug`: files the bug of the newest `not-filed` row, and writes its number in the row.
- `status`: prints the active run and the last 5 rows.

`<repo>` is `WISHEM_REPO`, default `/workspace/opus`. The worktree is `WISHEM_SWEEP_WORKTREE`, default `<repo>/.claude/worktrees/ui-sweep`. The names are each workspace package with `test:ui`; `start` and `run` take `--packages a,b` to give fewer. The run sets `GH_ORG=twin-digital` for each `gh` call. With `WISHEM_SWEEP_NO_GITHUB=1`, the run makes no `gh` call, and the `bug` cell of a `fail` row is `not-filed`.

### D6: The result of a run

- `pass`: `check-change.mjs` ends with exit code 0.
- `fail`: at least one part has the result `failed`. The failing spec files come from `failedTests` of `main-health.mjs` on the part logs (for `node --test` parts, the `not ok` lines of the test files). A failed part with no test name gives its part id in place of a spec file.
- `error`: each other end (a failed fetch or install, exit code 2, a part that is cut, has no slot, or runs on the wrong Node.js, and the end of the 3 hours).

### D7: The bug and the mail

The bug body has the sections "Failing specs", "Commit range", and "Pull requests in the range". The range is `<last_green>..<sha>` with the link `https://github.com/twin-digital/opus/compare/<last_green>...<sha>`. The pull requests come from `git log --first-parent --format=%s <last_green>..<sha>` (the `(#<n>)` at the end of each subject). The run sets the type `Bug` with `PATCH`, and adds the issue to the project 6. The bug gets no milestone: a `Bug` issue runs in each state of a milestone ("What runs in a held milestone").

`mail-lib.mjs` gets the sender `sweep`. The mail of a `fail` run is `request`, `now`: `UI sweep fail at <short sha>: bug #<n>, <k> specs (<first spec>). Put the bug first and start a fixer now.`

### D8: The lead agent puts the bug first

The lead card and `autonomous-flow.md` get the rule: a sweep bug is first in the order of work. The next dispatch is a fixer of the bug in a new worktree off `origin/main`, with one UI run in its brief, before each other dispatch. The sweep counts as one UI run for `caps.uiRuns` while it is active (`ui-sweep.mjs status`).

## Interfaces

```js
// ui-select.mjs
export const SPEC_LEVEL = ['@thrashplay/wishem-workbench-app', '@thrashplay/wishem-pixi-page']
/** @typedef {{ package: string, name: string, sources: string[], specs: string[] }} UiMapEntry */
export const UI_MAP /* : UiMapEntry[] */
/** @typedef {'none' | 'all' | string[]} UiSelection */
export const selectUi = (packages, files, root) /* : Map<string, UiSelection> */
export const specFiles = (root, dir) /* : string[] (sorted, relative to the package) */

// check-change.mjs
export const UI_SPECS_PER_PART = 7
export const uiParts = (name, selection) /* : { id, kind: 'ui', command, specs?, group? }[] */

// ui-sweep.mjs
export const sweepRow = row /* : string (one CSV line) */
export const lastGreen = rows /* : string | undefined */
export const bugBody = { sha, lastGreen, failing, prs } /* : string */
export const prsInRange = subjects /* : number[] */
export const main = (argv, io) /* : Promise<number> */
```

## Examples

```
$ node nodejs/wishem/docs/flow-scripts/check-change.mjs run --ui
CHECK scope: nodejs/wishem/pixi-page/tests/reconnect.spec.ts
CHECK ui: @thrashplay/wishem-pixi-page 1 specs
CHECK passed: 5 parts
RECEIPT /workspace/.agent/wishem/receipts/1a2b3c4d-9f8e7d6c5b4a.json

$ node "$(readlink -f /workspace/.agent/wishem/flow-main)/nodejs/wishem/docs/flow-scripts/ui-sweep.mjs" start
UI-SWEEP started 7cabdaff log /workspace/.agent/wishem/ui-sweep/2026-12-11T20-00-03Z.log

$ node .../ui-sweep.mjs start
UI-SWEEP running since 2026-12-11T20:00:03Z (7cabdaff)

$ node .../ui-sweep.mjs status
UI-SWEEP idle
2026-12-11T20:00:03Z 7cabdaff fail bug #2101 tests/run.guide.spec.ts 41.2 min
2026-12-11T18:00:01Z 2ae10b39 pass 38.0 min
```

## Failure Modes

| Failure                                     | Behavior                                                                  | Recovery                                                |
| ------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------- |
| Fetch or `pnpm install` fails               | `error` row, `notice` mail                                                | The next due run tries again.                           |
| No slot after 40 tries, or a cut part       | `error` row with the reason                                               | The next due run. A cut part: increase its shard count. |
| A run passes 3 hours                        | The run stops after its current command, `error` row                      | The next due run.                                       |
| Two `start` calls at one time               | The second `run` cannot take the lock and ends with one log line          | None needed.                                            |
| The host stops during a run                 | The lock holds a dead process ID                                          | The next `start` removes it.                            |
| The issue creation fails (credential stall) | `not-filed` in the row; the mail says to run `ui-sweep.mjs bug`           | `bug` after the credentials work.                       |
| A second run of the same SHA fails          | It finds the open issue of the same title                                 | No duplicate bug. `bug` is idempotent in the same way.  |
| The mail write fails                        | One line in the run log                                                   | The row and the bug exist; `status` shows them.         |
| The map misses a source                     | The gate runs fewer specs; the CI check `ui-tests` fails the pull request | The fixer adds the entry.                               |

```mermaid
sequenceDiagram
  participant L as Lead agent
  participant S as ui-sweep.mjs
  participant C as check-change.mjs
  participant H as heavy.mjs
  participant G as GitHub
  L->>S: start (due item ui-sweep)
  S-->>L: UI-SWEEP started
  S->>S: fetch, worktree, install
  S->>C: run --ui-only --ui-all --packages ...
  C->>H: each part
  C-->>S: receipt
  alt fail
    S->>G: find or create the Bug issue
    S->>L: mail request now
    L->>L: bug first, dispatch a fixer
  else error
    S->>L: mail notice next
  end
  S->>S: log row, remove the lock
```

## Risks / Trade-offs

- A fault that the UI map misses passes the gate and fails the CI check `ui-tests` of the pull request. The fixer then adds the map entry.
- The sweep takes heavy slots for about 40 minutes every 2 hours. The gates take fewer slots.
- The detached process outlives the turn of the lead agent. A process of a session that ended keeps its lock until it ends.

## Migration Plan

After the merge and the refresh of `flow-main`, the lead agent sends a `request` mail to the concierge: write `control/due/ui-sweep.md` with the text of `flow/concierge.md` "The due item ui-sweep". Until then, no sweep runs. Rollback: the concierge sets `on: false` in the due file; the gate runner gives `--ui-all`.

## Package Impact

No package changes. `nodejs/wishem/docs/` is in no package. The change has one empty changeset.

## Open Bug issues

No open Bug issue touches the files of this change. #1756 (a lock for UI runs in `heavy.mjs`) and #2076 (`finish-change.mjs` waits for a heavy slot) are Task issues. #1756 touches `heavy.mjs`, and this change does not add the lock. #2069 (Task) touches `mail-lib.mjs`.

## The test guide

Each result is the result after the change. Run the steps in one shell. `W` is the worktree of the change. `G` is a scratch worktree off `origin/main` with its own install (`git -C $W worktree add ../2067-guide -b <scratch> origin/main`, then `pnpm install --offline --frozen-lockfile` in it). `S` is a fresh state folder: `S=$G/$(mktemp -d .superpowers/tg-XXXX)`. Run each `check-change.mjs` command from `$G` with the script of `$W` (`node $W/nodejs/wishem/docs/flow-scripts/check-change.mjs ...`), because `origin/main` has no UI selection before the merge. Add `--test-groups 4` when a `test` part prints `CUT`, and remove the `.e2e-*` folders of `workbench-app` in `$G` after a cut run.

1. On a scratch branch, add one comment line to a unit test file of `workbench-app` (for example `nodejs/wishem/workbench-app/src/<a file>.test.ts`), commit, and run `WISHEM_STATE_DIR=$S node nodejs/wishem/docs/flow-scripts/check-change.mjs run --ui` (again after exit code 3). Result: the line `CHECK ui: @thrashplay/wishem-workbench-app none`, a `CHECK ui: ... none` line for each dependent with `test:ui`, no part of the kind `ui`, and `CHECK passed`.
2. On a scratch branch, change one test title of `nodejs/wishem/pixi-page/tests/reconnect.spec.ts`, commit, and run the same command (again after exit code 3). Result: `CHECK ui: @thrashplay/wishem-pixi-page 1 specs`, one UI part whose command ends with `-- tests/reconnect.spec.ts`, and `CHECK passed`.
3. Run `check-change.mjs verify <receipt> --need build,typecheck,lint,test,ui` with the receipt of step 2. Result: `RECEIPT valid` and the one line `NARROWED by --need build,typecheck,lint,test,ui`.
4. Run `cd $W` first: before the merge, `$G` has no `ui-sweep.mjs`. The sweep runs the `check-change.mjs` of `origin/main`, so before the merge use a stand-in main: `T=$W/.superpowers/tg-repo`, `git init --bare $T/origin.git`, `git -C $W push $T/origin.git HEAD:refs/heads/main`, `git clone $T/origin.git $T/repo`. Set `export WISHEM_STATE_DIR=$S WISHEM_SWEEP_NO_GITHUB=1 WISHEM_REPO=$T/repo WISHEM_SWEEP_WORKTREE=$T/repo/.claude/worktrees/ui-sweep-guide`. After the merge, set only the first two variables and the worktree `/workspace/opus/.claude/worktrees/ui-sweep-guide`. Run `node nodejs/wishem/docs/flow-scripts/ui-sweep.mjs start --packages @thrashplay/wishem-pixi-page`, then the same command again at once. Result: `UI-SWEEP started <sha> log <path>` in less than 10 seconds, then `UI-SWEEP running since`.
5. Wait for the run of step 4 to end (`ui-sweep.mjs status` shows `idle`, at most 30 minutes). Result: one row in `$S/ui-sweep.csv` with the SHA of the main (the stand-in or `origin/main`) and `pass`, `fail`, or `error`. A `fail` row has `not-filed` (no GitHub in this run) and `$S/mail` holds one `request` from `sweep`.
6. Run `git -C <WISHEM_REPO> worktree remove --force .claude/worktrees/ui-sweep-guide` (`<WISHEM_REPO>` is `$T/repo` or `/workspace/opus`). Result: no output, and `git -C <WISHEM_REPO> worktree list` does not show `ui-sweep-guide`. Then run `git -C $W worktree remove --force $G`, delete its scratch branch, and remove `$T`.

## Tests and fixtures

All tests use `node --test` and folders in `.superpowers/`. No test reads the real state folder or calls GitHub. `ui-sweep.mjs` takes an `io` object for git, `pnpm`, `check-change.mjs`, `gh`, the mail, the clock, and spawn.

- `ui-select.test.mjs`: each rule of the spec with a fixture repository (two spec-level packages, one package-level package, one package with no `test:ui`, a support file imported through a second support file, a support file that no spec imports); the join (`all` over a list); the real map: each spec of `workbench-app` and `pixi-page` is in an entry, and each source and spec exists.
- `check-change.test.mjs`: `uiParts` for `all`, a list of 9 specs, and a list with the style guide spec; `run --ui` with `none` (no UI part, the `CHECK ui` lines); `--ui-all`; `--ui-only`; `verify --need ui` for each case of D4, a missing spec, an extra spec, and a receipt of format 2.
- `review-gate.test.mjs`: the gate with the real `verify` on a receipt fixture with list parts (pass) and with a missing part (fail).
- `ui-sweep.test.mjs`: `sweepRow` (quotes, empty cells, the header in a new file); `lastGreen`; `prsInRange`; `bugBody` with and without a last green run and with 40 failing tests (30 shown); `start` with no lock, with a live lock, and with a dead lock; `run` for `pass`, `fail` (bug, row, mail), `fail` with an open issue of the same title, `fail` with a failed creation (`not-filed`), `error` from exit code 2 and from a `noslot` part, and exit code 3 two times then 0; `bug` on a `not-filed` row.
- `mail.test.mjs`: the sender `sweep`.

**Margins.** The `start` test injects spawn, so no process starts. No test has a real wait. Run each new or changed test file 5 times in one `heavy.mjs` call; the 5 runs pass.
