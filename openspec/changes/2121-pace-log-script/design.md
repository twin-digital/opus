# Design

## Context

See proposal.md, "Why". The facts below come from the code on `main` and from the state folder.

- `token-log.mjs --json --by model --since <ISO> --until <ISO>` prints one JSON object. Its `total.weighted` is the sum of the weighted units of the window. `usage-report.mjs` runs it the same way, with `execFileSync(process.execPath, [script, ...])`.
- `control/limits.json` of the state folder has `caps.implementers`, `caps.total`, and `pace` (`targetUnitsPerHour`, `slotDownAbove`, `slotUpBelow`, `weekEnd`). `loadLimits()` of `limits.mjs` gives the caps with defaults. It does not read `pace`.
- `state-dir.mjs` gives `STATE_DIR` (`WISHEM_STATE_DIR`, else `/workspace/.agent/wishem`) and `requireStateDir(name)`.
- `softCaps()` of the lead tools reads the last row of `pace-log.csv` with `split(',')`: column 2 is the pace, columns 5 and 6 are the soft caps, and columns 9 and after are the note. `lead-slot-hook.mjs` does nothing while the pace of that row is above `pace.slotDownAbove`.
- The current header of `pace-log.csv` is `time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,note`. The script keeps it.
- The flow scripts are `.mjs` files with tests `*.test.mjs` for `node --test` (`// Usage: node --test <file>` on line 1). `check-change.mjs` runs each `*.test.mjs` of `flow-scripts/`.

## Goals / Non-Goals

Goals:

- One command measures the pace and writes the row. The row is correct by construction.
- The docs and the due item call the command.

Non-Goals:

- A change of `token-log.mjs`, of the weights, or of `lead-slot-hook.mjs`.
- A soft cap that the caller sets. The step rule of `flow/limits.md` sets the soft caps. A caller who wants a different cap asks the owner for a rule change.
- A change of the due item file in the repository: it is in the state folder (D6).

## Decisions

### D1: The command line

`node nodejs/wishem/docs/flow-scripts/pace-log.mjs [--note <text>]`

- Each other argument prints `unknown argument: <arg>`, and `--note` with no value prints `missing value for --note`. Then the script prints `usage: node pace-log.mjs [--note <text>]` to stderr and ends with exit code 2.
- `requireStateDir('pace-log')` runs first.
- Environment, for tests: `WISHEM_STATE_DIR` (the state folder), `WISHEM_TOKEN_LOG` (the path of the script that replaces `token-log.mjs`), and `WISHEM_NOW` (an ISO time that replaces the clock). The doc comment at the top of the file names the three variables.

### D2: The measure

- `now` is `WISHEM_NOW` or the clock, truncated to the minute (seconds and milliseconds 0). Reason: the `time` column has minutes, and the window then ends at the time of the row.
- The script runs `node <token-log> --json --by model --since <now - 60 min ISO> --until <now ISO>`, with a time limit of 120 seconds and `maxBuffer` of 64 MB.
- `units` is `total.weighted` of the JSON. `units_per_hour` is `Number((units / 1).toFixed(1))`, written with `String()` (8.0 gives `8`, 22.24 gives `22.2`).
- A failure (exit code not 0, a time-out, output that is not JSON, or no finite `total.weighted`) prints `pace-log: token-log: <first line of the error>` to stderr and ends with exit code 1 before any write.

### D3: The limits

- The caps come from `loadLimits(limitsFile())` of `limits.mjs`.
- The script reads `pace` from the same file with `JSON.parse`. When `pace.targetUnitsPerHour`, `pace.slotDownAbove`, or `pace.slotUpBelow` is not a finite number, the script prints `pace-log: limits.json: pace.<key> is not a number` (the first such key) and ends with exit code 1 before any write. A file that is not readable gives the same line for `pace.targetUnitsPerHour`.

### D4: The soft caps and the step

- `previous`: the last non-empty line after the header of `pace-log.csv`, split at `,`. When columns 5 and 6 are whole numbers, they are the previous soft caps. Else (no file, no row, or no numbers) the previous soft caps are the hard caps.
- `step`: `down` when `units_per_hour > slotDownAbove`, `up` when `units_per_hour < slotUpBelow`, else `none`.
- Each new soft cap is `clamp(previous + delta, 1, hard)`, with `delta` -1, +1, or 0. A hard cap of 0 gives a soft cap of 0 (the upper bound wins).
- An exported pure function holds this rule, so that the tests call it with no process:

```js
/** The soft caps after one measure. `previous` is `{ implementers, total }` or null. */
export const nextSoftCaps = ({ unitsPerHour, previous, caps, pace }) => ({ step, implementers, total })
```

### D5: The row

- `time`: `now.toISOString().slice(0, 16) + 'Z'`, for example `2026-12-12T03:46Z`.
- `note`: `<step>: 60 min <units, one decimal> u`, then `; <text>` with `--note`. Each `,`, `\r\n`, `\n`, or `\r` of the note becomes `; `. Example: `none: 60 min 30.7 u; gates started; planners started`.
- The script writes the header line and then the row when the file does not exist. Else it appends the row. A file that does not end with a line break gets one before the row. It prints the row to stdout and ends with exit code 0.

Example session:

```
$ node nodejs/wishem/docs/flow-scripts/pace-log.mjs --note "gates started"
2026-12-12T04:46Z,30.7,1,30,20,20,20,20,none: 60 min 30.7 u; gates started
$ node nodejs/wishem/docs/flow-scripts/pace-log.mjs --minutes 120
unknown argument: --minutes
usage: node pace-log.mjs [--note <text>]
```

