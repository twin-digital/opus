# Tasks

## Task 1: A kill of the thaw start limit gives ended

Read: design.md "Context", D1, "Rules of the tests"; spec `wishem/workbench/construct-manager` "A failed restart of a product construct reports an earlier process that ended"

Files: `nodejs/wishem/construct-manager/src/launchers.ts`, `nodejs/wishem/construct-manager/src/launchers.restart.test.ts`, `.changeset/fix-1858-thaw-kill-ended.md`

- [ ] 1.1 Add test 1 and test 2 of "Rules of the tests". Run each test alone through `heavy.mjs` (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/launchers.restart.test.ts -t "<part of the name>"`, for example `-t "thaw start limit kills"` and `-t "answers thaw with failed"`). Verify that each test fails because the result has no `ended`.
- [ ] 1.2 Implement D1 in `forkConstruct`. Verify that the two new tests pass, and run each of them 5 times; each run passes.
- [ ] 1.3 Run the whole file `src/launchers.restart.test.ts` through `heavy.mjs` (split it with `-t` when a run is longer than 150 s). Run the test "prints that the earlier process ended when it ends during a failed restart" of `src/construct-manager.restart.child.test.ts` through `heavy.mjs`. Verify that all pass.
- [ ] 1.4 Verify lint and type check of `@thrashplay/wishem-construct-manager` pass, through `heavy.mjs`.
- [ ] 1.5 Add a changeset with a patch bump of `@thrashplay/wishem-construct-manager`, per `~/.claude/rules/changesets.md`.
