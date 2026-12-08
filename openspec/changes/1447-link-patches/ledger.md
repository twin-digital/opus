# Ledger: 1447-link-patches

Plan: `tasks.md`. Reports: `/workspace/.agent/wishem/reports/1447/apply/`.

- Task 1: complete (commits ea8d9952, 472e9b4f; review clean after one fix; hub 753 tests, lint, type check pass).
  - For Task 2: `applyPatch` does not see the message cases (no object `parts` or `patches`, one ID in both, a patch for a part that the client does not have). No scenario or example has the last case. Task 2 tests it.
  - For Task 5: a `p` or `s` that is not an object is malformed. `malformedPatches` and `LINK.md` hold the case; the D4 list does not name it.
- Task 2: complete (commits 6c83050f, 2b3f4499; review clean after one fix; hub 834 tests; type check and lint pass). Two changesets (one for each distinct change).
