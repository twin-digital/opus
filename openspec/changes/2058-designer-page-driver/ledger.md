# Ledger

Worktree: /workspace/opus/.claude/worktrees/2058-apply, branch 2058-apply.

UI runs: not run: UI run (a later gate runner runs them).

## Tasks

- T1: done (commit of the implementer; review: 0 C, 0 I, 2 M deferred). UI run: not run: UI run.
- T2: done (commit 2f8b917d3; review: 0 C, 1 I escalated to the gate runner (UI test never run: not run: UI run), 5 M deferred). Needs at the gate: 5 runs of the UI test (3 plain, 2 under load), view of containers-light.svg and containers-dark.svg.
- T3: reviewed and fixed (review: 0 C, 1 I escalated to the gate runner (box 3.3 not run: UI run), 4 M fixed). Needs at the gate: the 3 new UI tests of 3.3, 5 runs (3 plain, 2 under load).
- T4: done, not reviewed (4.1 run with the real agent logged in; README tool guide). Fault of `callSession` (socket timeout of 5 s ended `wait-reply` and each long command) fixed by the fixer: limit for each command, test with a reply of 6 s.

Resume point: Task 4 done; review of Task 4 next.
