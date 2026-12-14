# Ledger of 2102-hook-dispatcher (apply)

- Worktree: .claude/worktrees/2102-hooks, branch 2102-hooks, base dae0d919f.
- SDD workspace (not committed): .superpowers/sdd/tasks/.

## Pre-flight against origin/main

| Tasks | Item                                          | Found                                                                                                                                              |
| ----- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1-3   | `hook-dispatch.mjs`, `hook-rules.json`        | Not on main. Live settings hold the nine entries of the design. Clean.                                                                             |
| 3     | `hook-faults.mjs`                             | The `hook` type now has `drain-guard` too. Add `hook-dispatch`; keep the others. Clean.                                                            |
| 3     | `lead-slot-hook.mjs`, `flow-hook.mjs`         | Changed after the plan. The equivalence tests compare with the present scripts. Clean.                                                             |
| 4     | `refresh_flow_main` in `starting-the-lead.md` | CONFLICT: the shell function is now `refresh-flow-main.mjs`. The plan adds the table check to the function and lists only docs. Open for the lead. |
| 4     | `autonomous-flow.md` line 200                 | The text to replace is now at line 209. Clean.                                                                                                     |

## Tasks

- Task 1: complete (commits dae0d91..fb4f5d1, review clean, 2 Minor deferred).
- Task 2: complete (commits 0f29b6a..7e93b6e, T2-I1 escalated, 3 Minor deferred). Draft PR #2381.
- STOP before Task 3. Open for the lead:
  1. T2-I1: D4 records the first line of standard error. For a thrown error, Node.js prints `file:///...:1` first. The "Examples" and test guide step 4 expect the `TypeError` line. Proposal: D4 takes the first line that matches `^\w*Error\b`, else the first line (a change in `fault()` and one test).
  2. Task 4.1: `refresh_flow_main` is now `refresh-flow-main.mjs`. Proposal: add the table check to that script after the `agents.mjs` check, with a test, and describe it in `starting-the-lead.md`.
