# Design

## Context

See proposal.md "Why". The current state on `main` (c1251b798):

- `ui-sweep.mjs` (#2067) appends one row for each periodic run to `<state>/ui-sweep.csv`: `time,sha,result,bug,failing_specs,last_green,run_min,reason`. It exports `HEADER`, `parseRows(text)`, and `lastGreen(rows)`. Its function `testsOfPart(part)` reads a part log with `failedTests` of `main-health.mjs` and gives a list of `{ file, title }`. The `failing_specs` cell holds the distinct `file` values of that list, joined with `;`. A part log of `check-change.mjs` is turbo output: each line has the prefix `<package>:test:ui: ` (for example `@thrashplay/wishem-workbench-app:test:ui:   1) [tasks] › tests/tasks.motion.guide.spec.ts:83:1 › ...`). The pattern `PLAYWRIGHT_FAIL` of `main-health.mjs` is anchored on the line start, so `testsOfPart` finds no spec file in a real part log today and gives the part id (Bug #2117). Task 3 fixes it.
- Each receipt of `check-change.mjs` is `<state>/receipts/<id>.json`. Each part has `kind`, `result` (`passed`, `failed`, `cut`, `dirty`), `worktree` (for example `/workspace/opus/.claude/worktrees/1556-draw-between-ticks`), `start` (ISO time), `durationMs`, and `log` (the path of the part log).
- `token-log.mjs --json --since <t> --by change` gives `rows` with `key` (the change number, or `other`) and `weighted`. `--by agent` gives `rows` with `key` `"<session 8> <agent id> <description>"`, `weighted`, `first`, and `last`. The description of a subagent names its change as `#<n>` (for example `#1660 gate restart`).
- `metrics-lib.mjs` in `<state>/tools/` imports modules from `flow-main` (`week.mjs`, `TOKEN_LOG`). The page wiring of #2114 imports `collect()` in the same way.
- `<state>/ui-sweep.csv` does not exist yet. The first sweep started on 2026-12-12 at 03:26Z.

## Goals / Non-Goals

**Goals:**

- One module that gives all data of the four graphs and the tile, with no change to the page.
- Every computation is a pure function of plain inputs, so the fixture tests need no state folder, no GitHub, and no transcripts.

**Non-Goals:**

- The page, the charts, and `/api/metrics` (#2114).
- A change of the sweep log or of `token-log.mjs`.
- A file cache. The cache of GitHub reads lives in the memory of the process.

## Decisions

### D1: One module with pure series functions and one collector

`ui-run-metrics.mjs` exports one pure function for each series (`runSeries`, `dailyRates`, `fixCosts`, `redWindows`, `reworkOf`, `reworkDaily`, `mainTile`) and one factory `createCollector(io)`. The collector reads the sources, calls the pure functions, and returns the output object ("Interfaces"). The pure functions take a `now` argument and never read the clock. Alternative: put the computations in `metrics-lib.mjs`. Rejected: that file is outside the repository (R-003), so its code gets no review and no CI.

### D2: The runs and the failure rate

`runSeries(rows, now, days = 14)` keeps the rows whose `time` is at or after `now - days`. The spec count of a row is the count of distinct non-empty parts of `failing_specs` split on `;`. `dailyRates(runs)` groups by the UTC date of `time` (`time.slice(0, 10)`). The rate is `fail / (pass + fail)`, rounded to 3 decimals, or `null` when `pass + fail` is 0.

### D3: The fix of a bug

The bug numbers are the distinct `bug` cells of `fail` rows that are digits only (`not-filed` and empty cells give no bug). For each bug, the collector reads `GET repos/twin-digital/opus/issues/<n>` (`created_at`, `state`, `closed_at`) and `GET repos/twin-digital/opus/issues/<n>/timeline?per_page=100`. The fix is the `cross-referenced` event whose `source.issue.pull_request.merged_at` is set and is at or after `created_at`. The fix is the one of these pull requests whose body (`source.issue.body`) closes the bug with a closing keyword (`Closes`, `Fixes`, or `Resolves`, with `#<n>`, `twin-digital/opus#<n>`, or the URL of the issue of `twin-digital/opus`), with the latest `merged_at`. When no pull request closes the bug with a keyword, a bug closed as completed has the pull request with the latest `merged_at` that is at or before `closed_at`. An open bug, or a bug closed as not planned, with no closing pull request has no fix. Its pull request number is `source.issue.number`. A plan pull request names the bug and merges before the fix, so the earliest merge is wrong (bugs #1858 and #1985). Alternative: the `closed` event of the bug. Rejected: a bug closed as not planned has a `closed` event and no fix, and the event of a closed bug has no `commit_id` here.

`fixCosts(bugs, changeUnits, now)` gives one entry for each bug: `hours` is `(merged_at - created_at)` in hours with one decimal, or `null` with no fix; `openHours` is `(now - created_at)` for an open bug with no fix, else `null`. `units` is the `weighted` value of the `--by change` row whose `key` is the bug number, rounded to 2 decimals, or 0. The units include each session and agent of the bug change after the bug opened, also after the merge (the archive, for example).

### D4: The red window

`redWindows(rows, bugs, now)` gives one window for each bug number: `start` is the `time` of the first `fail` row with that bug; `end` is the merge time of the fix, else `closed_at` of a closed bug, else `now` (`open: true`); `specs` is the union of the `failing_specs` of each row with that bug. A bug with no GitHub data (D7) gets `end` `now` and `open: true`.

### D5: The rework

`reworkOf(windows, parts, agents)` takes the failed UI parts of the receipts and the agent rows of the token log.

- A part is `{ change, start, minutes, specs }`. The collector makes it from each receipt part with `kind` `ui` and `result` `failed`: `change` is the number of `/^(\d+)-/` on the base name of `worktree` (a part with no number is left out, so the sweep worktree `ui-sweep` does not count); `specs` is the set of `file` values of `testsOfPart(part)` of `ui-sweep.mjs`, which this change exports and corrects (Task 3, Bug #2117): it strips the turbo prefix `<package>:<task>: ` of each line before `failedTests` and the `not ok` match. `failedTests` of `main-health.mjs` stays as it is, because it also reads GitHub logs.
- A part counts for a window when `start` is in `[window.start, window.end)`, `change` is not the bug number, and `specs` and the window specs have one file in common. The match uses the file path only. Two packages with the same relative path match: this is an accepted risk.
- An agent row is `{ change, role, first, last, units }`. The role and the change come from the work events, not from the description: each `dispatched` event of `work-events.mjs` has `agent`, `role`, and `issue`. A `--by agent` row counts when its agent id (the second word of `key`) has a `dispatched` event with `role` `gate-runner` or `fixer`; `change` is the `issue` of that event, and `role` is its role. A row with no such event is left out, so a re-review, a ruling, or an implementer does not count as a fixer. The agent counts for a rework entry of its change when `[first, last]` overlaps the window. Its `minutes` is `(min(last, end) - max(first, start))` in minutes.
- One rework entry for each window and change, with each part and each agent counted at most one time: a part or an agent goes to the window with the earliest `start` that contains it (and, for a part, has a common spec). Two open windows of one red `main` so do not count the same work two times. `bug`, `change`, `uiParts`, `uiMinutes` (sum of the part minutes), `agents`, `minutes` (sum of the agent minutes), and `units` (sum of the agent units). Units and minutes have 2 and 1 decimals.

`reworkDaily(rework)` sums `minutes` and `units` by the UTC date of the first part `start` of each entry. Alternative: split an entry across days. Rejected: an entry is short (hours), and the owner reads the trend.

### D6: The tile

`mainTile(rows, bugs)` takes the newest row whose result is `pass` or `fail`. With no such row, the state is `unknown`. A `pass` row gives `green` with `since` the time of that row. A `fail` row gives `red` or `fix-merged` by the fix of its bug (D3); `since` is the time of the first `fail` row after the newest `pass` row, `bug` is the bug cell of the newest `fail` row, and `sha` is its SHA. A `not-filed` bug has no fix, so the tile is `red`.

### D7: The sources, the cache, and the errors

`createCollector(io)` returns `{ collect(now) }`. `collect` is async, so a server that calls it is not blocked.

- `io.readSweep()` gives the text of `ui-sweep.csv` or `''`; `io.readReceipts()` gives the receipt objects; `io.tokenLog(args)` gives the parsed JSON of `token-log.mjs`; `io.gh(path)` gives the parsed JSON of `gh api <path>`.
- `io.readEvents()` gives the objects of the files `<state>/work/events-*.jsonl` (a line that is not JSON is left out).
- The default io reads `<state>` of `state-dir.mjs`, runs `node token-log.mjs --json --since <t>` with `execFile` (`--by change` and `--by agent`, `<t>` the earliest window start; no call when there is no window), and runs `gh api` with `execFile` and the environment `GH_ORG=twin-digital`. Each `gh` call has a time limit of 30 seconds, and each `token-log` call has a time limit of 120 seconds (`execFile` option `timeout`, `killSignal` `SIGKILL`). A call that reaches its limit adds the normal `errors` line of its source.
- The cache maps a bug number to its GitHub data and the read time. A closed bug stays in the cache. An open bug is read again only when its entry is 10 minutes old or older.
- Each failed source adds one line to `errors`: `github #<n>: <first line>`, `token-log: <first line>`, or `receipt <file>: <first line>`. The other series are still made: a bug with no GitHub data has no fix (D4), and the units are 0.

### D8: The command line

`node ui-run-metrics.mjs [--days <n>]` prints the output object as JSON (2-space indent) and ends with exit code 0. A usage error prints the usage line and ends with exit code 2. `WISHEM_TOKEN_LOG` replaces the path of `token-log.mjs` (the test uses a stub).

### D9: One fixture state for the tests and the test guide

`ui-run-metrics-fixture.mjs` (as `control-fixture.mjs`) exports `makeState(dir, now)` and runs as `node ui-run-metrics-fixture.mjs <dir>`. It writes, relative to `now` (default: the clock):

- `ui-sweep.csv`: `pass` at day 1 08:00; `fail` #2200 at day 2 10:00 with `a.spec.ts;b.spec.ts`; `fail` #2201 at day 2 12:00 with `c.spec.ts`; `error` at day 2 14:00. Day 2 is the UTC day before `now`, day 1 the day before day 2.
- `receipts/r1.json`: one failed UI part of the worktree `/x/.claude/worktrees/2150-x` at day 2 11:00, 6 minutes, whose log `receipts/logs/r1.log` names `a.spec.ts` in the Playwright form with the turbo prefix (`pkg:test:ui:   1) [x] › tests/a.spec.ts:3:1 › ...`); one failed UI part of `2200-fix` (the bug change, left out); one failed part of `ui-sweep` (no number, left out).
- `token-log-stub.mjs`: prints the `--by change` rows `2200` (4.12) and `2201` (1.5) for `--by change`, and for `--by agent` the rows `s1 a1 #2150 gate restart` (day 2 11:00 to 11:20, 3 units), `s1 a2 #2150 fixer: findings` (day 2 11:30 to 11:40, 2 units), `s1 a3 #2150 re-review of the fix` (left out), and `s1 a4 #2150 T1 implementer` (left out, no event).
- `work/events-<day 2>.jsonl`: `dispatched` events with `agent` `a1` (role `gate-runner`, issue 2150), `a2` (role `fixer`, issue 2150), and `a3` (role `reviewer`, issue 2150), and none for `a4`.

With `WISHEM_NO_GITHUB=1`, the windows of #2200 and #2201 are open to now. The rework has one entry: #2200, change 2150, 1 UI part, 6 UI minutes, 2 agents, 30 minutes, 5 units.

## Interfaces

The module `nodejs/wishem/docs/flow-scripts/ui-run-metrics.mjs` (no package) owns these shapes.

```ts
type Row = { time: string; sha: string; result: 'pass' | 'fail' | 'error'; bug: string; failing_specs: string }
type Run = { time: string; sha: string; result: string; bug: string; specs: number }
type Day = { day: string; runs: number; failed: number; errors: number; rate: number | null }
type Bug = {
  bug: number
  createdAt: string | null
  state: 'open' | 'closed' | 'unknown'
  closedAt: string | null
  pr: number | null
  mergedAt: string | null
}
type Fix = Bug & { hours: number | null; openHours: number | null; units: number }
type Window = { bug: number; start: string; end: string; open: boolean; specs: string[] }
type Part = { change: number; start: string; minutes: number; specs: string[] }
type Event = { ev: string; agent?: string; role?: string; issue?: number }
type Io = {
  readSweep: () => Promise<string>
  readReceipts: () => Promise<object[]>
  readEvents: () => Promise<Event[]>
  tokenLog: (args: string[]) => Promise<{ rows: object[] }>
  gh: (path: string) => Promise<object>
}
type Agent = { change: number; role: 'gate-runner' | 'fixer'; key: string; first: string; last: string; units: number }
type Rework = {
  bug: number
  change: number
  start: string
  uiParts: number
  uiMinutes: number
  agents: (Agent & { minutes: number })[]
  minutes: number
  units: number
}
type ReworkDay = { day: string; minutes: number; units: number }
type Tile = {
  state: 'green' | 'red' | 'fix-merged' | 'unknown'
  since: string | null
  bug: string | null
  sha: string | null
}
type Output = {
  generatedAt: string
  days: number
  runs: Run[]
  daily: Day[]
  fixes: Fix[]
  windows: Window[]
  rework: Rework[]
  reworkDaily: ReworkDay[]
  tile: Tile
  errors: string[]
}

export const runSeries: (rows: Row[], now: number, days?: number) => Run[]
export const dailyRates: (runs: Run[]) => Day[]
export const fixOf: (issue: object, timeline: object[]) => Bug
export const fixCosts: (bugs: Bug[], changeUnits: { key: string; weighted: number }[], now: number) => Fix[]
export const redWindows: (rows: Row[], bugs: Bug[], now: number) => Window[]
export const partsOf: (receipts: object[], specsOfPart: (part: object) => string[]) => Part[]
export const agentsOf: (
  rows: { key: string; weighted: number; first: string; last: string }[],
  events: Event[],
) => Agent[]
export const reworkOf: (windows: Window[], parts: Part[], agents: Agent[]) => Rework[]
export const reworkDaily: (rework: Rework[]) => ReworkDay[]
export const mainTile: (rows: Row[], bugs: Bug[]) => Tile
export const createCollector: (io?: Partial<Io>) => { collect: (now?: number) => Promise<Output> }
```

`ui-sweep.mjs` adds `export` to `testsOfPart(part)` and strips the turbo prefix of each line of the log: `{ log: string; id: string } => { file: string; title: string }[]`.

## Examples

```console
$ WISHEM_NO_GITHUB=1 node nodejs/wishem/docs/flow-scripts/ui-run-metrics.mjs
{
  "generatedAt": "2026-12-12T09:00:00.000Z",
  "days": 14,
  "runs": [
    { "time": "2026-12-12T03:26:11Z", "sha": "c1251b798...", "result": "fail", "bug": "2140", "specs": 2 },
    { "time": "2026-12-12T05:26:40Z", "sha": "5d0e2a1f3...", "result": "fail", "bug": "2141", "specs": 1 }
  ],
  "daily": [{ "day": "2026-12-12", "runs": 2, "failed": 2, "errors": 0, "rate": 1 }],
  "fixes": [
    { "bug": 2140, "createdAt": null, "state": "unknown", "closedAt": null, "pr": null, "mergedAt": null, "hours": null, "openHours": null, "units": 4.12 }
  ],
  ...
  "tile": { "state": "red", "since": "2026-12-12T03:26:11Z", "bug": "2141", "sha": "5d0e2a1f3..." },
  "errors": ["github #2140: WISHEM_NO_GITHUB is set", "github #2141: WISHEM_NO_GITHUB is set"]
}
$ node nodejs/wishem/docs/flow-scripts/ui-run-metrics.mjs --days x
usage: node ui-run-metrics.mjs [--days <n>]
$ echo $?
2
```

With no `ui-sweep.csv`, the output has empty lists, the tile `{ "state": "unknown", "since": null, "bug": null, "sha": null }`, and `"errors": []`.

## Failure Modes

All reads are read-only and idempotent. Two collectors at one time are safe: they write nothing.

| Failure                                                     | Behavior                                                                                                    | Recovery                                  |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `ui-sweep.csv` is missing                                   | Empty series, tile `unknown`, no error line                                                                 | The next sweep writes the file            |
| A row is not complete (a sweep writes it now)               | `parseRows` gives empty cells; a row with no valid `time` is left out                                       | The next read sees the full row           |
| `gh` fails, times out (30 s), or is refused (rate limit)    | One `errors` line for each bug; the bug has no fix; no cache entry, so the next read tries again            | Automatic at the next read                |
| `WISHEM_NO_GITHUB` is set                                   | No `gh` process; one `errors` line for each bug                                                             | None needed                               |
| `token-log.mjs` fails, times out (120 s), or prints no JSON | One `errors` line; units are 0                                                                              | Automatic at the next read                |
| A receipt is not JSON                                       | One `errors` line; the receipt is left out                                                                  | None needed                               |
| A part log is missing                                       | `testsOfPart` gives the part id; the collector keeps only spec file paths, so the part id matches no window | None needed                               |
| The timeline has more than 100 events                       | Only the first 100 are read; a fix in a later event is not found                                            | Accepted: a bug of a sweep has few events |

## Risks / Trade-offs

- [The agent match uses the `dispatched` events (`agent`, `role`, `issue`)] → An agent with no event, or with another role, does not count, so the rework can be too low for an agent that the hook did not log. A re-review, a ruling, or an implementer is not counted as a fixer. The test fixtures hold events of each of these roles.
- [The units of `--by change` include work after the merge] → The doc of the output says so.
- [`token-log.mjs` reads each transcript, so a read can take seconds] → The collector calls it at most two times for each `collect`, and not at all with no window. The page of #2114 decides how often it calls `collect`.

## Migration Plan

After the merge, the lead agent refreshes `flow-main` and sends the mail of ruling R1 to the concierge (#2114). Rollback: revert the merge; nothing reads the module until #2114.

## Package Impact

No package changes. `nodejs/wishem/docs/` is in no package. Each task adds one empty changeset.

## Open Bug issues

Bug #2117 (`ui-sweep` writes the part id, not the spec files, in `failing_specs` and in the bug body): fixed by this change (Task 3), for a Playwright, vitest, or `node --test` log (the `test at <file>:<line>:<col>` lines). No other open `Bug` issue touches `ui-sweep.mjs`, `token-log.mjs`, the receipts, or the Metrics tab (checked on 2026-12-12). #2114 (Task) holds the page wiring.

## The test guide

Each result is the result after the change. `W` is the worktree of the change. Run each step from `$W`. `S=$W/.superpowers/tg-state`.

1. Make the fixture state: `node nodejs/wishem/docs/flow-scripts/ui-run-metrics-fixture.mjs $S` (D9). Run `WISHEM_STATE_DIR=$S WISHEM_NO_GITHUB=1 WISHEM_TOKEN_LOG=$S/token-log-stub.mjs node nodejs/wishem/docs/flow-scripts/ui-run-metrics.mjs`. Result: exit code 0; `runs` has 4 entries; `daily` has 2 entries; the tile is `red` with the bug `2201` since day 2 10:00; `rework` has one entry for change 2150 with 1 UI part, 6 UI minutes, 30 minutes, and 5 units; `errors` has the two lines `github #2200: WISHEM_NO_GITHUB is set` and `github #2201: WISHEM_NO_GITHUB is set`.
2. Run the same command with `--days x`. Result: the usage line and exit code 2.
3. Run `node nodejs/wishem/docs/flow-scripts/ui-run-metrics.mjs` with no variable (the real state folder and GitHub). Result: exit code 0 and one JSON object. With no row in `/workspace/.agent/wishem/ui-sweep.csv`, each list is empty and the tile is `unknown`. With rows, `runs` holds them, and each `fail` row with a bug number has a fix entry.
4. Run `rm -r $S`. Result: no output.

## Tests and fixtures

All tests use `node --test` and folders in `.superpowers/`. No test reads the real state folder, the transcripts, or GitHub.

- `ui-run-metrics.test.mjs` uses `makeState` (D9) for each test that needs a state folder.
- `ui-run-metrics.test.mjs`, pure functions: each scenario of the spec; a run row 15 days old; the rate rounding (1 of 3); `fixOf` with no cross-reference, with a plan pull request and a fix pull request for one bug (the closing pull request wins), with two merged pull requests and no closing keyword (the latest wins), with a merge before `created_at` (left out), and a closed bug with no merge; `partsOf` with a worktree with no number, a `passed` part, and a part of the bug change; `agentsOf` with events: a `gate-runner` (`#2058 gate re-run`), a `fixer` (`#1583 fixer: findings of the final review`), a re-review (`#2150 re-review of the fix`, left out), an implementer (left out), and an agent with no event (left out); `reworkOf` with an agent that starts before the window (minutes cut at the start), and with two open windows that hold the same part and the same agent (each counts one time, in the window with the earliest start); the tile in each state, with `not-filed`, and with an `error` row last.
- `ui-run-metrics.test.mjs`, the collector with an injected io: the cache (two `collect` calls within 10 minutes give one `gh` read of an open bug; an 11-minute gap gives two; a closed bug is read one time); a `gh` that throws, also with a timeout error (one `errors` line, the next `collect` reads again); a `token-log` that throws; a receipt that is not JSON; no window gives no `token-log` call.
- `ui-run-metrics.test.mjs`, the command line: one test starts `node ui-run-metrics.mjs` on the fixture state of D9, with `WISHEM_NO_GITHUB=1` and the stub `token-log`. It checks the exit code and the JSON of step 1 of the test guide, and the usage error of step 2. The expected time of a process is less than 2 seconds. Each process has a limit of 30 seconds, the test has the option `{ timeout: 90_000 }`, and `t.after` kills the child.
- `ui-sweep.test.mjs`: the exported `testsOfPart` on a real prefixed Playwright line (`@thrashplay/wishem-workbench-app:test:ui:   1) [tasks] › tests/tasks.motion.guide.spec.ts:83:1 › steps 2 to 7: ...` gives `tests/tasks.motion.guide.spec.ts`), a prefixed vitest `FAIL` line, a prefixed TAP `not ok` line, and a missing log.

**Margins.** Only the command line test starts processes. It runs 5 times (3 plain, 2 with `under-load.mjs`) before the review of its task.
