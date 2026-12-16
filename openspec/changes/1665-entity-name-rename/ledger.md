# Ledger

- T1 done: commit on 1665-apply; review T1-M1 only (deferred). workbench-app full test run not finished (timeouts in start*/e2e* guide tests; none import entity-name).
- T2 done: set-entity-name in core; review Minor only (T2-M1, T2-M2 deferred).
- T3 done: agent query name and setEntityName tool; T3-M1 deferred.
- T4 done: cli.entity-name.guide.test.ts and test guide section; T4-I1 escalated (design.md step 6 says Counter/Counter 2 after clearing; spec gives "Counter, Name"/"Counter"); Task 6 fixes design.md, guide step, structure.guide.spec.ts.
- Tasks 5 to 7 wait for #1654 and PR #2001 (both open). Merge main before task 5.
- T5 done: entityNames in ProductPanel, component-field, removal; T5-M1 deferred. #2001 merged. Task 6 blocked: PR 2260 (#1654, EntityList keys) still open; EntityList.tsx on main lacks the keys of #1654. Merge main and report before Task 6.
- T6 done: EntityList rename, ProductPanel onRename, guide, T4-I1 fixed in design.md/guide/structure.guide.spec.ts; T6-I1 text-only spec fix; T6-M1, M2 deferred. UI spec not run. src/start.* tests not run (timeouts); bench-wish.test.ts fails (windows-export dist unbuilt).
- T7 done: five rename specimens, Name of check, changeset; T7-M1, M2 deferred. Baselines and UI specs not run (lead UI run).
