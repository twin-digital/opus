# Design

## Context

See proposal.md "Why". The current state:

- `flow/limits.md` "Hard caps and soft caps" tells the lead agent to measure the pace each hour with `token-log.mjs` and to add one row to `<state>/pace-log.csv` by hand. The step uses the window pace only.
- `token-log.mjs --since <ISO> --by model --json` prints `{ rows, total }`; `total.weighted` is the weighted units. It reads the transcripts under `~/.claude/projects` (`HOME` sets the folder in a test).
- `usage-report.mjs status --json` prints `pace` (points of the last report against an even use of the week; positive: more use) and `reportDue` (true with no report, or one older than 8 hours). It ends with exit code 3 when a report is due. `pace` is null when the last report is not from the current week. `WISHEM_UTILIZATION_FILE` sets the log and `WISHEM_NOW` the time.
- `loadLimits()` does not read `pace`. `control/limits.json` has `pace.targetUnitsPerHour`, `pace.slotDownAbove`, and `pace.slotUpBelow`.
- Readers of `pace-log.csv` outside the repository: `tools/agents-lib.mjs` `softCaps()` reads columns 0 to 7 by position (the rest is the note). `tools/metrics-lib.mjs` reads by the header. `lead-slot-hook.mjs` uses `softCaps()`.

## Goals / Non-Goals

**Goals:**

- One script gives the step from the two inputs and writes the row. No agent writes a pace row by hand.

**Non-Goals:**

- No change to `tools/` of the state folder, to the due item `control/due/pace-check.md`, or to `control/limits.json`. The lead agent changes them after the merge.
- No change to `lead-slot-hook.mjs`. Its throttle test (`unitsPerHour > pace.slotDownAbove`) stays.

## Decisions

### D1: The table of the steps

The window band is `high` (`units_per_hour > slotDownAbove`), `low` (`units_per_hour < slotUpBelow`), or `on`. The week band is `ahead` (`pace > weekBandPoints`), `behind` (`pace < -weekBandPoints`), `even`, or `unknown` (status failed, `pace` null, or `reportDue` true).

| window \ week | ahead | even | behind | unknown |
| ------------- | ----- | ---- | ------ | ------- |
| high          | down  | down | none   | down    |
| on            | down  | none | up     | none    |
| low           | none  | up   | up     | up      |

Reason: when the two inputs agree, or one is in the middle band, the step follows the input that is not in the middle. When they disagree (high and behind, low and ahead), the caps hold: the week has room for a burst, and an earlier burst has room for a slow hour. With no current report, the step is the window rule of today. Alternative: a weighted sum of the two inputs. Rejected: the lead agent and the owner cannot read the result from the row.

### D2: The window and the band are numbers of `limits.json`

`pace.windowHours` (default 2) and `pace.weekBandPoints` (default 3) are optional. `pace.slotDownAbove` and `pace.slotUpBelow` are required. `target` of the row is `pace.targetUnitsPerHour`, or empty. Reason: #2121 asks for 60 minutes, the flow text gives 2. One number lets the lead agent set the window with no pull request.

The script reads `pace` from the raw JSON of `limitsFile()` (`loadLimits()` does not read it). `slotDownAbove` and `slotUpBelow` are finite numbers with `slotUpBelow <= slotDownAbove`. `windowHours` is a finite number above 0 and at most 24. `weekBandPoints` is a finite number of 0 or more. `targetUnitsPerHour` is a finite number or absent. Any other value: one line `pace-check: limits.json pace.<key> is not valid` on stderr, exit code 2, no write. A `limits.json` that is not a JSON object gives the same with `limits.json is not a JSON object`.

### D3: The new columns go before `note`

The header is `time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,week_pace,window_band,week_band,step,note`. Reason: `softCaps()` reads columns 0 to 7 by position and takes the rest as the note, so it still reads the soft caps. `metrics-lib.mjs` reads by the header. The note can hold commas, so it stays last. `time` has the form `YYYY-MM-DDTHH:MMZ`, as the earlier rows. `units_per_hour` has one decimal. Each new line character of the note becomes a space. For a new row `softCaps()` gives a `note` with the four new values before the note (for example `5.1,high,ahead,down,planners c614`).

### D4: The earlier header is moved in place

When the first line is the earlier header (`...,cap_total,note`), the script writes the new header and inserts `,,,,` after the eighth value of each earlier row. It writes a temporary file beside the log and renames it. A different header is a fault (exit code 2, no write). A file that does not exist gets the new header.

### D5: The earlier soft caps

