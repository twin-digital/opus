---
issue: https://github.com/twin-digital/opus/issues/2651
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

Some unit tests of six Wishem packages wait in real time until a fixed product limit ends (2 to 8 seconds for each test). This is part B of the outline of #2427 (source issue #2207). The tests are slow, and the waits do not add checks.

## What Changes

- `construct-manager`: the child-process launcher, `checkProductScripts`, and `startScriptHost` get the option `limitTimer`. All the time-limit timers of these functions use it. A test gives a timer that it controls. The test fires a limit at its hold point, and it reads the milliseconds that the code gave to each timer. Four tests use it in place of a real wait. Each default limit that such a test reaches is checked by the milliseconds that the code gives to the timer.
- `product-build`: `run.mjs` reads `WISHEM_TEST_GODOT_KILL_MS`, the wait before `SIGKILL` to the Godot application, which only a test sets. One test of `run.mjs` uses a short wait. The test of the default wait of `startGodot` stays.
- `browser-server` and `trial-game`: two tests use the existing options with shorter limits.
- `agent` and `workbench-archive`: no change. The design gives the reason to keep each slow limit test.
- Each test that keeps a real wait for a limit is in the catalog of the design, with its time and its reason.

No product behavior and no default limit changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The new option and the new variable are only for tests. No requirement changes, so the change sets `skip_specs: true`.

## Impact

- `nodejs/wishem/construct-manager`: `src/launchers.ts`, `src/script-host/host.ts`, a new `src/limit-timer.ts`, a test support file, four tests, the README.
- `nodejs/wishem/product-build`: `src/run/main.ts`, `src/run/main.godot.test.ts`, `src/run/main.usage.test.ts`, the README.
- `nodejs/wishem/browser-server`: `src/idle-watcher.test.ts`.
- `nodejs/wishem/trial-game`: `src/trial-pin.runner.test.ts`.
- The comment with the times before and after goes on #2651. #2207 is closed only when its done-when list is complete.
