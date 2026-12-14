# Design

## Context

See proposal.md "Why". The facts that the design uses:

- All UI runs of the flow go through `check-change.mjs run` (the gate, and the sweep through `check-change.mjs run --ui-only --ui-all`). `heavy.mjs` refuses a full `test:ui` that does not come from `check-change.mjs` (`WISHEM_UI_GATE=1`).
- `check-change.mjs` runs each part in a loop of at most `MAX_TRIES` (40) tries. A try with exit code 75 (no heavy slot) goes on to the next try. `queueWait()` gives the rest of the time of the run.
- A UI part uses one browser container `wishem-playwright-<8 hex>`. The name is the SHA-1 of `<hostname>:<package folder>` (`removeBrowser` of `check-change.mjs`, and `browser-server.ts`). Driver containers of `wishem-agent` have the names `wishem-playwright-driver-*`. All have the prefix `wishem-playwright-`.
- `tools/docker-host-log.mjs` (state folder, outside the repository) appends one row each 60 seconds to `<state>/docker-host.csv`. The columns include `time` (ISO) and `mem_pct` (the mean used memory of the minute, in percent). It also has the column `playwright`, a count of each 60 seconds. The script does not use that column, because it can be 60 seconds old.
- `limits.mjs` gives the values of `control/limits.json` with defaults. `limits.test.mjs` requires that each number of `FLOW_NUMBERS` is the default of the code and the number in `autonomous-flow.md`. The owner set `caps.uiRuns` to 4 on 2026-12-11 at 14:58 UTC (`control/changes.log`), and `autonomous-flow.md` still gives 3.

## Goals / Non-Goals

Goals: one module that decides if a UI run can start, and a call of it before each UI part of the gate and before each sweep start.

Non-goals:

