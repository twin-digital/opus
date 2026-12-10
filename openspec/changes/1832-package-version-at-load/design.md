# Design

## Context

See proposal.md "Why". `packagesForNewProcess` in `nodejs/wishem/scripts/src/packages.ts` compares the linked versions of a side with `atStart`, the result of `linkedVersions` at the fork of a process. For a name that `atStart` lacks, a `WeakMap` keyed by the `atStart` object holds the first version that a call saw. That first call sets the base.

The two callers:

- `construct-manager/src/launchers.ts` (product construct): `listen` calls `packagesForNewProcess` at each `scanned` message of the process. The base is set at each load. No change.
- `construct-manager/src/script-host/host.ts` (workbench): `missingPackages()` calls it. `attach.ts` `handleScan` calls `missingPackages()` only when `canRestart()` is true (no task runs, no fault). A scan while a task runs loads the package and sets no base.

## Goals / Non-Goals

**Goals:**

- The workbench host sets the base of a new name at each scan of its current process, whatever `canRestart()` gives.
- A new start record (a new process) has its own bases.

**Non-Goals:**

- A record in the child process at the load. The parent records when it handles the `scan` message. An install that ends between the load and that handling is not covered. The window is the load plus one IPC message. Issue #1832 asks for a record at each load or scan, so a record at the scan meets the issue.
- No change in `launchers.ts` or `attach.ts`. A new test of the callers in `launchers.ts` guards its record at each `scanned`.
- No attach-level test with a running task (`attach.restart.test.ts`). Test 2.1 tests D2 in the host.

## Decisions

### D1: A record function in the scripts package

Add `recordLinkedVersions(packages, atStart)`. It reads `linkedVersions(packages)` once. For each name that `atStart` lacks and that has no base for this `atStart` object, it sets the base to the current version. It never changes a base that exists. It returns the linked versions that it read.

`packagesForNewProcess` calls `recordLinkedVersions` first and compares with its result: the base of a name that `atStart` lacks, else `atStart[name]`. Its result for each current caller does not change.

Alternative: a mutable copy of `atStart` that the callers own. Rejected: each caller then keeps a second record, and the `WeakMap` already gives one base set for each start record.

### D2: The workbench host records at each scan

In `host.ts`, in the handler of a `scan` message of the current bridge, before the scan listeners run: when `current.readPaths` is defined, call `scriptPackages(options.folder)`. When it gives packages and `outsideLinks(packages.root)` is empty, call `recordLinkedVersions(packages, current.versions)`. These are the guards of `missingPackages()`. A scan of an earlier bridge records nothing (the handler returns before).

An error of the record (for example a folder that an install removes at that time) must not stop the scan. Catch it and record nothing for this scan; the next scan or `missingPackages()` records.

## Interfaces

Package `@thrashplay/wishem-scripts`, file `src/packages.ts`, exported from `./node` (`src/node.ts`):

```ts
/**
 * Sets the base version of each package that `<side>/node_modules` links and `atStart` lacks, at its first record
 * for the same `atStart` object. Gives the linked versions that it read.
 */
export declare const recordLinkedVersions: (
  packages: ScriptPackages,
  atStart: Readonly<Record<string, string>>,
) => Readonly<Record<string, string>>
```

## Rules of the tests

- Task 1 tests go in `scripts/src/packages.test.ts`, in `describe('packagesForNewProcess')`, with its `install` and `start` helpers and read paths with `all`.
- Task 2 test goes in `construct-manager/src/script-host/host.restart.test.ts` with `open(folder, { readPathsLimit: 1 })`, so that the slot check gives no name and only the version check can name `crc`.
- Task 2 test of the callers in `launchers.ts` goes in `construct-manager/src/launchers.restart.test.ts`, with its `open`, `install`, `save`, and `gate` helpers.
- Each new test fails before its fix. The implementer report shows the failing run. The test of the callers in `launchers.ts` (2.3) is the one exception: `launchers.ts` does not change, so this test passes before and after the fix.
- Tests 2.1 and 2.2 use `START_MS`, `WAIT_MS`, `RESTART_MS`, and `TEST_MS` of `host.restart.test.ts`. Each limit is at least 3 times the expected time. Each wait has its own limit below `TEST_MS`. The tests wait for the scan with `run.take`, and install `crc` 2.0.0 only after that scan listener fired (the hold point: D2 records before the listeners). No process stays after a test (the existing `afterEach`).
- Run the new tests of Task 2 5 times through `heavy.mjs`. Each run passes.

## Risks / Trade-offs

- [A scan reads `node_modules` more times] → At each scan the record calls `scriptPackages`, `outsideLinks` (a walk of the folders when no links are given), and `installedVersions`. At a scan where `canRestart()` is true, `missingPackages()` then does all reads a second time. The cost is probably small.
- [A base set at a scan that did not import the package] → When a later load imports a newer version, the workbench names a restart that is not necessary. A restart that is not necessary is safer than a restart that is missing.

## Package Impact

| Package                                | Published | Bump  | Why                                                                 |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------------------- |
| `@thrashplay/wishem-scripts`           | private   | patch | New export `recordLinkedVersions`; `packagesForNewProcess` uses it. |
| `@thrashplay/wishem-construct-manager` | private   | patch | The workbench host records versions at each scan.                   |
