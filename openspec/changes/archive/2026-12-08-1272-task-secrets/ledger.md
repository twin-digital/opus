# Ledger of #1272

Sublead apply 1 (2026-12-07). Branch `1272-task-secrets`. Start c7187d82. Merge of `origin/main` 38d984a0 (with #1347): no conflict.

Merge facts: the plan line numbers moved (mark site of `update.ts` near line 293, `start.ts` store near line 755). PR #1352 merged (keep its type-test limit). #952 did not merge (`agent/guide/pixellab.md` keeps its line). #1314: the default test limit is 20 s and the hook limit 30 s. #1329: `90-tmp-strict.ts` fails a test file that leaves a temporary folder. The request mark of #1347 is a `TaskEntry` (`path`, `pending`, `cycle`).

Deviation: the brief of the lead gives Tasks 1 to 5; `sublead.md` ends a sublead after 4 tasks.

- T1 implementer started, base 53536598.
- T1 implementer done: 5264382a (DONE). T1 review started.
- T1 review: T1-I1, T1-M1, T1-M2. Fix round 1 started.
- Task 1: complete (commits 53536598..4f1cf26f, review clean after fix round 1; re-review Findings: 0).
- Merge of origin/main 51ad81af (#1366, flow-scripts only): no conflict; construct-manager tests pass. T2 implementer started, base 646babb1.
- Stop (Docker host restart) during the T2 implementer. Resume point: Task 2 from base 646babb1; check the worktree for uncommitted T2 work and .superpowers/T2-implementer.txt before a new start.
- T2 implementer done after the stop: e523e307 (DONE_WITH_CONCERNS, see .superpowers/T2-implementer.txt). Resume point: the T2 review, base 646babb1, head e523e307.

Sublead apply 2 (2026-12-07). Node.js 26.13.1 only (Node.js 24 is not installed). Merge of `origin/main` 0a005204 (d7e2d382): no conflict; construct-manager tests pass (993).

- T2 review (646babb1..e523e307): T2-I1 to I3, T2-M1 to M8.
- T2 fix round 1: 185ec237. Re-review: T2-I2, I3, M1, M3 to M8 fixed; new T2-M9.
- Task 2: complete except T2-I1, T2-M2, and T2-M9 (escalated; see triage.md).
- Stop: T2-I1 needs a design choice. D5 does not cover the 500 character cut of `safeText` (`scripts/src/script-errors.ts`) in the task process, which runs before the mask. Options: mask in the task process before the cut, or mask in the parent a prefix of a form before the `...` of a cut line.
- Open design texts (D5 does not name them): "The put message is not valid. The put is refused.", the same for a get, and `SECRET_GUARD_FAILED` when the guard cannot take the values.
- Resume point: the decision of the lead on T2-I1 (and M2, M9), its fix and re-review, then Task 3.

Sublead apply 3 (2026-12-07). Node.js 26.13.1 only. `origin/main` d7e2d382 has no new commit.

- Ruling: R1 the task process masks the text of an asynchronous error before the cut to 500 characters (closes T2-I1) — the parent cannot tell a cut from a line that ends with `...` — if wrong, a cut can show part of a value.
- Ruling: R2 the reader step refuses a value with a control, a line separator, or a lone surrogate (closes T2-M2, T2-M9) — the guard cannot mask such a value; store rule is #1389 — if wrong, a user sees "no usable value" for a real key.
- Ruling: R3 D5 and the spec name the three fail-closed texts of the code — no code change — if wrong, a text edit.
- T2 fix round 2 (rulings): 2a95b01c. Re-review: T2-M2, M9 fixed; T2-I1 fixed in construct-manager; new T2-I4, I5, M10.
- Ruling (application of R1 and D5, no new choice): T2-I5 gives the task process of a build (`product-build/src/run/construct.ts --tasks`) the same child guard — D5 says "The task process masks" — if wrong, revert one fix commit. Fix round 3 started (T2-I4, I5).
- T2 fix round 3: f73ea9fc. Re-review 3: T2-I4, I5 fixed; new T2-I6 (escalated).
- Task 2: complete except T2-I6 (escalated); T2-M10 deferred.
- Stop: T2-I6. `src/build/build-product.test.ts` "holds no module of a script and no module of the hub in run.mjs" fails on this branch: `run.mjs` holds `update/src/run-task.ts` for `SECRET_MISSING` (D1). Options: A, the test allows that one module; B, move `SECRET_MISSING` (changes D1 and Task 1).
- Resume point: the decision of the lead on T2-I6, its fix, then Task 3.

Sublead apply 4 (2026-12-07). Node.js 26.13.1 only. Merge of `origin/main` a0d975d2 (2663e044): no conflict.

- Ruling: T2-I6 the test of run.mjs allows exactly `update/src/run-task.ts` and checks that run.mjs holds no `runTask` — D2 already needs the module for `SECRET_MISSING` — if wrong, a test and one D2 sentence.
- Ruling: the child guard of `construct.mjs --tasks` (T2-I5) is a correct application of D5 — D5 says "The task process masks" — if wrong, revert one fix commit.
- T2-M10 is #1396. T2 fix round 4 (T2-I6, D texts) started.
- T2 fix round 4: 0dfa26b6. Re-review 4: Findings: 0. Task 2: complete (T2-M10 is #1396).
- T3 implementer started, base 851f0ac4.
- T3 implementer done: ad3ee166 (DONE_WITH_CONCERNS, see .superpowers/T3-implementer.txt). T3 review started.
- T3 review: T3-I1, M1, M2, M3. Fix round 1 started. Task 4 note: the row "Secret store" of the architecture document must name the product process.
- T3 fix round 1: 36f22960. Re-review started.
- Task 3: complete (ad3ee166, 36f22960; re-review Findings: 0). T4 is next.
- Merge of origin/main cfb391ef (96f71fb0, CI only): product-build (690) and docs-check (51) tests pass. T4 implementer started, base 96f71fb0.
- T4 implementer done: ab22b396 (DONE_WITH_CONCERNS, see .superpowers/T4-implementer.txt). T4 review started.
- T4 review: T4-M1 to M4. Fix round 1 started.
- T4 fix round 1: 610d0168. Re-review started.
- T4 re-review: M1 to M4 fixed; new T4-M5. Fix round 2 started.
- T4 fix round 2: 485b1842. Re-review 2 started.
- Task 4: complete (ab22b396, 610d0168, 485b1842; re-review 2 Findings: 0). T5 is next.
- Merge of origin/main 2aec38a0 (eafcc7ec, e2e server of workbench-app): no conflict; T5.4 runs its tests. T5 implementer started, base eafcc7ec.
- T5 implementer done: 5df31891, 12adf86b (DONE_WITH_CONCERNS, guide step 11 fails as written; see .superpowers/T5-implementer.txt). T5 review started.
- T5 review: T5-I1 (guide step 11, escalated: a fault of the fixture and the guide text), T5-M1 to M3. Fix round 1 (M1 to M3) started.
- T5 fix round 1: a64b27f6. Re-review started.
- Task 5: complete except T5-I1 (escalated) (5df31891, 12adf86b, a64b27f6; re-review Findings: 0).
- Stop: T5-I1. Guide step 11 fails: the fixture copy has no `pnpm-workspace.yaml` and no `product/package.json`, so `wishem build` cannot resolve `@thrashplay/wishem-scripts`. Options: add the two files to the fixture, or let step 11 write them into the copy.
- Deviation: the T3 and T4 implementer briefs missed the five runs; T5 ran them for those test files (5 of 5 passed).
- Resume point: the decision of the lead on T5-I1, then the final review (the apply has no break-test).
