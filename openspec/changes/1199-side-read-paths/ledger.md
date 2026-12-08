# Ledger: 1199-side-read-paths

- Plan 2: draft PR #1612. Plan review: verdict "changes needed" (C1, I1 to I4, M1 to M6).
- Ruling: R1 (C1). Do not keep option B, and do not ask the owner. This change gives the slot read paths to the check, to the workbench script process, and to its task process. `play` and its task process keep the read paths of today. Issue #1616 (milestone Script packages, blocked by #1199) gives `play` the slot read paths with an automatic restart that keeps the state (option A1). Result step 1 of #967 stays: no manual step. #967 needs no change.
- Ruling: R2 (I1 to I4). Accept each. I1: after a rewind leaves the part `update` at a version of digests, `attachScriptHost` submits `update/reload` of the set of the new process. I2: the restart also loads a changed version; a restart removes the workbench entries from `restart` of the install status; the workbench line of the callout is `Save a workbench script to load <it|them> in the workbench scripts.` (in scope). I3: the test guide shows the F-I3 fix with a workbench script and a package of the product, and gives exact controls and lines. I4: one "dependents" changeset at `patch`.
- Ruling: R3 (M1 to M6). Accept M1 to M5. M6 needs no plan change: the implementer chooses between `createRestartLibrary` and `createVersionLibrary`.
- Fix round of plan 2 (this commit): the rulings are in proposal, design, tasks, and the delta specs. The delta of `package-state` is removed; a delta of `packages-panel` is added.
  - M1: PR #1581 is not merged on 2026-12-08, so the `waiting` rule of D7 comes from the head of its branch. Read it again after the merge.
  - The line `wishem: installed the packages` of the review does not exist on `main`. The test guide uses the badge `Installed` of the panel.
  - D3 gives the text of the spec only for a package of the current closure of the workbench side. Else a read of a package of the other side would name that package as "installed after the start".
  - `review-gate.mjs` counts `devDependencies` links as dependents, so the "dependents" changeset names the four devDependency users also.
