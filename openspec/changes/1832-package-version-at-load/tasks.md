# Tasks

## Task 1: Record the base version of a new package

Read: design.md D1, "Interfaces", "Rules of the tests"; spec `wishem/workbench/workbench-scripts` "The base version of a package added after the start of the workbench scripts"

Files: `nodejs/wishem/scripts/src/packages.ts`, `nodejs/wishem/scripts/src/packages.test.ts`, `nodejs/wishem/scripts/src/node.ts`, `nodejs/wishem/scripts/README.md`
Interfaces: produces `recordLinkedVersions(packages, atStart)` from `@thrashplay/wishem-scripts/node`

- [ ] 1.1 Add a test: `install('crc', '1.0.0')`, `recordLinkedVersions`, `install('crc', '2.0.0')`, then `packagesForNewProcess` gives `['crc']`. Verify that it fails (the export is missing). Test 2.1 gives the failing run of the behavior.
- [ ] 1.2 Add a test: after a record of `crc` 1.0.0 with one `atStart` object, a new `atStart` object from `linkedVersions` with `crc` 2.0.0 installed gives `[]`, and a record with the new object does not change the base of the first object.
- [ ] 1.3 Implement `recordLinkedVersions` per D1, export it from `src/node.ts`, and make `packagesForNewProcess` call it. Verify that the tests of `packages.test.ts` pass (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-scripts test`).
- [ ] 1.4 In `nodejs/wishem/scripts/README.md`, add a list item for `recordLinkedVersions(packages, atStart)` after `linkedVersions`. Add to `packagesForNewProcess` the rule: for a name that `atStart` lacks, the base is the first record of the name for the same `atStart` object.
- [ ] 1.5 Verify lint and type check of `@thrashplay/wishem-scripts` pass.

## Task 2: The workbench host records at each scan

Read: design.md D2, "Goals / Non-Goals", "Rules of the tests"; spec `wishem/workbench/workbench-scripts` "The base version of a package added after the start of the workbench scripts"

Files: `nodejs/wishem/construct-manager/src/script-host/host.ts`, `nodejs/wishem/construct-manager/src/script-host/host.restart.test.ts`, `nodejs/wishem/construct-manager/src/launchers.restart.test.ts`, `nodejs/wishem/construct-manager/README.md`
Interfaces: consumes `recordLinkedVersions`

- [ ] 2.1 Add a test in `host.restart.test.ts`: `open(folder, { readPathsLimit: 1 })`, add `crc` 1.0.0 to the workbench, write a script change and wait for its scan with no call of `missingPackages()`, change `crc` to 2.0.0, then `host.missingPackages()` gives `['crc']`. Verify that it fails before the fix (it gives `[]`).
- [ ] 2.2 Add a test: after the restart of that host, `host.missingPackages()` gives `[]` (the new process has its own start record).
- [ ] 2.3 Add a test in `launchers.restart.test.ts`: `open({ readPathsLimit: 1 })`, an install adds `noise` 1.0.0, a task runs (`gate.arm('task')`), a save loads a script that imports `noise`, the task ends, an install changes `noise` to 2.0.0, a save follows, and `onRestartWanted` is called with `['noise']`. Verify that it passes (`launchers.ts` records at each `scanned` already).
- [ ] 2.4 Implement D2 in the `scan` handler of `host.ts`. Verify that the tests of `script-host/host.restart.test.ts`, `script-host/attach*.test.ts`, and `launchers.restart.test.ts` pass, through `heavy.mjs`. Run the new tests 5 times through `heavy.mjs`; each run passes.
- [ ] 2.5 In `nodejs/wishem/construct-manager/README.md`, after the `missingPackages()` paragraph of "The script host", add: "At each scan of the current process, the host records the linked versions (`recordLinkedVersions`)."
- [ ] 2.6 Verify lint and type check of `@thrashplay/wishem-construct-manager` pass.
- [ ] 2.7 Add a changeset with a patch bump of `@thrashplay/wishem-scripts` and `@thrashplay/wishem-construct-manager`, per `~/.claude/rules/changesets.md`.
