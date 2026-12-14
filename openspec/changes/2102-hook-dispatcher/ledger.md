# Ledger of 2102-hook-dispatcher (apply)

- Worktree: .claude/worktrees/2102-hooks, branch 2102-hooks, base dae0d919f.
- SDD workspace (not committed): .superpowers/sdd/tasks/.

## Pre-flight against origin/main

| Tasks | Item                                          | Found                                                                                                                                                                                       |
| ----- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1-3   | `hook-dispatch.mjs`, `hook-rules.json`        | Not on main. Live settings hold the nine entries of the design. Clean.                                                                                                                      |
| 3     | `hook-faults.mjs`                             | The `hook` type now has `drain-guard` too. Add `hook-dispatch`; keep the others. Clean.                                                                                                     |
| 3     | `lead-slot-hook.mjs`, `flow-hook.mjs`         | Changed after the plan. The equivalence tests compare with the present scripts. Clean.                                                                                                      |
| 4     | `refresh_flow_main` in `starting-the-lead.md` | CONFLICT: the shell function is now `refresh-flow-main.mjs`. The plan adds the table check to the function and lists only docs. Ruled R2 of #2102: the check goes in refresh-flow-main.mjs. |
| 4     | `autonomous-flow.md` line 200                 | The text to replace is now at line 209. Clean.                                                                                                                                              |

## Tasks

- Task 1: complete (commits dae0d91..fb4f5d1, review clean, 2 Minor deferred).
- Task 2: complete (commits 0f29b6a..292b4f8, T2-I1 fixed and re-reviewed, 6 Minor deferred). Draft PR #2381.
- Rulings of the ruling agent (/workspace/.agent/wishem/reports/2102/2102-rulings.txt), under Task 2:
  - R1 (T2-I1): D4 records the first line of standard error that matches `^\w*Error\b`, else the first line. Fixed in 292b4f8be.
  - R2 (Task 4.1): the table check goes in `refresh-flow-main.mjs`, with a test. Plan amended. Task 4 changes a flow script: its review is a code review, and after the merge the lead refreshes flow-main from a worktree copy of origin/main.
- Ruling: in Task 3, a test with two rules that fail expects one fault row and one log line for each of them — the Process item and the third stub rule of R1 then agree — cost if wrong: one test changes.
- Task 3: code complete (commit 513e3feba, review clean, 4 Minor deferred). NOT complete: item 3.1 is open.
- STOP before Task 4. Open for the lead:
  1. Plan conflict (design.md "Tests and fixtures", Equivalence, and "The test guide" step 2): the tests copy the real `no-subagent-compact.mjs`, `clock-hook.mjs`, and `tools/container-kill-hook.mjs`. These files are only in the state folder, and tasks.md says that no test reads the state folder. The three cases are not written. Options: A, committed copies as fixtures; B, stubs with the output form of each hook, as for `resume` and `reap`; C, the test reads the three files and skips when they are absent. Proposal: B.
  2. Outside the scope: `appendFault` cuts the CSV reason at 160 characters, and D4 permits 200. The log line keeps the full message.
- Merged origin/main (29c65a786) before task 4.
- R3 of the ruling agent (/workspace/.agent/wishem/reports/2102/2102-rulings-2.txt): option B, the equivalence tests of the `state:` rules use stubs. Plan amended (71fe3adc8). Item 3.1 done (c2fb85a5c), re-review with 0 findings.
- Task 3: complete (commits 513e3fe..c2fb85a, review and re-review clean, 4 Minor deferred). Item 1 of the STOP is closed by R3. Item 2 stays open for the lead.
- Task 4: complete (commits b97125e..4cea8f7, code review with 0 Critical, 0 Important, 5 Minor deferred). The body of PR #2381 describes tasks 1 to 4. The PR stays a draft.
- All tasks are done. Next: the lead (gate, final review, merge). Each break-test and the gate are not run.
- Outside the scope, open for the lead: the spec "The table holds each hook of the lead" says "no other row", so a new rule also needs a spec change. `scripts.md` item `hook-faults.mjs` does not name `drain-guard`. `starting-the-lead.md` step 1 says the rename two times.
