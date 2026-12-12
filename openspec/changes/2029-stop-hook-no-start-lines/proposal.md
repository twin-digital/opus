---
issue: https://github.com/twin-digital/opus/issues/2029
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

When an implementation slot is free and no work can start, the lead agent must write one line in `lead.md` for each released milestone, with the reason. The Stop hook `lead-slot-hook.mjs` asks for these lines, but a second stop in a row always passes. The rules review (`reports/rules-review.md` section 7 item 2, concierge mail c469) and the retrospective of 2026-12-11 13:42Z found 8 faults: the lead agent wrote one combined line, or no line.

The change relaxes the Done-when of #2029 in two places. The third stop with missing lines passes (row `passed-no-lines`), because a hook that always blocks makes a loop. A line counts when its time is not before the minute of the block, because `HH:MMZ` has no seconds.

## What Changes

- The Stop hook reads `lead.md` of the state folder and the list `released` of `control/milestones.json`.
- A stop that follows a block, with a free slot, passes only when each released milestone has its own no-start line that is newer than the block. Otherwise the hook blocks again and names each milestone that has no line.
- The hook blocks for missing lines at most two times after the block. The next stop passes, and the hook records it.
- The first block names the exact form of a no-start line.
- `lead-stops.csv` gets the results `lines-missing` and `passed-no-lines`.
- `flow/scripts.md` describes the new behavior.

## Capabilities

### New Capabilities

- `wishem/flow/stop-hook-lines`: the check of the no-start lines of `lead.md` by the Stop hook of the lead session.

### Modified Capabilities

None.

## Impact

- Code: `nodejs/wishem/docs/flow-scripts/lead-slot-hook.mjs` and `lead-slot-hook.test.mjs`.
- Docs: `nodejs/wishem/docs/flow/scripts.md` (the item of `lead-slot-hook.mjs`).
- No package: `docs/flow-scripts/` is in no package. The changeset is empty.
- The hook runs from `<state>/flow-main`, so the new behavior applies after the merge, when `flow-main` gets the new code.
