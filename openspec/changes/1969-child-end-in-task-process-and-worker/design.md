# Design

## Context

- `childEnded(child)` of `src/child-ended.ts` (from #1859, on `main`) resolves with `{ code, signal }` at the first of: the `close` event of the child, or its `exit` event plus the `close` event of each of `child.stdout` and `child.stderr` that is not `null`. Its tests are in `src/child-ended.test.ts`. The cause and the probe of Node.js 26.13.1 are in the archived change `openspec/changes/archive/2026-12-10-1859-construct-close-after-disconnect/design.md`, "Context": after a parent-side `child.disconnect()`, `exit` comes and `close` never comes.
- `src/task-process.ts`, `spawn()`: it forks with `stdio: ['ignore', 'pipe', 'pipe', 'ipc']` and reads `stdout` and `stderr` with `readline`. The `ended` promise resolves in `end(text)` at `target.once('close', (code, signal) => end(signal ?? String(code)))`. `end` fails each open task with `The task process ended (<text>).`, and sets `child` to `undefined` when `child === target`. `close()` kills `child` and awaits `ended`. `send()` sends only when `target.connected`.
- `src/script-host/worker.ts`: it forks with `stdio: ['ignore', 'inherit', 'inherit', 'ipc']`, so `child.stdout` and `child.stderr` are `null`. The `exit` promise resolves at `child.once('close')`: it sets `exited`, emits `{ kind: 'ended', code, signal }`, and at the message `close` the worker closes its port after `exit`.
- `src/script-host/worker.test.ts` mocks `fork` with a `FakeChild` (an `EventEmitter` with `pid`, `connected`, `send`, and `kill`). It has no `stdout` and no `stderr` member.

## Goals / Non-Goals

**Goals:**

- The `ended` promise of the task process and the `exit` promise of the bridge worker resolve after the end of the child, also after a parent-side `disconnect()`.
- The task process gives each output line to `onLine` before `ended` resolves.

**Non-Goals:**

- No call of `disconnect()` in production code.
- No change of `childEnded`, of `src/launchers.ts`, or of `src/reaper.ts`.
- No change of the other `close` waits of Wishem. See "Other work and open bugs".

## Decisions

### D1. The task process waits with `childEnded`

In `spawn()` of `src/task-process.ts`, replace `target.once('close', (code, signal) => { end(signal ?? String(code)) })` with `void childEnded(target).then(({ code, signal }) => { end(signal ?? String(code)) })`. Call `childEnded(target)` in the same synchronous run as the `fork()`, before the function returns, so that no event is lost. Keep the `error` handler, the `finished` guard, and each other line of `end`. The text of the error stays `The task process ended (<signal or code>).`.

### D2. The bridge worker waits with `childEnded`

In `src/script-host/worker.ts`, replace `child.once('close', (code, signal) => { ... })` in the `exit` promise with `void childEnded(child).then(({ code, signal }) => { exited = true; emit({ kind: 'ended', code, signal }); resolve() })`. Each other line stays. Import `childEnded` from `'../child-ended.js'`.

`FakeChild` of `worker.test.ts` gets `stdout = null` and `stderr = null`, as a real fork with `'inherit'` has. Without them, `childEnded` reads `undefined.closed` and gives an unhandled rejection.

Alternative: emit `ended` at `exit` only. Rejected: it does not keep the upper limit of `close`, and `childEnded` already holds that rule.

## Interfaces

No new interface. Both places consume the internal export of `construct-manager`:

```ts
// src/child-ended.ts (unchanged)
export interface ChildEnd {
  readonly code: number | null
  readonly signal: NodeJS.Signals | null
}
export const childEnded: (child: ChildProcess) => Promise<ChildEnd>
```

## Examples

```ts
const task = startTaskProcess({ folder, entry, execArgv: [], bytes, onLine })
const outcome = task.execute(request, new AbortController().signal, progress)
// the hold point: the entry sends the progress 'up' at the message run
child.disconnect() // child: the ChildProcess that the fork spy of the test got
await task.close() // ends in less than 1 s
await outcome // { error: 'The task process ended (SIGKILL).' }
```

## Package Impact

| Package                                | Published | Bump  | Why                                                                                                                                                          |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@thrashplay/wishem-construct-manager` | private   | patch | The task process finds the end of its child after a disconnect (Task 1). The bridge worker finds the end of the script process with no close event (Task 2). |

Two changesets for `construct-manager` (one for each change), and one changeset with a patch for each dependent of `construct-manager`, with the package list of `.changeset/` of #1859 (`renderer-godot`, `bench`, `pixi-page`, `docs-check`, `three-renderers`, `product-build`, `workbench`, `workbench-app`, `@thrashplay/wishem`, `agent`, `command`). The gate runner checks the list with `review-gate.mjs`.

## The test guide

The change has no step that a person does in the workbench: no production code calls `disconnect()`. Each step is an automated test.

1. `src/task-process.disconnect.test.ts` (Task 1, new file, real processes). Set up:
   - `vi.mock('node:child_process', ...)` keeps each real export and wraps `fork` with a spy that calls the real `fork` and pushes each `ChildProcess` to a hoisted list.
   - A folder from `copyTaskScripts()`, a request from `requestOf(folder, 'echo')`, and `startTaskProcess({ folder, entry, execArgv: [], bytes, onLine })` (copy `fakeBytes` or write a small byte service).
   - The entry (`HOLD_ENTRY`) keeps the process alive with `setInterval`, and at a message `run` sends `{ t: 'progress', task, message: 'up' }`. The progress `up` is the hold point. The disconnect comes only after it.
   - The `afterEach` kills with `SIGKILL` each captured child with no exit code and no signal code, bounds each `close()` with its own limit, and removes the folders. It never awaits a `close()` with no limit, because in the red run the close does not end.
   - Each wait has its own limit of 2000 ms with a clear message (copy `within` of `src/child-ended.test.ts`). The expected time is less than 500 ms. `untilNone(folder, 9000)` waits for no process. The test timeout is at least 30000 ms, above the sum of the limits.
   - Tests:
     - 'fails the open task and starts a new task process after a disconnect and a kill': after `up`, `child.disconnect()` and `child.kill('SIGKILL')`. The outcome is `{ error: 'The task process ended (SIGKILL).' }`. A second `execute` gives `up` again, and the spy list has 2 children with different `pid` values.
     - 'closes the task process after a disconnect': after `up`, `child.disconnect()`, then `task.close()` ends in the limit, the outcome is `{ error: 'The task process ended (SIGKILL).' }`, and `untilNone(folder, 9000)` gives `[]`.
     - 'gives the last output line before the end of the task': an entry that at `run` writes 300000 bytes to `stdout`, then the line `last`, then calls `process.exit(0)` in the callback of the write. At the outcome `{ error: 'The task process ended (0).' }`, the lines of `onLine` end with `last`.
   - Red proof: with `close`, the first two tests fail on their 2000 ms limit. The third passes with `close` too. Show it red with a temporary change of `end` to `exit` only, then restore.
2. `src/script-host/worker.test.ts` (Task 2, fake child). `FakeChild` gets `stdout = null` and `stderr = null`. New test 'sends ended and closes the port when the child exits with no close event': post `{ kind: 'close' }`, then `child.emit('exit', null, 'SIGKILL')` and no `close`. `sent` holds `{ kind: 'ended', code: null, signal: 'SIGKILL' }`, and `port1` gets its `close` event, each in a `vi.waitFor` with a timeout of 2000 ms. Red proof: with `close`, the test fails on the wait of `ended`. The existing tests that emit `close` still pass.
3. Run each new real-process test 5 times: 3 plain runs and 2 runs under `under-load.mjs` (see `docs/flow/briefs-and-reviews.md`). Build the package before the task process tests (`heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-construct-manager`), as `task-process.test.ts` needs `dist/`.

## Other work and open bugs

- Other `close` waits of child processes in Wishem: `product-build/src/build/load-check.ts`, `product-build/src/run/run-process.ts`, `product-build/src/run/godot.ts`, `workbench-app/scripts/start.ts`, `agent/src/adapters/claude.ts`, `workbench-archive/src/launcher/pnpm.ts`, and test supports. None of them calls `disconnect()`. Not in scope (R-006). Report only.
- No open `Bug` issue of `app:wishem` touches `src/task-process.ts` or `src/script-host/worker.ts` (checked on 2026-12-11).

## Risks / Trade-offs

- [A grandchild keeps `stdout` or `stderr` of the task process open] → `childEnded` waits for it, as `close` does. No change.
- [A spawn error] → `childEnded` resolves no later than `close`, so the result stays.