### D6: The docs and the due item

Write each text in ASD-STE100 Simplified Technical English.

- `flow/limits.md`, "Hard caps and soft caps": the pace is the weighted units of the last 60 minutes. `node nodejs/wishem/docs/flow-scripts/pace-log.mjs [--note <text>]` measures it, applies the step, and writes the row. `window_hours` is 1. No agent writes a row by hand. Keep the owner rule sentence and its date. Add the source of the window: #2121 (concierge mail c615 of 2026-12-12).
- `flow/tokens.md`: the bullet of the hourly measure names the script and the 60 minutes. Add a bullet for `pace-log.mjs` in the list of scripts, and add `pace-log.mjs` to the first sentence ("Read this file when you run ...").
- `autonomous-flow.md`, the read map line of [tokens](flow/tokens.md): add `pace-log.mjs`.
- `flow/starting-the-lead.md`, the heartbeat bullet: "The due item `pace-check` runs `pace-log.mjs` each hour."
- `flow/concierge.md`, line "No script reads `caps.uiRuns` or `pace`": `pace-log.mjs` reads `pace`; no script reads `caps.uiRuns`.

The due item `control/due/pace-check.md` is in the state folder. The owner and the concierge write it. After the merge, the lead agent sends the concierge one `request` mail with this body for the item:

```
Run `node nodejs/wishem/docs/flow-scripts/pace-log.mjs [--note <text>]` from the main checkout. It measures the last 60 minutes and writes the row of pace-log.csv. Do not write a row by hand. Write the printed row in one line of the lead sheet. Then run `due.mjs done pace-check`.
```

## Interfaces

Owner: `nodejs/wishem/docs/flow-scripts/pace-log.mjs` (not a package).

```ts
type Caps = { implementers: number; total: number }
type Pace = { targetUnitsPerHour: number; slotDownAbove: number; slotUpBelow: number }
export function nextSoftCaps(input: {
  unitsPerHour: number
  previous: Caps | null
  caps: Caps
  pace: Pace
}): Caps & { step: 'down' | 'up' | 'none' }
export function paceRow(input: {
  now: Date
  unitsPerHour: number
  units: number
  pace: Pace
  caps: Caps
  soft: Caps & { step: string }
  note?: string
}): string
```

## Failure Modes

| Failure                                            | Behavior                                           | Recovery                                          |
| -------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------- |
| `token-log.mjs` fails, times out, or gives no JSON | Exit 1, one line, no row                           | Run again at the next pace check                  |
| `limits.json` has no `pace` number                 | Exit 1, one line, no row                           | The owner or the concierge corrects `limits.json` |
| Last row is not valid                              | The hard caps are the previous soft caps           | Automatic                                         |
| Two runs at the same time                          | Two rows (`appendFileSync`; each row is one write) | The second row is a valid measure; no fix         |

The run is not idempotent: each run appends one row. The due item runs it one time each hour.

## Package Impact

| Package | Published | Bump | Why                                                                                              |
| ------- | --------- | ---- | ------------------------------------------------------------------------------------------------ |
| none    | -         | -    | `nodejs/wishem/docs` is not a package. One empty changeset `.changeset/2121-pace-log-script.md`. |

## Risks / Trade-offs

- [The window of 60 minutes moves more than the window of 2 hours] → The issue sets 60 minutes. The step is one cap for each hour, so a noisy hour moves each cap by one only.
- [The script sets the soft caps by the rule, and the lead agent used other notes such as `hold-caps`] → The rule of `flow/limits.md` applies. The `--note` text keeps the reason of the lead.
- [`token-log.mjs` reads each transcript and can take seconds] → One call for each run, with a limit of 120 seconds.

## Tests

`pace-log.test.mjs` (`node --test`):

- `nextSoftCaps`: the three scenarios of the spec requirement "The script sets the soft caps by the step", a `previous` of null (the hard caps), the lower bound 1 (soft caps 1 and 1 with step `down`), and a pace equal to `slotDownAbove` (step `none`).
- The command line, with a temporary state folder (`mkdtempSync`), `WISHEM_NOW`, and a stub `token-log` script that the test writes. The stub writes its arguments to a file of the folder and prints `{"total":{"weighted":<n>}}`, or ends with exit code 1. One test for each scenario of the requirements "The script measures the units of the last 60 minutes", "units_per_hour never holds the minutes of the clock", "The script writes one row with the nine columns", "The note gives the step and the text of the caller", and "The script writes no row when an input fails". Also: an unknown argument gives exit code 2 and the usage line, and a file with no final line break gets the row on a new line.

## The test guide

1. `S=$(mktemp -d)`; write `$S/control/limits.json` with `{"caps":{"implementers":20,"total":20},"pace":{"targetUnitsPerHour":30,"slotDownAbove":38,"slotUpBelow":24}}`.
2. Run `WISHEM_STATE_DIR=$S node nodejs/wishem/docs/flow-scripts/pace-log.mjs --note "guide run"` (the real `token-log.mjs`). Expect exit code 0, one row on stdout, and `$S/pace-log.csv` with the header and that row. Column 2 is the units of the last 60 minutes (compare with `token-log.mjs --by model --since <now - 60 min>` total).
3. Remove `pace` from `limits.json` and run again. Expect exit code 1, a line that names `pace.targetUnitsPerHour`, and no new row.
