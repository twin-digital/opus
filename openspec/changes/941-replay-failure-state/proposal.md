---
issue: https://github.com/twin-digital/opus/issues/941
milestone: https://github.com/twin-digital/opus/milestone/11
---

# Proposal

## Why

The final review of #845 found two faults in the state of the update subsystem after a failure of the workbench script process (#941). Item 1 is on `main`: when the script process fails during the replay of a rewind, the update proxy replaces the kept answer of the first run with a fault part. A later rewind while the process is down then gives the fault part in place of the writes of the first run, and the storage can write that state to `state.json`. Item 2 (a refused `update/reload` replaces a good last load) is already fixed on `main` by #1070.

## What Changes

- The update proxy of the workbench construct keeps the answer of the first run of an input when a later call for that input fails. A failed call gives the kept answer of the input, when the proxy has one. The proxy still goes down and reports the failure one time.
- A unit test and a test with a real script process show the fault on `main` and the fix.
- No change for item 2. The design records how `main` was checked, and the pull request closes #941.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/workbench-scripts`: the requirement "A rewind after a failure of the script process gives the kept answers" gets the scenario "A failure during the replay of a rewind". The text of the requirement does not change: "so that a rewind gives the state of the first run at its target". The code does not obey it.

## Impact

- `@thrashplay/wishem-construct-manager` (private): `src/script-host/proxy.ts` and its tests. Patch.
- The private packages that depend on it get a patch. See "Package Impact" of the design.
- No change to the protocol of the script process, to a public API, or to the architecture document.
