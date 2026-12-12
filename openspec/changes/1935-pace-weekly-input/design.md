# Design

## Context

See proposal.md "Why". The current state:

- `flow/limits.md` "Hard caps and soft caps" tells the lead agent to measure the pace each hour with `token-log.mjs` and to add one row to `<state>/pace-log.csv` by hand. The step uses the window pace only: above `pace.slotDownAbove` one less, below `pace.slotUpBelow` one more.
- `token-log.mjs --since <ISO> --by model --json` prints `{ rows, total }`. `total.weighted` is the weighted units of the period. The script reads the transcripts under `~/.claude/projects` (the `HOME` environment variable sets the folder in a test).
- `usage-report.mjs status --json` prints `pace` (the points of the last report against an even use of the week; positive: more use than even) and `reportDue` (true when no report exists or the last one is more than 8 hours old). It ends with exit code 3 when a report is due, and with 0 otherwise. `pace` is null when the last report is not from the current week. `WISHEM_UTILIZATION_FILE` sets the log and `WISHEM_NOW` sets the time.
- `limits.mjs` `loadLimits()` gives `caps` with defaults. It does not read `pace`. `control/limits.json` has `pace.targetUnitsPerHour`, `pace.slotDownAbove`, and `pace.slotUpBelow`.
- Readers of `pace-log.csv` outside the repository: `tools/agents-lib.mjs` `softCaps()` reads columns 0 to 7 by position and takes the rest of the line as the note. `tools/metrics-lib.mjs` reads the columns by the header. `lead-slot-hook.mjs` uses `softCaps()`.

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

`pace.windowHours` (default 2) and `pace.weekBandPoints` (default 3) are optional. `pace.slotDownAbove` and `pace.slotUpBelow` are required: without them the script ends with exit code 2. `target` of the row is `pace.targetUnitsPerHour`, or empty. Reason: the flow text gives 2 hours, and #2121 asks for 60 minutes. One number lets the lead agent set the window with no pull request.

### D3: The new columns go before `note`

The header is `time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,week_pace,window_band,week_band,step,note`. Reason: `softCaps()` reads columns 0 to 7 by position and takes the rest as the note, so it still reads the soft caps. `metrics-lib.mjs` reads by the header. The note can hold commas, so it stays last. `time` has the form `YYYY-MM-DDTHH:MMZ`, as the earlier rows. `units_per_hour` has one decimal. Each new line character of the note becomes a space.

### D4: The earlier header is moved in place

When the first line is the earlier header (`...,cap_total,note`), the script writes the new header and inserts `,,,,` after the eighth value of each earlier row. It writes a temporary file beside the log and renames it. A different header is a fault (exit code 2, no write). A file that does not exist gets the new header.

### D5: The earlier soft caps

The earlier soft caps are `soft_implementers` and `soft_total` of the last row, when both are whole numbers of 1 or more. Otherwise they are the hard caps (`loadLimits().limits.caps`). Each new cap is `min(hard, max(1, earlier + delta))`, with delta -1, 0, or +1. A cap above the hard cap (the owner lowered a hard cap) comes down to the hard cap, also at the step `none`.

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

The command: `node pace-check.mjs [--dry-run] [--note <text>]`. `defaultDeps()` uses `STATE_DIR`, `Date`, `node:fs`, and `spawnSync(process.execPath, [join(import.meta.dirname, script), ...args])`.

## Examples

```
$ node nodejs/wishem/docs/flow-scripts/pace-check.mjs --note "planners c614"
pace check 2026-12-12T05:00Z: window 41.2 u/h (high: above 38), week +5.1 points (ahead: above 3), step down; soft caps 20/20 to 19/19 (hard 20/20)
$ tail -1 /workspace/.agent/wishem/pace-log.csv
2026-12-12T05:00Z,41.2,2,30,19,19,20,20,5.1,high,ahead,down,planners c614
$ node nodejs/wishem/docs/flow-scripts/pace-check.mjs --dry-run
pace check 2026-12-12T05:02Z: window 20.0 u/h (low: below 24), week no current report (unknown), step up; soft caps 19/19 to 20/20 (hard 20/20) (dry run: no write)
2026-12-12T05:02Z,20.0,2,30,20,20,20,20,,low,unknown,up,
$ node nodejs/wishem/docs/flow-scripts/pace-check.mjs
pace-check: pace-log.csv has an unknown header: a,b,c
$ echo $?
2
```

## Failure Modes

| Failure                                                                  | Behavior                                                                    | Recovery                                 |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------- | ---------------------------------------- |
| `token-log.mjs` ends with a code other than 0, or its output is not JSON | One `pace-check:` line on stderr, exit code 2, no write                     | Run again                                |
| `usage-report.mjs status` fails or is not JSON                           | Week band `unknown`; the window band decides                                | Record a report (`usage-report.mjs add`) |
| `limits.json` has no `pace.slotDownAbove` or `pace.slotUpBelow`          | Exit code 2, no write                                                       | The lead agent sets the values           |
| Unknown header of `pace-log.csv`                                         | Exit code 2, no write                                                       | The lead agent moves the file            |
| Two runs at one time                                                     | Two rows; the second reads the soft caps of the first, or of the row before | The next hourly run corrects the caps    |

A run is not idempotent: each run appends one row and can step the caps. The lead agent runs it once for each due item.

## Risks / Trade-offs

- [`lead-slot-hook.mjs` does not block when the window band is `high`, also when the step is `none`] → The lead agent fills to the soft caps by R-037. Report it as a finding.
- [A weekly report is coarse (whole percents)] → The band of 3 points is above one percent step.

## Migration Plan

After the merge, the lead agent changes the due item to `node nodejs/wishem/docs/flow-scripts/pace-check.mjs`, and sets `pace.windowHours` in `limits.json` when it wants a window other than 2 hours. The first run moves the header. To roll back, revert the commit; the earlier readers still read the new rows (D3).

## Package Impact

No package changes. `docs/flow-scripts/` and `docs/flow/` are in no package. The changeset is empty.

## Open Bug issues

No open `Bug` issue of `app:wishem` touches the pace check. The open Task #2121 asks for a script that writes the pace row. This change gives that script (all of its criteria except the due item in the state folder).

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
- `nextCaps`: up at the hard cap, down at 1, a cap above a lowered hard cap at `none`.
- `lastSoftCaps`: no row, a row with an empty soft cap, a row with a note with commas.
- `migrate`: the earlier header with two rows (one note with commas), the new header (no change), an empty text, an unknown header.
- `paceCheck` with fake `deps` (a temporary state folder, a fixed `now`, a `runJson` stub): the row of a full run; `--dry-run` writes no file; a `token-log` failure gives code 2 and no write; a usage-report code 3 with `reportDue` true gives `unknown`; missing `slotDownAbove` gives code 2; the `windowHours` value sets `--since` and the division.
- One command test with `spawnSync` of the script, with `HOME`, `WISHEM_STATE_DIR`, and `WISHEM_UTILIZATION_FILE` in a temporary folder (no transcripts: window pace 0.0). No test reads the real state folder.
