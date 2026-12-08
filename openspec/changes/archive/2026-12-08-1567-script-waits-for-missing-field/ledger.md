# Ledger: 1567-script-waits-for-missing-field

Briefs and reports: `.superpowers/sdd/tasks/` (ignored). Reviews: `.superpowers/T<n>-review.txt`.

- Setup: `main` merged (893e9ac2b) and pushed. Preflight: no conflict between tasks found.
- Task 1: complete (commits 893e9ac2b..b71cc3abd, re-review clean).
  - Ruling: `onWait` was added to two `ScriptsPort` literals outside the file list (b2c376518), because the type check needs it. Cost if wrong: small.
  - Ruling: the code keeps the name `AttachScriptsOptions` (the design says `ScriptsPortOptions`). Cost if wrong: a rename.
  - For Task 2: pass the option `onWait` to the scripts port. The method `onWait` misses a wait of `update/start`.
- Task 2: complete (commits 4ce0f6220..f806d5e51, review clean; T2-M1 text-only fix f806d5e51, for the lead to read).
  - `product-construct.undo-field.test.ts`, `construct-manager.wait.child.test.ts`, and `attach.test.ts` passed 5 runs (2 under load).
  - `script-host/process.ts` keeps its no-op `onWait`: `attachScriptHost` prints the line.
- Task 3: complete (commits 307951c54..e426398b5, re-review clean).
  - Ruling: the fix of `start.code-faults.guide.test.ts` (outside the file list) is in scope, because the change broke the test. Cost if wrong: a test edit.
  - For the final review: run the Playwright projects `code` and `reload` also. The full `style-guide` project is longer than 140 s, so split it with `--grep`.
  - Not corrected: the README of `workbench-app` omits older props (`scope`, `source`, `onSource`, `onOpenType`).
- All tasks done. Next (lead): the gate runner, then the final review.
