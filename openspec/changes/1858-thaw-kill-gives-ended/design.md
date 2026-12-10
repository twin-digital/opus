# Design

## Context

See proposal.md "Why". In `nodejs/wishem/construct-manager/src/launchers.ts`, `forkConstruct` gives the process record `proc`:

- `finished` becomes true in the handler of the `close` event of the child.
- `failedSend` becomes true in `fail()`, which kills the child with `SIGKILL` (#1855).
- The getter `ended` gives `finished || failedSend`. Only `move()` reads it, in its `catch` block, after `thaw()`.
- `killFor(reason)` sets `endReason` and sends `SIGKILL` when `finished` is false. It does not set a flag.

`thaw()` starts a timer of `startMs` that calls `killFor`, sends `thaw`, and waits for `Promise.race([serving, closeRequested])`. `serving` is `waitFor(child, stopped, 'serving')`. It rejects when `stopped` resolves (after `close`) or on a `failed` message. The windows:

1. The timer kills the child. A `serving` message that was in the IPC queue arrives before `close`. `serving` resolves, `thaw()` returns, and `finished` is false.
2. The child answers `thaw` with `failed`. The `catch` block of `thaw()` calls `killFor`, and `thaw()` returns before `close`.

## Goals / Non-Goals

**Goals:**

- After each `killFor` that sends `SIGKILL`, `proc.ended` is true at once.
- A failed restart whose thaw step killed the earlier process gives `ended: true`, unless `close()` of the construct was called.

**Non-Goals:**

- No wait for the `close` event in `thaw()` or `move()`. Issue #1774 found a second window: `close` can come 60 s after a disconnect and a kill. A wait for `close` can then hold the restart. Open issue #1859 (close comes up to 60 s after a disconnect and a kill) stays open; this change does not touch it, and D1 does not depend on close.
- No change of the reason that `ended` of the construct gives. It stays the `endReason` of the first `killFor`.

## Decisions

### D1: A kill flag in `forkConstruct`

Add `let killed = false` next to `failedSend`. In `killFor`, set `killed = true` in the same branch that calls `child.kill('SIGKILL')` (only when `finished` is false). The getter `ended` gives `finished || failedSend || killed`. Change its comment to: `// True from the end of the process, and from a kill.`

Reason: a `SIGKILL` always ends the process, as the kill of `fail()` does. The other callers of `killFor` (the start limits and the answer limit) do not read `ended`, so their behavior does not change.

The early return in `restart()` (`proc.finished`) and the check `!proc.finished` before `thaw()` in `move()` stay on `finished`.

## Rules of the tests

- The two tests go in `construct-manager/src/launchers.restart.test.ts`, after the test "kills an old process that does not thaw in the start limit". Each test uses the same `open` options and holds (`startMs: START_MS`, `answerMs: 60_000`, a held port at `serve`, `SIGSTOP` of the earlier process at `thaw`).
- Test 1, "gives ended when the thaw start limit kills the old process before its close": at the `thaw` hold, the test also replaces `earlier.kill` with a function that calls the original `kill` and then, at once, `earlier.emit('message', { t: 'serving' })`. This makes window 1 of "Context" happen each time, with no fixed wait. Expect `{ ok: false, message: <contains EADDRINUSE>, ended: true }`, `old.ended` gives `The construct did not start again in 10 seconds.` (use `within`), and `untilNone(root, 9000)` gives `[]`.
- Test 2, "gives ended when the old process answers thaw with failed before its close": at the `thaw` hold, the test also replaces `earlier.send` with a function that calls the original `send` and, when the message has `t === 'thaw'`, at once calls `earlier.emit('message', { t: 'failed', message: 'thaw failed' })`. This makes window 2 of "Context" happen each time. Expect `{ ok: false, message: <contains EADDRINUSE>, ended: true }`, `old.ended` gives `thaw failed` (use `within`), and `untilNone(root, 9000)` gives `[]`.
- The terminal line `The earlier process ended.` and the `failed` state of the construct come from `result.ended`. The test "prints that the earlier process ended when it ends during a failed restart" of `construct-manager.restart.child.test.ts` covers that chain.
- Each `await` of a promise that can hang has its own limit (`within`).

## The test guide

The change has no test guide, because the window needs a hold point that only a test can give.
