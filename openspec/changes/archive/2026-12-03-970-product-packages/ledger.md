# Ledger 970

Base c99034d9 on main b804b201.

- T1 done: 50dee635. Review: 0 C, 0 I, 3 M (deferred). Checks: heavy build/typecheck/lint/test of construct-manager, product-build; real-process test Node 24+26.
- T2 done: 82f4714c, fixes f33cd085 and d5b2f8fc. Review 5 I fixed; re-review 1 found I6 I7 (fixed), re-review 2 found I8 I9 (escalated, STOP). Minors deferred. Node 24+26 on product-build tests.
- Step A (T2A) done: tests for T2-I8 and T2-I9 with failing runs, spec and doc aligned (T2-M4). One review: 0 C, 0 I, 4 M (deferred).
- T3 done (4 subtasks): implementer, review 4 I 2 M, fix, re-review 0 I 2 M. Node 24+26 on real-process tests; render --check passes.
- Step M done: cf415b97 (merge of main with #876; docs merged, render --check passes; product-build lint, typecheck, test on Node 24+26).
- T4 STOP (plan fault, D8): 4.1 done in 49ead783. 4.2 not done: scriptPackages reads pnpm-workspace.yaml and side package.json, which the permission model of the check process denies (ERR_ACCESS_DENIED), so packageFolder stays undefined. Uncommitted 4.2 edits in the worktree. Report: .superpowers/T4-implementer.txt.
- T4 done (A11 applied): a2abbbf9, fix 3a7853d8. Review 1 I 2 M fixed; re-review 0. A5 breaks (Wishem frame, other side, derivation, root, hostile catch) all caught. Node 24+26 on real-process tests.
- T5 done: c968e889. Review 0 C, 0 I, 3 M (deferred). A5 breaks: guard, link stop, load check caught by guide steps; script-check package and page-bundle refusal caught by package tests. Node 24+26.
- Final review fixes (H1, H2, H4, H5, H6): 0 C, 1 I, 4 M of the review; F-M2 deferred (H3). New tests: Wishem module for script and package, no importer; refusal lines. Break sweep: 57 breaks (47 of the guards, 10 of the refusal lines); 54 caught after the new tests (B1w and G1 had no failing test before), 3 equivalent (V1, V3a, P1e). product-build, scripts, workbench-archive lint and typecheck; tests on Node.js 24 and 26; guide test on both.
