# Ledger

Worktree: /workspace/opus/.claude/worktrees/2058-apply, branch 2058-apply.

UI runs: not run: UI run (a later gate runner runs them).

## Tasks

- T1: done (commit of the implementer; review: 0 C, 0 I, 2 M deferred). UI run: not run: UI run.
- T2: done (commit 2f8b917d3; review: 0 C, 1 I escalated to the gate runner (UI test never run: not run: UI run), 5 M deferred). Needs at the gate: 5 runs of the UI test (3 plain, 2 under load), view of containers-light.svg and containers-dark.svg.
- T3: reviewed and fixed (review: 0 C, 1 I escalated to the gate runner (box 3.3 not run: UI run), 4 M fixed). Needs at the gate: the 3 new UI tests of 3.3, 5 runs (3 plain, 2 under load).
- T4: done, not reviewed (4.1 run with the real agent logged in; README tool guide). Fault of `callSession` (socket timeout of 5 s ended `wait-reply` and each long command) fixed by the fixer: limit for each command, test with a reply of 6 s.

Resume point: archived.

## Gate, flow review, and final review

- Gate: pass at 4e4cbb7f7 (receipt 4e4cbb7f-71ee33254d36). The merge of origin/main needs a new receipt and gate.
- Flow review: 0 C, 2 I, 5 M. I-1 (flow doc) fixed in fec10cb25. I-2 (margin of the driver UI parts) fixed in 4e4cbb7f7 with 4 parts.
- Final review: 0 C, 4 I, 7 M. I-1 (changesets), I-4 (4 UI parts), and FR-M1 to FR-M4 fixed in 4e4cbb7f7. I-3 (proof of guide steps 3, 6, 7) was redone at the gate with full output (`.superpowers/guide-proof/`). I-2 (`test:ui` of the dependents of `browser-server`) was run at the gate (`--ui --ui-all --test-groups 6`, 70 parts passed). FR-M5 to FR-M7 stay open.
- Archive: done in the finisher commit. The open Bug check was not done (GitHub stalled).
