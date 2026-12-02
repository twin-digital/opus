# SDD ledger — plan: openspec/changes/1014-check-script-view/tasks.md

Sublead 1 started 2026-12-01. Merged origin/main a70e9940 (host-nodejs tests only). Rules for children: `.superpowers/child-rules.md`.

- Task 1: implementer DONE c27d262c (tests 324 scripts, 412 renderer-react, Node 26; typecheck of workbench-archive fails only on missing dist in a fresh worktree). Review (sonnet) Approved, 0 C / 0 I / 3 M, all deferred. Task 1 complete.
- Task 2: implementer DONE d3d0322d (agent tests 289 Node 26, 272+17 skipped Node 24; docs-check 40; real-process comparisons about 0.1 s each; break of the load rule failed 9 tests). Concerns: render.mjs `covers` edit; createCheckSession extra entry; choices a-e of the implementer judged by the review, none against design. Review (sonnet) Needs fixes, 0 C / 2 I / 1 M. Fix round 1 64ffc901 (agent 298 tests Node 26). Re-review Approved, 0 findings. Task 2 complete.
- Task 3: implementer DONE 5d413df7 (agent 352 tests Node 26; view tests also Node 24; no real processes). Review (sonnet) Needs fixes, 0 C / 2 I / 2 M. T3-I1 fixed 5219ece6, re-review closed (T3-M3 new, deferred). T3-I2 escalated: plan fault, `pnpm lint:deps` fails (types-in-dependencies for agent/package.json; D10 and 2.1 require `dependencies`). STOP before Task 4.

Ruling: (lead, 2026-12-01) T3-I2. `@types/react` and `@types/react-dom` are in the devDependencies of `agent`. Task 7 adds `TYPE_PACKAGES` to `workbench-archive`. The delta spec does not change. D5 has the text of 5219ece6 and the rule of T3-M3.

Sublead 2 started 2026-12-01. Merged origin/main 438bc895 (product-build tests only).

- Task 4: implementer DONE bbc37876 (agent 421 tests Node 26; checker.process 28 pass Node 24 + 2 skipped; lint:deps ok; no core files; union 5.5 s, time2 1.7 s). Review (sonnet) 0 C / 3 I / 3 M. STOP before fixes: T4-I2 plan fault (4.4 case time2 cannot fail as planned), T4-I3 design choice (files error kills the process). T4-I1 fix waits for the ruling. Reports: .superpowers/t4-report.txt, t4-review.txt.

Ruling: (lead, 2026-12-01) T4-I1. The test of the kill after the fork sends a check of `union` before the kill (4.5). If the new case also cannot fail with no listener and no `process.connected`, stop for the lead with the measured reason.

Ruling: (lead, 2026-12-01) T4-I2. The case `time2` stays. Its failing run is the `SIGABRT` break. A new case with a real `SIGABRT` tests that an abort leaves no core file (4.4).

Ruling: (lead, 2026-12-01) T4-I3. An error `files` after the send of `check` kills the process (D2). Reason: the error is rare, the cost is about 0.5 s, and the process has one path for each end. T4-M2 agrees with D2 (the time starts at the send) and needs no change.

Sublead 3 started 2026-12-01. origin/main had no new commit.

- Task 4 fix round: fixer c7c19b6b (agent checker.process 29 pass Node 26, 27 + 2 skipped Node 24). T4-I2 fixed (real SIGABRT case, mode `abort`). T4-I1 STOP for the lead: the new case of 4.5 also cannot fail. With the `disconnect` listener and the `process.connected` check removed, the fork test passes, because the worker posts `need` after the program is dead, `process.send` into the closed channel throws, and the uncaught error ends the process. With `uncaughtException` also swallowed, the test fails. No kill at `sent` reaches a busy worker (a busy worker needs `files` from the dead program). Only the busy and idle kill tests prove the guard. Report: .superpowers/t4-fix1.txt. Class sweep: 3 tests fail only when all redundant guards go (close of a waiting check, checkCode after close, check in onExit of idle), 2 have no break proof (close with no process, files.texts). No re-review yet; tasks 5 to 7 not started.

Ruling: (lead, 2026-12-01) T4-I1, second. The case after the fork has three redundant guards (the listener, `process.connected`, and the uncaught error of the send of `need`), so it stays as a test of the outcome. The run of c7c19b6b that fails with the three guards removed is its failing run. The two tests with no break proof (`closes with no process`, the `files.texts` tests with the process) stay. The re-review of c7c19b6b is the next step, then Tasks 5 to 7.

Sublead 4 started 2026-12-01. Merged origin/main c3b68d0d (core tests only; core test pass Node 26).

- Task 4 re-review of c7c19b6b: 0 C / 0 I / 1 M (T4-M4 deferred). T4-I1 and T4-I2 fixed. Task 4 complete. Report: .superpowers/t4-rereview.txt.
- Task 5: implementers 798b8025 (stopped at 150k in 5.4) then 3b736a44. Agent 455 tests Node 26, workbench-app 425, guide tests Node 24 and 26, docs-check 40, lint:deps ok. Review (sonnet) 0 C / 1 I / 3 M. T5-I1 fixed 5d33c4a7 (text only, no re-review; for the lead to read). Minors deferred. Layout of the component diagram chosen by the implementer (code check process under the group). Changeset 1014-05 names workbench-app only. Task 5 complete.

- Task 6: implementer e88ec0de (guide-check 10 tests, agent tests pass Node 26, guide-check Node 24, docs-check 40). Review (sonnet) 0 C / 1 I / 4 M. T6-I1 and M1, M4 fixed 777436a6 (text only, no re-review; for the lead to read). M2, M3 deferred. Task 6 complete.

- Task 7: implementer a1232e1e (workbench-archive 66 tests, test:ui pass, project guide test Node 26 and 24, lint:deps ok, dependents typecheck ok). INSTALL: main 121M (branch archive without the three type packages), branch 147M, install 3.6 s of INSTALL_MS 120000 (a third = 40000). Licenses Apache-2.0 (typescript), MIT (types, csstype). Review (sonnet) 0 C / 1 I / 1 M. T7-I1 fixed by the sublead (changeset 1014-08, design row; text and config only). T7-M1 deferred. Task 7 complete. Tasks 1 to 7 done.

Final review (opus, 2026-12-02) of b2b2c9d7: 0 C / 0 I / 5 M. Receipt b2b2c9d7-d45273c95371 valid. Each `test:ui` passed (workbench-app by spec file). Test guide steps 1 to 11 gave their results.

Ruling: (lead, 2026-12-02) F-M1 (folder path with a trailing "/") and F-M2 (step 11 asserts TS<n>, not TS2322) go to one follow-up issue for #1015, the first direct caller of `checkCode`. F-M3: the finisher checks the boxes of tasks.md. F-M4: no change; the Wishem packages use single-line doc comments, and no lint rule forbids them. F-M5: comment on Bug #1089 (ports 4180 to 4195). No fix wave.
