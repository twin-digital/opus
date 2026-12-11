---
issue: https://github.com/twin-digital/opus/issues/1832
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

The workbench script process can load a package that an install added after its start, and then keep the old version after a second install. The workbench records the base version of such a package only at a load where a restart is possible. When a task runs at the first load, the base is the version of the second install, and the workbench names no restart.

## What Changes

- The scripts package records the linked version of each package that the start record lacks, at each record call. The first record of a name is its base for that start record.
- The workbench host records the linked versions of its side at each scan of the current process, also when a task runs or the part `update` holds a fault.
- The product construct process is not changed: it records at each scan already.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/workbench-scripts`: a new requirement sets the base version of a package that was not linked at the start of the workbench script process.

## Impact

- `@thrashplay/wishem-scripts` (private): new export `recordLinkedVersions` in `scripts/src/packages.ts` and `./node`, listed in `scripts/README.md`.
- `@thrashplay/wishem-construct-manager` (private): `script-host/host.ts` records at each scan, told in `construct-manager/README.md`. A new test of the callers in `launchers.ts`.
- No new package, no new dependency, no change of the C4 levels.
- Closes #1877 as a duplicate (same finding T1-I1).
