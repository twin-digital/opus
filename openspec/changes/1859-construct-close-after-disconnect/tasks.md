# Tasks

Task 2 needs Task 1.

Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The changesets follow `~/.claude/rules/changesets.md`.

## Task 1: childEnded finds the end of a child process after a disconnect

Read: "Context", D1, "Interfaces", "Examples", "The test guide", "Risks / Trade-offs"; spec wishem/workbench/construct-manager "A disconnect and a normal end", "The last output line before the end".

Files: `nodejs/wishem/construct-manager/src/child-ended.ts`, `nodejs/wishem/construct-manager/src/child-ended.test.ts`
Interfaces: produces `childEnded(child: ChildProcess): Promise<ChildEnd>` and `ChildEnd` (Task 2 uses both).

- [ ] 1.1 Write `child-ended.test.ts` as "The test guide" says: one test for each row of the probe table of "Context" (the code and the signal of each), and the test of the last output line. Add `child-ended.ts` with a stub that awaits only `close`. Verify that the three disconnect rows (rows 2, 3, and 4) fail on their 2000 ms limit with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/child-ended.test.ts`. Then change the stub to resolve at `exit` only, and verify that the test of the last output line fails with the same command.
- [ ] 1.2 Implement D1 in `child-ended.ts`. Verify that all tests of 1.1 pass 5 times with the same command.

## Task 2: The construct manager uses childEnded at its two forks

Read: D2, "The test guide", "Package Impact", "Other work and open bugs"; spec wishem/workbench/construct-manager "The construct manager finds the end of a product construct process after a disconnect".

Files: `nodejs/wishem/construct-manager/src/launchers.ts`, `nodejs/wishem/construct-manager/src/launchers.restart.test.ts`, `.changeset/1859-construct-close-after-disconnect.md`
Interfaces: consumes `childEnded` and `ChildEnd` of Task 1.

- [ ] 2.1 Add the test of "The test guide" to `launchers.restart.test.ts`, next to 'gives ended when the send of thaw fails'. Build the package first (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-construct-manager`), because the test forks the files in `dist/`. Verify that it fails on the limit of the close with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/launchers.restart.test.ts -t "<name of the new test>"`.
- [ ] 2.2 Implement D2 in `forkConstruct` and `checkProductScripts` of `launchers.ts`. Build again. Verify that the new test passes 5 times, and that 'gives ended when the send of thaw fails' and 'leaves no new process when the old process ends during a restart' pass, with the command of 2.1.
- [ ] 2.3 Verify that `src/launchers.test.ts`, `src/launchers.fork.test.ts`, and `src/launcher-reaper.test.ts` pass, one file for each command, with the command form of 2.1.
- [ ] 2.4 Add the changeset `1859-construct-close-after-disconnect` (`@thrashplay/wishem-construct-manager`, patch): "The construct manager finds the end of a construct process also after a disconnect of its IPC channel." Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager typecheck` and `lint` pass.
