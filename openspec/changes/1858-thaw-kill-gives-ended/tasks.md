# Tasks

## Task 1: A kill of the thaw start limit gives ended

Read: design.md "Context", D1, "Rules of the tests"; spec `wishem/workbench/construct-manager` "A failed restart of a product construct reports an earlier process that ended"

Files: `nodejs/wishem/construct-manager/src/launchers.ts`, `nodejs/wishem/construct-manager/src/launchers.restart.test.ts`, `.changeset/fix-1858-thaw-kill-ended.md`

- [ ] 1.1 Add the test of "Rules of the tests" (name: "gives ended when the thaw start limit kills the old process before its close"). Run it alone through `heavy.mjs` (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/launchers.restart.test.ts -t "thaw start limit kills"`). Verify that it fails because the result has no `ended`.
- [ ] 1.2 Implement D1 in `forkConstruct`. Verify that the new test passes, and run it 5 times; each run passes.
- [ ] 1.3 Run the tests "kills an old process that does not thaw in the start limit", "gives ended when the send of thaw fails", and "thaws the old process when it does not freeze in the start limit" through `heavy.mjs`. Verify that they pass.
- [ ] 1.4 Verify lint and type check of `@thrashplay/wishem-construct-manager` pass, through `heavy.mjs`.
- [ ] 1.5 Add a changeset with a patch bump of `@thrashplay/wishem-construct-manager`, per `~/.claude/rules/changesets.md`.
