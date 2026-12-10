# Design

## Context

See proposal.md, "Why", for the cause. The facts that the design uses:

- Node.js 26.13.1, `lib/internal/child_process.js`: `spawn()` adds 1 to `_closesNeeded` for the IPC channel. Only the end-of-file path of `channel.onread` calls `maybeClose()` for the channel. `child.disconnect()` calls `_disconnect()`, which closes the channel and does not call `maybeClose()`.
- Probe results (parent `fork()` with `stdio: ['ignore', 'pipe', 'pipe', 'ipc']`):

| Sequence                                               | `exit` | `close`                            |
| ------------------------------------------------------ | ------ | ---------------------------------- |
| `kill('SIGKILL')`, the child side closes the channel   | 304 ms | 305 ms                             |
| `disconnect()`, then `kill('SIGKILL')`                 | 304 ms | none in 90 s (`_closesGot` 3 of 4) |
| `disconnect()`, then the child calls `process.exit(0)` | 406 ms | none in 10 s                       |
| as row 2, with `stdio` `'ignore'` for 1 and 2          | yes    | none in 5 s (1 of 2)               |

- `src/launchers.ts` waits for `close` at two places: `forkConstruct` (the `closed` promise, which `kill()`, `stop`, and `close()` of a construct await) and `checkProductScripts` (its `finally` awaits `closed`).
- Each of the two places reads `stdout` and `stderr` with `readline`, and the terminal gets each line.

## Goals / Non-Goals

**Goals:**

- The `closed` promise of `forkConstruct` and of `checkProductScripts` resolves after the end of the process, also after a parent-side `disconnect()`.
- The terminal gets each output line of the process before `closed` resolves.

**Non-Goals:**

- No change of `src/task-process.ts`, `src/script-host/worker.ts`, or `src/reaper.ts`. They do not call `disconnect()` either. See "Other work and open bugs".
- No report to the Node.js project.
- No new public API: the helper is internal to `construct-manager`.

## Decisions

### D1. `childEnded` resolves at `exit` plus the end of the output streams

A new module `src/child-ended.ts` exports `childEnded(child)`. Call it at once after `fork()`, before any event can come.

It resolves with `{ code, signal }` at the first of these two events:

1. The `close` event of the child (its arguments give `code` and `signal`).
2. The `exit` event of the child, and the `close` event of each of `child.stdout` and `child.stderr` that is not `null`. `code` and `signal` come from `exit`.

Item 2 is the meaning of `close` without the IPC channel. A stream gets `close` after `end`, and `readline` gives the last line at `end`. So each line comes before the promise resolves.

Item 1 keeps the result of the earlier code as the upper limit: `childEnded` never resolves later than `close`.

Alternative: wait for `exit` only. Rejected: `exit` can come before the last output lines, and the terminal then loses them.

Alternative: call `maybeClose` or read `_closesGot`. Rejected: these are internal to Node.js.

Alternative: forbid `disconnect()` with a lint rule or a grep test. Rejected: it does not help a test hook that gets the `ChildProcess`, and it does not fix the wait.

### D2. `launchers.ts` uses `childEnded` at its two forks

In `forkConstruct`, `closed` becomes `childEnded(child).then(({ code, signal }) => { finished = true; return endReason ?? exitText(code, signal) })`. In `checkProductScripts`, `closed` becomes `childEnded(child).then(({ code, signal }) => exitText(code, signal))`. Each other use of `closed`, `finished`, and `stopped` stays.

## Interfaces

Package `@thrashplay/wishem-construct-manager`, internal (not in `src/index.ts`, `src/node.ts`, or `exports`):

```ts
// src/child-ended.ts
import type { ChildProcess } from 'node:child_process'

export interface ChildEnd {
  readonly code: number | null
  readonly signal: NodeJS.Signals | null
}

/**
 * Resolves when the child process ended and its stdout and stderr closed, or at its `close` event.
 */
export const childEnded: (child: ChildProcess) => Promise<ChildEnd>
```

## Examples

```ts
const child = fork(PROCESS_FILE, [], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'], serialization: 'json' })
const ended = childEnded(child)
child.disconnect()
child.kill('SIGKILL')
await ended // { code: null, signal: 'SIGKILL' }, about 300 ms later
```

## Package Impact

| Package                                | Published | Bump  | Why                                                                      |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------------------------ |
| `@thrashplay/wishem-construct-manager` | private   | patch | `closed` of a construct process resolves after a parent-side disconnect. |

No dependent changes behavior: no production code calls `disconnect()`.

## The test guide

- `src/child-ended.test.ts` (Task 1) forks a small child with `process.execPath` and `-e` code, with `stdio: ['ignore', 'pipe', 'pipe', 'ipc']`. One test for each row of the probe table of "Context", plus "The last output line before the end": the child writes `last` with no wait and exits; a `readline` reader of `stdout` has `last` when `childEnded` resolves. Each wait has its own limit (2000 ms) with a clear message, so that a missing end fails fast and does not wait for the test timeout.
- Red proof of Task 1: a stub `childEnded` that awaits only `close` fails the two disconnect tests on their limit.
- `src/launchers.restart.test.ts` (Task 2): a new test next to 'gives ended when the send of thaw fails'. At the point `thaw`, `holdRestart` calls `earlier.disconnect()` and then `earlier.kill('SIGKILL')`. It expects `ended: true` in the result, `within(old.close(), 'the close', 5000)` to resolve, and `untilNone(root, 9000)` to give `[]`. Red proof: with `closed` on `close` as before, the close waits past its limit.
- Run one test of the restart file with `-t`. The full file runs longer than 120 s.

## Other work and open bugs

- `src/task-process.ts` (fork with piped stdio and IPC) and `src/script-host/worker.ts` (fork with IPC) also wait for `close`. They have the same exposure if code calls `disconnect()` on their child. Not in scope (R-006); report only.
- `nodejs/wishem/agent/tests/fake-claude.mjs` calls `child.disconnect()` on its child. It does not wait for `close`, so it is not affected.
- The Node.js behavior is possibly an upstream bug. A report to Node.js is not in scope.
- Open window 1 of the review of #1774 (the start limit of `thaw` kills the earlier process, and `move()` can read `finished` as `false`) is a separate issue.

## Risks / Trade-offs

- [A grandchild keeps `stdout` or `stderr` open after the process ends] → `childEnded` waits for it, as `close` does. The reaper of each grandchild kills it at most about 500 ms after its parent ends. No change from the current wait.
- [A spawn error gives `error`] → item 1 of D1 keeps the current result: `childEnded` resolves no later than `close`. Task 1 does not test this path, because `fork()` of `process.execPath` does not fail to spawn.
