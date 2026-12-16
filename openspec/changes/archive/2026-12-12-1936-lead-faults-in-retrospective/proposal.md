---
issue: https://github.com/twin-digital/opus/issues/1936
milestone: https://github.com/twin-digital/opus/milestone/44
---

# Proposal

## Why

The scripts of the lead fault pool exist (#1768), but no step of the flow uses them. No step rotates the pool or starts the reviewer, and no text tells the lead agent to add its own faults. In the retrospective of 2026-12-10 (#521), the pool had 15 rows, all `source: scan`, 0 `source: lead`, and no reviewer ran.

## What Changes

- Step 1 of `flow/retrospective.md` rotates the pool with `lead-fault.mjs rotate` and, when it moves a pool file, runs `lead-fault-review.mjs <pool file>`. The real faults of the notes file are facts of the period.
- Step 2 finds the cause of each real lead fault. Step 7 puts the heading line of the notes file in the result comment.
- The lead card, section "The record", tells the lead agent to add each fault that it finds with `lead-fault.mjs add --source lead`.
- `flow/scripts.md` names the step and the card as the users of `lead-fault.mjs` and `lead-fault-review.mjs`.
- Doc tests keep these texts: a new `retrospective.test.mjs` and one new case in `lead-card.test.mjs`.

## Capabilities

### New Capabilities

- `wishem/flow/lead-faults`: the use of the lead fault pool by the flow: the lead adds its own faults, and each retrospective rotates and reviews the pool.

### Modified Capabilities

None.

## Impact

- Files: `nodejs/wishem/docs/flow/retrospective.md`, `nodejs/wishem/docs/flow/lead-card.md`, `nodejs/wishem/docs/flow/scripts.md`, `nodejs/wishem/docs/flow-scripts/retrospective.test.mjs` (new), `nodejs/wishem/docs/flow-scripts/lead-card.test.mjs`.
- No package code, no script behavior. One empty changeset.
- Not in this change: the scan run that ends with `ERROR the log is not readable`. The Bug issue #2128 tracks it. Also not in this change: the run of the next retrospective, which the lead agent does after the merge.
