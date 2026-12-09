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

## Apply

- `origin/main` with #1581 is merged (`f82b40569`). No requirement that a delta spec modifies changed on `main`. The `waiting` rule of D7 agrees with the merged code.
- Text of the plan that no longer fits: D7 (last two sentences), "Changes of the same files", the last line of "Impact" in the proposal, the first rule of `tasks.md`, and M1 above say that #1581 is not merged.
- Task 1: 1.1 and 1.3 are done (`9bbeee44d`). 1.2 is not done: `deniedPackage` and its tests are done; the D3 code in `read-sources.ts`, its two child-process tests, and the D3 text of the README are not. Task 1 has no review. The review base is `f82b40569`.
- STOP, plan fault in D3: under the slot grants, `sidePackageFolders` in the script process never holds a package whose slot is not granted, because `isStorePackageFolder` reads that folder. So the text of the spec never applies.
- Proposed correction (needs a ruling): follow the links of `<side>/node_modules` and of each readable slot, and do not read a target. The text of the spec applies when this walk reaches the package folder of the denied `resource`.
- The only caller of `packageReadPaths` outside `scripts` is `script-process.ts`. It passes `{ all: true }` until Task 2.
- Ruling (Task 1 escalation): R1, D3 uses a walk of the links that reads no target (`linkedPackageFolders`, `deniedFolder`). R2, accept the edits of `index.test.ts` and `script-process.ts`. R3, correct the plan text about #1581, and keep M1.
- Task 1 done: `9bbeee44d`, `2bb51ade3`, fix `218095682`. Reviews approved. Triage in `triage.md`.
- D3 has one more sentence from the fix of T1-I1: the text of the spec applies only to a refused read (`permission` is `FileSystemRead`), as the spec says.
- Out of scope: one finding waits for the owner in #1678.
- Task 2 done: `dfd7b444`, fix `1e6962dc`. Reviews approved.
- Sublead choice for T2-I1: the option `onWarning` of `startScriptHost` prints the warning with no prefix, as the spec says. D2 and "Interfaces" name it. The restart of Task 4 prints the warning through it.
- Out of scope, for the lead: task warnings of `script-host/process.ts` print as script output (`wishem: scripts: the script ...`).
- Task 5 also corrects T2-M5 (the row "Task process" of the architecture document).
- Task 3 done: `f98e3a1d`. Review approved. Task 4 fixes T3-M1, and its script process must track the version of its current set (`get(latest)` can be `undefined`).
- Task 4 done: `5b96229b8`, `5020771ba`, `4ee356a06`, `22a59902e`, fix `7b497faa`, text `202132b20`. Reviews approved. D6 needed one more message (`watch`), and `restart(from)` takes the version of the part. "Interfaces" shows both.
- STOP before Task 5, plan fault in D5: `watchProductScripts` makes no load for a save with the same text when the last load succeeded. After an install that only changes a version, the save of the spec scenario "A changed version of a workbench package" and of the callout line gives no restart.
- Proposed correction (needs a ruling): for the workbench script process only, a scan also loads when `packagesStamp` differs from the stamp of the last load. The spec delta does not change.
- Notes for Task 5: call `host.restart(<version of the part update>)`. `port.reloaded` can answer ok and submit nothing, so compare `host.pid` after `commit()` before the restart line and `onRestart`. A test layout needs `ensurePackageFolders`. `attachScriptHost` prints the restart line and the failure line.
- Ruling: R1 D5 unchanged-scan relay (reportUnchanged), no spec change
- Ruling: R3 D3 refused-read sentence accepted
- Ruling: R4 onWarning accepted
- Ruling: R5 watch message and restart(from) accepted
- Ruling: R6 untested packages verified in 5.4
- `origin/main` with #1645 is merged (`07a2092f2`).
- CI of `3db3a09ee` failed in two jobs. Task 5 fixes both: `build-product.test.ts` (`run.mjs` holds the name `runTask` of `task-process.ts`), and step 4 of `package-inputs.guide.test.ts` (no reload of a script).
- Task 5 done: `0424cf680`, `1dbc4dfcd`. Review approved. Both CI failures of `3db3a09ee` are fixed. T5-M2 and T5-M3 are in #1694. Task 6 fixes T5-M1.
- Choices of Task 5: the port of `watchProductScripts` has the optional method `unchanged()`; `Construct.packageStorage` gives `loaded` to `start.ts`; `attachScriptHost` prints the line `the scripts are loaded again` after the restart line.
- Task 6 done: `ae4636f91`, `7b86baf20` (T5-M1), `91fb9df52`, `d3eacd8b2`, fix `84311aafc`, `97482aa7d`. Review and re-review approved.
- Tasks 1 to 6 are done. Next: the workflow follow-up of `tasks.md`.