The earlier soft caps are `soft_implementers` and `soft_total` of the last row, when both are whole numbers of 0 or more. Otherwise they are the hard caps (`loadLimits().limits.caps`). Each new cap is `min(hard, max(0, earlier + delta))`, with delta -1, 0, or +1. A soft cap of 0 is a hold: the lead agent starts no new work of that kind (R-047 permits soft caps at or below the hard caps). A cap above the hard cap (the owner lowered a hard cap) comes down to the hard cap, also at the step `none`.

## Interfaces

All in `nodejs/wishem/docs/flow-scripts/pace-check.mjs`:

```js
export const OLD_HEADER // 'time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,note'
export const PACE_HEADER // the header of D3
export const STEPS // { high: { ahead: 'down', ... }, on: {...}, low: {...} }
/** 'high' | 'on' | 'low' */
export const windowBand = (unitsPerHour, pace) => {}
/** status: the JSON of usage-report.mjs status, or null. 'ahead' | 'even' | 'behind' | 'unknown' */
export const weekBand = (status, pace) => {}
/** 'down' | 'none' | 'up' */
export const stepOf = (windowBand, weekBand) => {}
/** { implementers, total } */
export const nextCaps = (earlier, hard, step) => {}
/** The soft caps of the last row, or null. */
export const lastSoftCaps = (text) => {}
/** { text } with the new header, or { error } for a header that is not known. text '' gives the header only. */
export const migrate = (text) => {}
/** One CSV row, no line end. */
export const paceRow = (fields) => {}
/**
 * One pace check. options: { dryRun, note }. deps: { stateDir, now, runJson, readText, writeText }.
 * runJson(script, args) gives { code, json } (json null when the output is not JSON).
 * Returns { code, out, row }.
 */
export const paceCheck = async (options, deps) => {}
```

The command: `node pace-check.mjs [--dry-run] [--note <text>]`. `defaultDeps()` uses `STATE_DIR`, `Date`, `node:fs`, and `spawnSync(process.execPath, [join(import.meta.dirname, script), ...args], { timeout: 120_000 })`. A timeout of `token-log.mjs` is the `token-log.mjs` failure row. A timeout of `usage-report.mjs` gives the week band `unknown`.

## Examples

```
$ node nodejs/wishem/docs/flow-scripts/pace-check.mjs --note "planners c614"
pace check 2026-12-12T05:00Z: window 41.2 u/h (high: above 38), week +5.1 points (ahead: above 3), step down; soft caps 20/20 to 19/19 (hard 20/20)
$ tail -1 /workspace/.agent/wishem/pace-log.csv
2026-12-12T05:00Z,41.2,2,30,19,19,20,20,5.1,high,ahead,down,planners c614
$ node nodejs/wishem/docs/flow-scripts/pace-check.mjs
pace-check: pace-log.csv has an unknown header: a,b,c
$ echo $?
2
```

## Failure Modes

| Failure                                                                                              | Behavior                                                                    | Recovery                                 |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------- |
| `token-log.mjs` ends with a code other than 0, or its output is not JSON, or it runs more than 120 s | One `pace-check:` line on stderr, exit code 2, no write                     | Run again                                |
| `usage-report.mjs status` fails, is not JSON, or runs more than 120 s                                | Week band `unknown`; the window band decides                                | Record a report (`usage-report.mjs add`) |
| `pace` of `limits.json` has a missing or invalid value (D2)                                          | One `pace-check:` line on stderr, exit code 2, no write                     | The lead agent sets the values           |
| Unknown header of `pace-log.csv`                                                                     | Exit code 2, no write                                                       | The lead agent moves the file            |
| Two runs at one time                                                                                 | Two rows; the second reads the soft caps of the first, or of the row before | The next hourly run corrects the caps    |

A run is not idempotent: each run appends one row and can step the caps. The lead agent runs it once for each due item.

## Risks / Trade-offs

- [`lead-slot-hook.mjs` does not block when the window band is `high`, also when the step is `none`] → The lead agent fills to the soft caps by R-037. Report it as a finding.
- [A weekly report is coarse (whole percents)] → The band of 3 points is above one percent step.
- [One report drives one step each hour for up to 8 hours (`reportDue` is true after 8 hours), though `pace` is the value at the report time] → The step is the result of the table; the lead agent records a new report each 8 hours or sooner.
- [In the cell high/behind the table holds the caps, but the slot hook goes quiet: it reads `unitsPerHour`, not `step`] → Follow-up (R1 Tech Debt): `throttled()` reads `step === 'down'` from the row, with the current test for an earlier row.

