# Design

## Context

`nodejs/wishem/docs/flow-scripts/lead-slot-hook.mjs` is the `Stop` hook of the lead session. The lead settings run it from `<state>/flow-main`. Today:

- A stop with no `stop_hook_active` and a free implementation slot blocks. The reason tells the lead agent to dispatch, or to write one line in `lead.md` for each released milestone.
- A stop with `stop_hook_active` always passes (`decide()` returns `null`).
- Each stop with a free slot appends one row to `<state>/lead-stops.csv`: `time,result,free,used,limit`, with the result `blocked` or `passed` (`stopLine()`).
- Each block appends one `stop` row to `hook-faults.csv` (`appendFault`).
- A fault goes to `control/hook-errors.log` and never blocks.

`<state>/lead.md` is the lead sheet. The lead agent writes free text in it. The no-start lines that the hook asks for have the form `- M51: 00:55Z all open work has an agent; ...`. Faulty forms seen: `- 01:05Z ... No start more: M51 ... M45 M44 ...` (one combined line).

`<state>/control/milestones.json` has `released` (milestone numbers), `order` (a subset in priority order), and `paused`.

Claude Code sets `stop_hook_active` on each stop that follows a block. A hook that always blocks makes a loop, so the check needs a bound.

## Goals / Non-Goals

**Goals:**

- A stop after a block passes only with one fresh no-start line for each released milestone (spec `wishem/flow/stop-hook-lines`).
- A bounded number of blocks, and no block on a fault.

**Non-Goals:**

