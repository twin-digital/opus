# Tasks

## Task 1: Record the base version of a new package

Read: design.md D1, "Interfaces", "Rules of the tests"; spec `wishem/workbench/workbench-scripts` "The base version of a package added after the start of the workbench scripts"

Files: `nodejs/wishem/scripts/src/packages.ts`, `nodejs/wishem/scripts/src/packages.test.ts`, `nodejs/wishem/scripts/src/node.ts`
Interfaces: produces `recordLinkedVersions(packages, atStart)` from `@thrashplay/wishem-scripts/node`

- [ ] 1.1 Add a test: `install('crc', '1.0.0')`, `recordLinkedVersions`, `install('crc', '2.0.0')`, then `packagesForNewProcess` gives `['crc']`. Verify that it fails (the export is missing).
- [ ] 1.2 Add a test: after a record of `crc` 1.0.0 with one `atStart` object, a new `atStart` object from `linkedVersions` with `crc` 2.0.0 installed gives `[]`, and a record with the new object does not change the base of the first object.
- [ ] 1.3 Implement `recordLinkedVersions` per D1, export it from `src/node.ts`, and make `packagesForNewProcess` call it. Verify that the tests of `packages.test.ts` pass (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-scripts test`).
- [ ] 1.4 Verify lint and type check of `@thrashplay/wishem-scripts` pass.

## Task 2: The workbench host records at each scan

Read: design.md D2, "Rules of the tests"; spec `wishem/workbench/workbench-scripts` "The base version of a package added after the start of the workbench scripts"

Files: `nodejs/wishem/construct-manager/src/script-host/host.ts`, `nodejs/wishem/construct-manager/src/script-host/host.restart.test.ts`
Interfaces: consumes `recordLinkedVersions`

- [ ] 2.1 Add a test in `host.restart.test.ts`: `open(folder, { readPathsLimit: 1 })`, add `crc` 1.0.0 to the workbench, write a script change and wait for its scan with no call of `missingPackages()`, change `crc` to 2.0.0, then `host.missingPackages()` gives `['crc']`. Verify that it fails before the fix (it gives `[]`).
- [ ] 2.2 Add a test: after the restart of that host, `host.missingPackages()` gives `[]` (the new process has its own start record).
- [ ] 2.3 Implement D2 in the `scan` handler of `host.ts`. Verify that the tests of `script-host/host.restart.test.ts` and `script-host/attach*.test.ts` pass, through `heavy.mjs`.
- [ ] 2.4 Verify lint and type check of `@thrashplay/wishem-construct-manager` pass.
- [ ] 2.5 Add a changeset with a patch bump of `@thrashplay/wishem-scripts` and `@thrashplay/wishem-construct-manager`, per `~/.claude/rules/changesets.md`.