## Migration Plan

After the merge, the lead agent changes the due item to `node nodejs/wishem/docs/flow-scripts/pace-check.mjs`, and sets `pace.windowHours` in `limits.json` when it wants a window other than 2 hours. The lead agent also changes two texts of the state folder: `tools/control-ui.mjs` ("with the units of the last 2 hours"; no text for `pace.windowHours` and `pace.weekBandPoints`; the `note` of a new row holds the four new values) and `control/due/pace-check.md` (it names the expired rule R-032). The first run moves the header. To roll back, revert the commit; the earlier readers still read the new rows (D3).

## Package Impact

No package changes. The changeset is empty. No open `Bug` issue of `app:wishem` touches the pace check. #2121 is covered except its last criterion (the due item).

## The test guide

Results are the results after the change. Run the steps from the root of the worktree, in one shell.

1. Make a state folder: `mkdir -p .superpowers && S=$PWD/$(mktemp -d .superpowers/tg-XXXX) && mkdir -p $S/control $S/home/.claude/projects && echo '{"caps":{"implementers":4,"total":8},"pace":{"targetUnitsPerHour":30,"slotDownAbove":38,"slotUpBelow":24}}' > $S/control/limits.json`. Result: no output.
2. Run `HOME=$S/home WISHEM_STATE_DIR=$S WISHEM_UTILIZATION_FILE=$S/u.csv node nodejs/wishem/docs/flow-scripts/pace-check.mjs --dry-run`. Result: one line with `window 0.0 u/h (low`, `(unknown)`, `step up`, `soft caps 4/8 to 4/8`, and the dry run note; then a row that ends with `,low,unknown,up,`. `ls $S/pace-log.csv` fails.
3. Run step 2 with no `--dry-run`. Result: `$S/pace-log.csv` has the header of D3 and one row.
4. Run `printf 'time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,note\n2026-12-09T21:09Z,39.2,2,21,3,7,5,9,one less, opus\n' > $S/pace-log.csv` and step 3. Result: line 2 of the file is `2026-12-09T21:09Z,39.2,2,21,3,7,5,9,,,,,one less, opus`, and the new row has soft caps `4,8`.
5. Run `echo a,b,c > $S/pace-log.csv` and step 3, then `echo $?`. Result: `pace-check: pace-log.csv has an unknown header: a,b,c` and `2`. The file is unchanged.

## Tests and fixtures

`pace-check.test.mjs` (`node --test`):

- `stepOf`: each of the 12 cells of D1, one test for each row of the table.
- `windowBand` and `weekBand`: values on each limit (equal to a limit is the middle band), `pace` null, `reportDue` true, a null status, and the default of `weekBandPoints`.
- `nextCaps`: up at the hard cap, down at 0 stays at 0, up from 0 gives 1, a cap above a lowered hard cap at `none`.
- `lastSoftCaps`: no row, a row with an empty soft cap, a row with a note with commas, a last row with soft caps 0,0 that gives 0 and 0 and keeps them at `none`.
- `migrate`: the earlier header with two rows (one note with commas), the new header (no change), an empty text, an unknown header.
- `paceCheck` with fake `deps` (a temporary state folder, a fixed `now`, a `runJson` stub): the row of a full run; `--dry-run` writes no file; a `token-log` failure gives code 2 and no write; a usage-report code 3 with `reportDue` true gives `unknown`; missing `slotDownAbove`, `windowHours` 0, a string `slotDownAbove`, and `slotUpBelow` above `slotDownAbove` each give code 2 and no write; the `windowHours` value sets `--since` and the division; an earlier-header file with the row of test guide step 4 (the file has the new header, line 2 is `2026-12-09T21:09Z,39.2,2,21,3,7,5,9,,,,,one less, opus`, the new row has soft caps 4,8); an unknown header `a,b,c` (code 2, `out` is `pace-check: pace-log.csv has an unknown header: a,b,c`, the file bytes are unchanged).
- One command test with `spawnSync` of the script, with `HOME`, `WISHEM_STATE_DIR`, and `WISHEM_UTILIZATION_FILE` in a temporary folder (no transcripts: window pace 0.0). `spawnSync` has `timeout: 20_000` (about 2 s expected, 3 times margin or more); the test has `{ timeout: 40_000 }`, above the spawn limit; it removes its temporary folder in `after`, also on a failure; `spawnSync` leaves no process. Task 2.1 verifies with 5 runs of the test file, 2 of them under load. No test reads the real state folder.
