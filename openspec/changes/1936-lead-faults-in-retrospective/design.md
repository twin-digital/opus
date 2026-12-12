# Design

## Context

See proposal.md "Why". The scripts exist in `nodejs/wishem/docs/flow-scripts/` and this change does not change them:

- `lead-fault.mjs add --source <scan|lead> --kind <brief|ruling|dispatch|forbidden|other> --quote "<text>" [--note "<text>"]` writes one row to `lead-faults/pool.jsonl` of the state folder.
- `lead-fault.mjs rotate` moves the pool to `lead-faults/done/pool-<UTC>.jsonl` and prints that path. With no pool, it prints `no pool file: nothing to rotate` and exits 0.
- `lead-fault-review.mjs <pool file>` starts one reviewer (sonnet). Its last output line is the path of `lead-faults/done/notes-<UTC>.md`. The notes start with the line `## Lead faults (<first> to <last>, <n> candidates, <m> real)`. Exit code 1: the reviewer failed. Exit code 2: the file is not there.

`flow/retrospective.md` "How to do a retrospective" has steps 1 to 8. Step 4 already rotates and reviews the Minor log with the same pattern. The lead card `flow/lead-card.md` has the section "The record". `flow-scripts/lead-card.test.mjs` reads the card. No test reads `retrospective.md`.

## Goals / Non-Goals

- Goal: the texts of the spec `wishem/flow/lead-faults`, kept by doc tests.
- Non-goal: a change of a script, of the scan, or of the resume hook. Non-goal: a new step number (the numbers of steps 4 and 7 are linked from other text).

## Decisions

### D1: The text of step 1

Append these sentences to the end of step 1 of `retrospective.md` (after the sentence about #926):

> Then review the lead fault pool. Run `node nodejs/wishem/docs/flow-scripts/lead-fault.mjs rotate`. When it prints a pool file, run `node nodejs/wishem/docs/flow-scripts/lead-fault-review.mjs <pool file>`, and read the notes file that its last line names. Each real fault of the notes is a fact of the period. When `rotate` prints `no pool file`, the fact is "lead faults: no pool". When the review exits with a code that is not 0, the fact is "lead faults: review failed (exit <code>)", and the pool file stays in `lead-faults/done/` for a run by hand.

Reason for step 1, not a new step: the issue names step 1, and the faults are facts that step 2 needs. Alternative: a step after step 4 like the Minor review. Rejected, because step 2 then runs before the faults are known.

### D2: The texts of steps 2 and 7

- Step 2: append `Find the cause of each real lead fault of step 1 the same way.`
- Step 7: in the list of the comment, after "the facts", add `the heading line `## Lead faults (...)` of the notes of step 1 (or the fact of no pool or of a failed review)`.

### D3: The line of the lead card

In `lead-card.md` "The record", add one item after the item "A rule of the owner":

> - **A fault of your own.** Add each fault of your own that you find at once: `node nodejs/wishem/docs/flow-scripts/lead-fault.mjs add --source lead --kind <brief|ruling|dispatch|forbidden|other> --quote "<at most 200 characters>" [--note "<text>"]`. The retrospective reviews the pool.

The card is the text that the resume hook gives, so the lead sees the item at each resume. The item adds about 300 bytes. Do not change another item of the card.

### D4: The items of scripts.md

In `flow/scripts.md`, append to the item of `lead-fault.mjs add|rotate`: `The lead agent adds its own faults with `--source lead`(lead card, "The record"). Step 1 of the retrospective runs`rotate`.` Append to the item of `lead-fault-review.mjs`: `Step 1 of the retrospective runs it.`

## Interfaces

No code interface changes. The doc tests read the files as text.

## Risks / Trade-offs

- [The review costs one sonnet run for each retrospective] → The pool holds only the rows of one period; the reviewer reads one file.
- [The scan stall leaves the pool with few rows] → Out of scope. The Bug issue #2128 tracks it. The fact "no pool" or a small count shows it in the result comment.

## Migration Plan

No migration. The first retrospective after the merge uses the new step. The pool that exists at that time holds the rows since 2026-12-10; the first review covers all of them.

## Package Impact

No package changes: the files are docs and doc tests in `nodejs/wishem/docs/`, which is in no package. The empty changeset of the plan commit covers the change.

## The test guide

1. `node --test nodejs/wishem/docs/flow-scripts/retrospective.test.mjs nodejs/wishem/docs/flow-scripts/lead-card.test.mjs` passes.
2. With `WISHEM_STATE_DIR` set to a new temporary folder: `lead-fault.mjs rotate` prints `no pool file: nothing to rotate`; `lead-fault.mjs add --source lead --kind other --quote "test"` then `rotate` prints a path under `lead-faults/done/`. Do not run `lead-fault-review.mjs` (it starts a model). Covered by `lead-fault.test.mjs`, tests at lines 175 and 197 (`rotate: ...`, no change).
3. After the merge, the lead agent does the next retrospective with the new step 1. Its result comment on #521 holds the line `## Lead faults (...)` or a fact of D1. This closes the item "The next retrospective uses the reviewed pool" of the issue.

## Tests and fixtures

- `retrospective.test.mjs` (new, `node:test`, reads `../flow/retrospective.md` as text, like `lead-card.test.mjs`). Cut the text of step 1 (the line that starts `1. `) and of step 7. Cases:
  - step 1 holds `lead-fault.mjs rotate` and `lead-fault-review.mjs <pool file>`, and `rotate` comes before `lead-fault-review.mjs`;
  - step 1 holds `no pool file` and `review failed`;
  - step 7 holds `## Lead faults`;
  - step 2 (the line that starts `2. `) holds `real lead fault`;
  - the items of `lead-fault.mjs` and `lead-fault-review.mjs` in `scripts.md` hold `retrospective`.
- `lead-card.test.mjs`: one new case: the section "The record" (from `## The record` to the next `## `) holds `lead-fault.mjs add --source lead`.
- Each new case fails on the text of `main` before the doc edit. Show that run.
