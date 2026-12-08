# Ledger: 1447-link-patches

Plan: `tasks.md`. Reports: `/workspace/.agent/wishem/reports/1447/apply/`.

- Task 1: complete (commits ea8d9952, 472e9b4f; review clean after one fix; hub 753 tests, lint, type check pass).
  - For Task 2: `applyPatch` does not see the message cases (no object `parts` or `patches`, one ID in both, a patch for a part that the client does not have). No scenario or example has the last case. Task 2 tests it.
  - For Task 5: a `p` or `s` that is not an object is malformed. `malformedPatches` and `LINK.md` hold the case; the D4 list does not name it.
- Task 2: complete (commits 6c83050f, 2b3f4499; review clean after one fix; hub 834 tests; type check and lint pass). Two changesets (one for each distinct change).
- Task 3: complete (commits 8b4176245, 86de2b15; review clean after one fix; 17 dependents of hub pass build, type check, lint, tests; no test:ui, no Godot).
  - The fix added the delta spec `specs/wishem/core/store` (not in the plan).
  - The owner has not seen the new image of the dynamic diagram of a model change.
- Task 4: complete (commits 7d3a14849, 29ce021a5, a645c45ab, 072b5afe3; review clean after one fix; bench 26 tests, docs-check 53 tests).
  - Largest messages at 50, 33, 16 ms: nine movers 4772, 4810, 4812 bytes (limit 8000); three fields 940, 952, 952 bytes (limit 1000).
  - The implementer selected names that the plan does not give (`oneMoverModel`, `fullSizeIds`, field names, mover phases); #1441 uses them.
  - Changesets: more than one file for each task, one for each distinct change.
- Task 5: implemented (Godot port uses version 2; GDScript 200 tests; test:ui 5 of 5 pass; build, type check, lint, tests pass; no #1426 or #1305 failure). Review is next.