- The hook does not judge the reason text of a line.
- The hook does not check the lines when no slot is free, or while `control/hold`, `control/hook-off`, or the pace throttle is on.
- No change to the first block condition, to `freeSlots()`, or to `throttled()`.
- No change to the text "dispatch-check.mjs first" (issue #1978 holds it).

## Decisions

### D1: The form of a no-start line

A no-start line matches `^- M(\d+): (\d{2}:\d{2}Z|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z)\b`. One milestone before the colon makes the line specific, and a combined line does not match. The time `HH:MMZ` is the form that the lead agent writes now. The hook reads `HH:MMZ` as that time on the UTC day of the clock (`now`). When that time is after `now`, it is of the day before. When a milestone has more than one line, the newest time counts.

Alternative: the modification time of `lead.md`. Rejected: one write of one line would pass for all milestones.

### D2: The time of the block

The time of the block is the `time` of the last row of `lead-stops.csv` with the result `blocked`. A line passes when its time is not before the block time cut down to the minute (`floor(block, 60 s)`). The cut is necessary because `HH:MMZ` has no seconds. A line in the same minute as the block, but before it, also passes. This is an accepted gap (see "Risks / Trade-offs"). This cut relaxes "newer than the block" of #2029 by at most 59 s.

Alternative: a time that the hook writes in a separate file. Rejected: `lead-stops.csv` already holds it.

### D3: The released milestones

The hook checks each number of `released`, in the order of `released`. It does not use `order`, because `order` can omit a released milestone. A paused milestone is released, so it also needs a line.

### D4: The bound of the line blocks

The hook counts the `lines-missing` rows after the last `blocked` row. With fewer than 2, a stop with missing lines blocks (`lines-missing`). With 2, it passes (`passed-no-lines`). So the hook blocks at most 3 times in a row: one `blocked` and two `lines-missing`. Each block adds one `stop` row to `hook-faults.csv`. A `passed-no-lines` row adds no fault row. The row shows the fault in `lead-stops.csv`. This bound relaxes the Done-when of #2029. The lead agent decided it, because the loop risk is real and a change of the bound is a change of one constant.

### D5: The results of a stop with `stop_hook_active` and a free slot

| Lines           | `lines-missing` rows after the last `blocked` | Output | Row of `lead-stops.csv` |
| --------------- | --------------------------------------------- | ------ | ----------------------- |
| all present     | any                                           | pass   | `passed`                |
| one or more gap | 0 or 1                                        | block  | `lines-missing`         |
| one or more gap | 2 or more                                     | pass   | `passed-no-lines`       |
| fault (D6)      | any                                           | pass   | `passed`                |

A stop with `stop_hook_active` and no free slot passes, writes no row, and does not read `lead.md`, `control/milestones.json`, or `lead-stops.csv`.

### D6: Faults

A missing or unreadable `lead.md`, `control/milestones.json` with no array `released`, or a `lead-stops.csv` with no `blocked` row, is a fault of the line check. The hook writes one line to `control/hook-errors.log` (`<ISO time> lead-slot-hook: <message>`), and the stop passes with the row `passed`. An empty `released` is no fault: the stop passes with the row `passed`.

### D7: The reasons

The first block keeps its text and adds this sentence in the place of the sentence about `lead.md`: `If no work can start, write one line in lead.md for each released milestone, in the order of control/milestones.json, in the form "- M<number>: <HH:MM>Z <reason>" (one milestone for each line); then end the turn.` The reason still ends with the brief head.

The reason of a `lines-missing` block is: `No-start lines are missing in lead.md for <M45, M51> (each line "- M<number>: <HH:MM>Z <reason>", not older than <HH:MM>Z of the block). Dispatch work into a free slot, or write the missing lines; then end the turn.`

## Interfaces

All in `nodejs/wishem/docs/flow-scripts/lead-slot-hook.mjs` (no package).

```js
/** The newest time of each milestone in the no-start lines of a lead sheet. */
export const lineTimes = (text, now) => Map<number, Date>

/** The block state from the text of lead-stops.csv. null when the file has no blocked row. */
export const lastBlock = (csv) => ({ time: Date, linesMissing: number }) | null

/** The released milestones with no line that is not before the minute of the block, in the order of released. */
export const missingLines = ({ released, times, block }) => number[]

/** The output for one stop. lines: { missing: number[], block: Date, linesMissing: number } | null (null: no check). */
export const decide = (input, slots, lines) => { decision: 'block', reason: string } | null

/** The lead-stops.csv line of one stop; result is blocked, passed, lines-missing, or passed-no-lines. */
export const stopLine = (result, slots, now) => string | null
```

`stopLine` takes the result in the place of the input. `hook(input, deps)` keeps its signature. It reads `lead.md`, `control/milestones.json`, and `lead-stops.csv` only for a stop with `stop_hook_active` and a free slot.

## Examples

`lead.md` (part), with the clock at 09:03:10Z on 2026-12-12, `released` `[45, 49, 51]`, and the last `blocked` row at `2026-12-12T09:00:30.000Z`:

```
- 09:01Z No start more: M45 M49 M51 wait for blockers
- M45: 09:01Z #1639 #1641 wait for #1638
- M51: 08:40Z all open work has an agent
```

The output of the stop with `stop_hook_active`:

```json
{
  "decision": "block",
  "reason": "No-start lines are missing in lead.md for M49, M51 (each line \"- M<number>: <HH:MM>Z <reason>\", not older than 09:00Z of the block). Dispatch work into a free slot, or write the missing lines; then end the turn."
}
```

`lead-stops.csv` gets `2026-12-12T09:03:10.000Z,lines-missing,2,0,2`.

## Failure Modes

| Failure                                      | Behavior                                                | Recovery                                   |
| -------------------------------------------- | ------------------------------------------------------- | ------------------------------------------ |
| `lead.md` missing or not readable            | pass, row `passed`, one line in `hook-errors.log`       | the lead sheet is made again               |
| `milestones.json` bad or no array `released` | pass, row `passed`, one line in `hook-errors.log`       | the concierge corrects the file            |
| `lead-stops.csv` has no `blocked` row        | pass, row `passed`, one line in `hook-errors.log`       | the next first stop writes a `blocked` row |
| The lead never writes the lines              | 2 `lines-missing` blocks, then `passed-no-lines`        | the retrospective reads `lead-stops.csv`   |
| Two stops at the same time                   | each appends one row; the count can be off by one block | none needed; the bound stays small         |

Each run appends rows only. No run changes an earlier row.

## Risks / Trade-offs

- [A line written in the same minute as the block, but before it, passes] → Accepted. The gap is less than 60 seconds, and the lead writes the lines after the block.
- [A held-over line `- M45: HH:MMZ` from the day before can match a time of today after midnight] → The day rule of D1 reads a time after `now` as the day before, so an old line reads as old.
- [The lead copies old lines with a new time] → The hook does not judge the text. The retrospective reads the lines.

## Migration Plan

The lead settings run the hook from `<state>/flow-main`. The new behavior applies when `flow-main` has the merged code. No state file changes form. Old rows of `lead-stops.csv` stay valid. Rollback: revert the commit. The file `control/hook-off` turns the hook off at once.

## Package Impact

No package. `nodejs/wishem/docs/flow-scripts/` is in no package. The changeset is empty.

## Open Bug issues

No open `Bug` issue of `app:wishem` touches `lead-slot-hook.mjs`. The open Task #1978 asks for a change of the text "dispatch-check.mjs first" of the same reason. This change keeps that text.

## The test guide

Run the steps from the root of the worktree, in one shell. Results are the results after the change.

1. Make a state folder: `mkdir -p .superpowers && S=$PWD/$(mktemp -d .superpowers/tg-XXXX) && mkdir -p $S/control $S/tools && echo '{"caps":{"total":9,"implementers":2}}' > $S/control/limits.json && echo '{"released":[45,51],"order":[51],"paused":{}}' > $S/control/milestones.json && echo 'export const scanAgents=()=>({agents:[]});export const slotView=()=>({work:[]});export const softCaps=()=>({implementers:2})' > $S/tools/agents-lib.mjs`. Result: no output.
2. Run `echo '{}' | WISHEM_STATE_DIR=$S node nodejs/wishem/docs/flow-scripts/lead-slot-hook.mjs`. Result: a block whose reason holds `- M<number>: <HH:MM>Z <reason>`. `tail -1 $S/lead-stops.csv` ends with `,blocked,2,0,2`.
3. Run `echo "- M45: $(date -u +%H:%M)Z x" > $S/lead.md` and `echo '{"stop_hook_active":true}' | WISHEM_STATE_DIR=$S node nodejs/wishem/docs/flow-scripts/lead-slot-hook.mjs`. Result: a block whose reason names `M51` and not `M45`. The last row of `lead-stops.csv` has `lines-missing`.
4. Run the command of step 3 again two times. Result: the first run blocks (`lines-missing`). The second run prints nothing, and the last row has `passed-no-lines`.
5. Run step 2, then `T=$(date -u +%H:%M); printf -- '- M45: %sZ x\n- M51: %sZ y\n' $T $T > $S/lead.md`, then the stop of step 3. Result: no output, and the last row has `passed`. Both lines have the minute of the new block, so both pass.
6. Run step 2, then `rm $S/lead.md`, then the stop of step 3. Result: no output, the last row has `passed`, and `$S/control/hook-errors.log` has one new line with `lead-slot-hook:`.

## Tests and fixtures

All in `lead-slot-hook.test.mjs`. Use the fixed clock `NOW` and the state folders of `control-fixture.mjs` (`fresh()`). No test reads the real state folder.

- `lineTimes`: a line with `HH:MMZ`; a line with an ISO time; two lines of one milestone (the newest counts); a combined line (no entry); a line with no time (no entry); `23:59Z` with the clock at `00:01Z` (the day before).
- `lastBlock`: no file text, a header only, rows with no `blocked` (null); rows `blocked`, `lines-missing`, `passed`, `blocked`, `lines-missing` (the last block, `linesMissing` 1).
- `missingLines`: the examples of spec "A stop after a block passes only with a line for each released milestone"; a line at `09:00Z` with the block at `09:00:30Z` (passes, D2); the order of `released`.
- `decide` and `stopLine`: each row of the table of D5; the text of the first block (D7) still ends with the brief head.
- `hook`: one test for each row of D5 and each fault of D6, with a check of the new row of `lead-stops.csv`, of `hook-faults.csv` (a row for each block only), and of `control/hook-errors.log`; a stop with `stop_hook_active` and no free slot writes no row.