- No lock between two UI starts. Two callers can check at the same time and both start (see "Risks / Trade-offs"). #1756 (a lock of one UI run in `heavy.mjs`, written for a cap of 1) is stale against `caps.uiRuns` 4: a lock of one UI run would cap UI runs at 1. The lead agent rescopes it (a lock around the room check and the container start) or closes it.
- No change to `tools/docker-host-log.mjs` (outside the repository scope).
- No room check for the start of the driver containers `wishem-playwright-driver-*` (designer page driver, #2058). They count for the cap, and a driver session can hold a place for a long time (on 2026-12-12 from 03:34Z to 04:21Z, `docker ps -a` showed 8 driver containers).
- No check for a `test:ui` or a Playwright run that an agent starts by hand with a UI run of its brief. The brief rule stays.

## Decisions

### D1: The module `ui-room.mjs`

A new file `nodejs/wishem/docs/flow-scripts/ui-room.mjs`:

- `uiRoom({ names, csv, limits, now, own })` is pure. `names` is the list of the running container names, or an `Error` when `docker ps` failed. `csv` is the text of `docker-host.csv`, or `undefined` when the file is missing. It returns `{ ok, reasons, count, memPct, line }`.
- The count: each name that starts with `wishem-playwright-` and is not in `own`. Refuse when `count >= limits.caps.uiRuns`.
- The memory: the last line of the CSV that is not empty and is not the header. Find the columns by the header names `time` and `mem_pct`. Refuse when there is no row, when `now - Date.parse(time) > limits.stops.maxLogAgeMinutes * 60_000`, when `mem_pct` is not a finite number, or when `mem_pct > limits.stops.dockerMemPct`. A value equal to the limit is room.
- Collect each reason; `ok` is true only with no reason. Alternative: stop at the first reason. Rejected: the owner and the lead read all reasons in one line.
- `checkRoom({ own = [], stateDir = STATE_DIR, now = Date.now() } = {})` does the I/O: `docker ps --format {{.Names}}` with `spawnSync` and a timeout of 30 seconds, the file `docker-host.csv` of `stateDir`, and `loadLimits(limitsFile(stateDir))`. It returns the result of `uiRoom`. A docker error, a missing command (`ENOENT`), a timeout, or an exit code that is not 0 gives an `Error` with the first line of the stderr or of the error.
- `browserContainer(packageDir)` returns `wishem-playwright-<first 8 hex of sha1("<hostname>:<packageDir>")>`. `check-change.mjs` `removeBrowser` uses it.
- The CLI: `node ui-room.mjs check [--own <name>]...`. One line, exit code 0 (room), 75 (no room), 2 (usage).

Lines:

- `UI-ROOM yes: <count> Playwright containers (cap <cap>), mem_pct <value> (limit <limit>)`
- `UI-ROOM no: <reason>; <reason>`

Reasons:

- `<count> Playwright containers run (cap <cap>)`
- `docker host mem_pct <value> above <limit> at <time>`
- `docker-host.csv has no row` (missing file or no data row)
- `the newest row of docker-host.csv is <n> min old (limit <m>)`
- `the newest row of docker-host.csv has no mem_pct`
- `docker ps failed: <first line>`

Alternative for the missing or old row: allow the start. Rejected: the memory of the Docker host is the limit (mail c600), and `dispatch-check.mjs` also refuses on an old resource log. The lead agent starts the sampler again when the line says the row is old.

### D2: The limits

In `limits.mjs`: `DEFAULT_LIMITS.caps.uiRuns` is 4, and `DEFAULT_LIMITS.stops.dockerMemPct` is 75. `FLOW_NUMBERS` gets the entry `['stops.dockerMemPct', /a Docker host memory above (\d+) %/]` after `stops.maxLogAgeMinutes`. `loadLimits` validates the new stop with the other stops (no code change: `take('stops', ...)` reads each key of the defaults). The header comment of `limits.mjs` names `ui-room.mjs` as a reader.

In `gates.mjs`, the line `ui-runs` is:

`ui-runs (ui-room.mjs: check-change.mjs UI parts, ui-sweep.mjs start): uiRuns <n>; stops dockerMemPct <n>, maxLogAgeMinutes <n>; switch: none`

### D3: The UI gate waits for room

In the try loop of `check-change.mjs` `runParts`, before `io.exec` of a part with `item.kind === 'ui'`:

```js
if (item.kind === 'ui' && io.uiRoom) {
  const room = io.uiRoom({ own: [browserContainer(join(io.root, packages.get(item.package).dir))] })
  if (!room.ok) {
    io.out(`CHECK ui-room: ${room.reasons.join('; ')}`)
    await io.sleep(Math.min(ROOM_WAIT_MS, wait))
    result = { status: 75, output: `${room.line}\n`, node: io.nodeVersion?.() }
    if (io.stopSignal?.()) break
    continue
  }
}
```

- `ROOM_WAIT_MS` is 60_000 (one row of `docker-host.csv`). The real `io` gets `uiRoom: checkRoom` and `sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms))`. With no `io.uiRoom` (the existing tests), no check runs.
- A refusal is a try with status 75, so the code after the loop does not change: a run whose time ends gives exit code 3 (stopped), and 40 refusals give the result `noslot` with the line of the last refusal in the part log.
- The own container is the container of the package of the part. A group part (`item.package === GROUP`) does not exist for the kind `ui`.
- A stop signal during the wait: the refusal branch checks `io.stopSignal?.()` after the wait and leaves the loop, as the check after `io.exec` does. The `continue` does not skip this check. The wait of 60 seconds does not end on a signal; the check runs after it.

Alternative: one check at the start of the run. Rejected: the build parts can take minutes, and the issue asks for a check before each UI start.

### D4: The sweep starts only with room

In `ui-sweep.mjs` `startRun`, after the check of the lock of an active run (and the removal of a dead lock), and before `rev-parse` and the lock:

```js
const room = io.uiRoom()
if (!room.ok) {
  io.out(`UI-SWEEP no room: ${room.reasons.join('; ')}`)
  return 75
}
```

The real `io` gets `uiRoom: () => checkRoom({ stateDir: io.stateDir })`, so that the room check and the lock use the same state folder. The header comment gives the exit code 75. The `run` command does not call the check: its `check-change.mjs` waits for room before each UI part (D3).

The due text in `flow/concierge.md` "The due item ui-sweep" becomes: `Run node "$(readlink -f <state>/flow-main)/nodejs/wishem/docs/flow-scripts/ui-sweep.mjs" start. After exit code 0, run due.mjs done ui-sweep. After exit code 75 (no room), do not run due.mjs done: the item stays due, and the lead agent starts it again at the next due check.`

### D5: The documents

- `autonomous-flow.md` "Caps for the smaller host": `The owner set 4 UI test runs (test:ui or Playwright) at one time on 2026-12-11 at 14:58 UTC.` Add: `ui-room.mjs refuses a UI start when 4 or more wishem-playwright-* containers run, or at a Docker host memory above 75 % (mem_pct of docker-host.csv), or when the newest row of docker-host.csv is more than 3 minutes old.` The cap and the limits are the values of `control/limits.json`. Replace the sentence "No script applies it." (line 98) with `ui-room.mjs` applies it before each UI part of `check-change.mjs` and before each `ui-sweep.mjs start`. Change "`dispatch-check.mjs` and `heavy.mjs` read it" to "`dispatch-check.mjs`, `heavy.mjs`, and `ui-room.mjs` read it".
- `autonomous-flow.md` "The measure of memory": add that the Docker host has its own measure, `mem_pct` of `docker-host.csv`, for UI starts only.
- `autonomous-flow.md` "The UI sweep" items **The start** (exit code 75: no `due.mjs done`) and **The slot** (`ui-room.mjs` counts the containers of the sweep).
- `flow/limits.md` line 5: the owner set 4 UI runs on 2026-12-11 at 14:58 UTC; `ui-room.mjs` applies `caps.uiRuns` and `stops.dockerMemPct`. `flow/sublead.md` line 52 has the same old sentence: change 3 and 07:11 to 4 and 14:58.
- `flow/concierge.md` line 85: `ui-room.mjs` reads `caps.uiRuns` and `stops.dockerMemPct`; the sentences on `pace-check.mjs` and `lead-slot-hook.mjs` stay. The due text of D4.
- `flow/scripts.md`: a new section `ui-room.mjs` (usage, the lines, the exit codes, the inputs). The section says that a missing or old row stops each UI start (40 refusals or the end of the run time) and that the sampler `tools/docker-host-log.mjs` must run. No document of the repository gives its start command (the tool is in the state folder, outside the repository). The section names the start command of the header comment of that tool: `nohup node <state>/tools/docker-host-log.mjs >> <state>/docker-host-log.log 2>&1 &`, run by the lead agent before "The scripts"; in "check-change.mjs" the room wait of UI parts; in "ui-sweep.mjs" the exit code 75 of `start`.

## Interfaces

Module `nodejs/wishem/docs/flow-scripts/ui-room.mjs` (no package; JSDoc types):

```ts
type Limits = { caps: { uiRuns: number }; stops: { dockerMemPct: number; maxLogAgeMinutes: number } }
type Room = { ok: boolean; reasons: string[]; count?: number; memPct?: number; line: string }
export const PREFIX: 'wishem-playwright-'
export const ROOM_EXIT: 75
export function uiRoom(input: {
  names: string[] | Error
  csv: string | undefined
  limits: Limits
  now: number
  own?: string[]
}): Room
export function checkRoom(options?: { own?: string[]; stateDir?: string; now?: number }): Room
export function browserContainer(packageDir: string): string
```

`check-change.mjs` `io` gets two optional members: `uiRoom(options: { own: string[] }): Room` and `sleep(ms: number): Promise<void>`. `ui-sweep.mjs` `io` gets `uiRoom(): Room`.

## Examples

```
$ node nodejs/wishem/docs/flow-scripts/ui-room.mjs check
UI-ROOM yes: 1 Playwright containers (cap 4), mem_pct 37.8 (limit 75)
$ echo $?
0
$ node nodejs/wishem/docs/flow-scripts/ui-room.mjs check
UI-ROOM no: 5 Playwright containers run (cap 4); docker host mem_pct 90.0 above 75 at 2026-12-12T04:10:58.000Z
$ echo $?
75
$ node nodejs/wishem/docs/flow-scripts/ui-room.mjs check --own
ui-room: --own needs a container name
$ echo $?
2
```

```
CHECK ui-room: 4 Playwright containers run (cap 4)
```

After the line, the part waits 60 seconds and tries again. The next lines of the run do not change.

```
$ node ui-sweep.mjs start
UI-SWEEP no room: docker host mem_pct 81.2 above 75 at 2026-12-12T04:01:58.000Z
$ echo $?
75
```

## Failure Modes

| Failure                                                    | Behavior                                                   | Recovery                                                            |
| ---------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------- |
| `docker ps` fails, hangs (30 s timeout), or has no command | Refusal with `docker ps failed: <line>`                    | The gate waits and tries again; the lead agent fixes Docker access. |
| `docker-host.csv` missing, empty, or old                   | Refusal with the reason                                    | The lead agent starts `tools/docker-host-log.mjs` again.            |
| A row with a bad `mem_pct` or `time`                       | Refusal (`no mem_pct`, or an age of `NaN` counts as old)   | The next row of the sampler.                                        |
| `limits.json` not valid                                    | `loadLimits` gives the defaults (4, 75, 3)                 | The owner fixes the file.                                           |
| Two callers check at the same time                         | Both can start: 5 containers for a cap of 4                | The next starts wait; see "Risks / Trade-offs".                     |
| The room never comes                                       | 40 tries, then `noslot`; or the run time ends, exit code 3 | The caller runs again later.                                        |

The check is read-only and idempotent. It writes nothing.

## Risks / Trade-offs

- [No lock: two starts at the same moment can exceed the cap by one] → The gate checks before each part, and a container lives only while its part runs. A lock around the room check and the container start can close this gap later (the lead agent rescopes #1756 for it).
- [The check runs before the wait for a heavy slot] → The heavy slots (2) are fewer than the cap (4), so a part that waits for a slot does not hold a container.
- [Driver containers hold places and no check gates their start] → They count for the cap, so UI parts wait for room while drivers run. The lead agent reads the line `CHECK ui-room:` and ends idle driver sessions.
- [A refusal adds up to 60 seconds to each UI part when the host is full] → That is the intent: the UI timeouts of a full host cost more.

## Migration Plan

After the merge and the refresh of `flow-main`, the lead agent sends a `request` mail to the concierge: write `control/due/ui-sweep.md` with the new text of `flow/concierge.md` "The due item ui-sweep". `control/limits.json` already has `caps.uiRuns` 4. Rollback: the owner sets `stops.dockerMemPct` to 100 and `caps.uiRuns` to a high number in `control/limits.json`; a revert removes the check.

## Package Impact

No package changes. `nodejs/wishem/docs/` is in no package. The change has one empty changeset.

## Open Bug issues

#2117 (Bug) touches `ui-sweep.mjs` (the failing spec names of a part log in `run`). This change touches only `startRun` and the `io` of `ui-sweep.mjs`. #1756 (Task, a UI lock in `heavy.mjs`) is stale against `caps.uiRuns` 4 and not in this change. The lead agent rescopes it (a lock around the room check and the container start) or closes it.

## The test guide

Each result is the result after the change. `W` is the worktree of the change. `S` is a fresh state folder: `S=$W/$(mktemp -d .superpowers/tg-XXXX)`, with `mkdir -p $S/control`. Run from `$W`. The steps run no UI test.

1. Write each row of `$S/docker-host.csv` with the time of now at that step (after 3 minutes the result is the old-row refusal). Write the file with the header of `/workspace/.agent/wishem/docker-host.csv` and one row with the time of now (`date -u +%FT%TZ`) and `mem_pct` 30.0. Run `WISHEM_STATE_DIR=$S node nodejs/wishem/docs/flow-scripts/ui-room.mjs check`. Result: one line `UI-ROOM yes: <n> Playwright containers (cap 4), mem_pct 30.0 (limit 75)` with `<n>` the count of `docker ps --format '{{.Names}}' | grep -c '^wishem-playwright-'`, and exit code 0 when `<n>` is less than 4.
2. Add a row with the time of now (`date -u +%FT%TZ` again) and `mem_pct` 80.0, and run the command of step 1. Result: `UI-ROOM no: docker host mem_pct 80.0 above 75 at <time>` and exit code 75.
3. Add a row with the time of now and `mem_pct` 80.0. Write `{"stops":{"dockerMemPct":85}}` to `$S/control/limits.json`, and run the command of step 1. Result: exit code 0 when fewer than 4 containers run.
4. Remove `$S/docker-host.csv`, and run the command of step 1. Result: `UI-ROOM no: docker-host.csv has no row` and exit code 75.
5. With no `docker-host.csv` in `$S`, run `WISHEM_STATE_DIR=$S WISHEM_SWEEP_NO_GITHUB=1 node nodejs/wishem/docs/flow-scripts/ui-sweep.mjs start`. Result: `UI-SWEEP no room: docker-host.csv has no row`, exit code 75, no file `$S/ui-sweep/run.lock`, and no new process of `ui-sweep.mjs run`.
6. Run `WISHEM_STATE_DIR=$S node nodejs/wishem/docs/flow-scripts/control.mjs gates`. Result: the line `ui-runs (ui-room.mjs: check-change.mjs UI parts, ui-sweep.mjs start): uiRuns 4; stops dockerMemPct 85, maxLogAgeMinutes 3; switch: none`.

## Tests and fixtures

All tests use `node --test` and folders in `.superpowers/`. No test reads the real state folder, calls `docker`, or calls GitHub.

- `ui-room.test.mjs`: `uiRoom` with each scenario of the spec (4 containers; the own container; `mem_pct` 81.2; 75.0 at the limit; a row 10 minutes old; no file; a header only; a row with an empty `mem_pct`; a docker `Error`; two reasons in one line; names of other containers that do not count; columns in a different order). `browserContainer` gives the same name as the formula of `browser-server.ts` for a fixed folder. The CLI with `--own` and with a usage error (exit code 2), through a fixture state folder and a `PATH` with a fake `docker` script in `.superpowers/` that prints names or fails. The fake `docker` ends at once and leaves no process. Each spawn has a timeout of 10 s (at least 3 times the expected time, less than the test timeout). A CLI case with a fixture `control/limits.json` (`dockerMemPct` 85) gives room at `mem_pct` 80.0.
- `limits.test.mjs`: the defaults 4 and 75, and the list of `FLOW_NUMBERS` with `stops.dockerMemPct`; the flow file gives each number.
- `control.test.mjs`: the line `ui-runs` with `uiRuns 4` and `dockerMemPct 75`, and with a fixture `limits.json` that has `dockerMemPct` 85 (the line gives 85).
- `check-change.test.mjs`: with a fake `io.uiRoom` and `io.sleep`: one refusal then room (one `CHECK ui-room:` line, one exec, one sleep of 60000 ms); the `own` name of the part's package folder; 40 refusals (result `noslot`, no exec); a refusal when the queue time is short (exit code 3); no room call for a `build` or a `test` part; a stop at the hold point: a fake `io.sleep` sets the stop signal (the hold point, not a delay), then the run ends with exit code 128+15 (SIGTERM), with one `CHECK ui-room:` line, one `uiRoom` call, and no `io.exec`.
- `ui-sweep.test.mjs`: `start` with a refusal (exit code 75, the line, no lock, no spawn); `start` during an active run (no `uiRoom` call); `start` with room (the existing result).

**Margins.** No test has a real wait: `io.sleep` is fake. Run each new or changed test file 5 times in one `heavy.mjs` call; the 5 runs pass.
