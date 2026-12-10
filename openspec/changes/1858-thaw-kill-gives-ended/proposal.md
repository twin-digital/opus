---
issue: https://github.com/twin-digital/opus/issues/1858
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

The review of PR #1855 (issue #1774) found an open window. Open issue #1859 (the close of a construct process comes up to 60 s after a disconnect and a kill) is a different fault; this change does not depend on close. When the thaw step of a failed restart kills the earlier process (`killFor`), the `close` event of the process comes later. The thaw step can return before `close`: a `serving` message that was already in the queue resolves the wait, or a `failed` answer rejects it. Then `move()` reads `proc.ended`, which is still false, and the result of the restart has no `ended`. The earlier process is killed with `SIGKILL`, so the construct manager does not print `The earlier process ended.`, and the construct does not become `failed` from the restart.

## What Changes

- A call of `killFor` that sends `SIGKILL` makes `proc.ended` true at once, in the same way as a failed send (#1855).
- A new test gives a `serving` message to the earlier process directly after the kill of the thaw start limit, and expects `ended: true`.
- A new test gives a `failed` answer to `thaw` from the earlier process, and expects `ended: true`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/construct-manager`: the requirement "A failed restart of a product construct reports an earlier process that ended" gets a scenario for the kill of the thaw start limit, and a scenario for a `failed` answer to `thaw`.

## Impact

- `@thrashplay/wishem-construct-manager` (private): `src/launchers.ts` (`forkConstruct`), and a test in `src/launchers.restart.test.ts`.
- No new package, no new dependency, no change of the C4 levels, no change of an interface between packages.
