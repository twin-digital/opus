---
issue: https://github.com/twin-digital/opus/issues/2120
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

The owner set the cap `caps.uiRuns` to 4 UI runs at one time, but no script applies it. On 2026-12-12 from 03:55Z to 04:16Z, 9 to 12 Playwright containers ran on the Docker host (3.9 GB). Its memory was near 100 %, and UI parts of that time had timeouts (concierge mail c600).

## What Changes

- A new script `ui-room.mjs` decides if a UI run can start. It counts the running `wishem-playwright-*` containers (`docker ps`), and reads the newest row of `<state>/docker-host.csv`. It refuses a start when the count is `caps.uiRuns` or more, when `mem_pct` is above `stops.dockerMemPct`, when the newest row is older than `stops.maxLogAgeMinutes`, or when `docker ps` fails. The command `ui-room.mjs check` ends with exit code 0 or 75.
- `limits.mjs`: the default of `caps.uiRuns` is 4, and the new stop `stops.dockerMemPct` has the default 75. `control.mjs gates` names the script in the line `ui-runs`.
- `check-change.mjs` (the UI gate) asks `ui-room.mjs` before each try of a UI part. Its own browser container does not count. A refusal prints one `CHECK ui-room:` line and waits 60 seconds before the next try.
- `ui-sweep.mjs start` asks `ui-room.mjs` before it starts a run. A refusal prints `UI-SWEEP no room: <reason>`, starts no run, and ends with exit code 75. The lead agent then does not run `due.mjs done ui-sweep`.
- The flow documents give the cap of 4, the stop of 75, and the two callers.

## Capabilities

### New Capabilities

- `wishem/flow/ui-room`: the check of the Docker host before each UI start, and its two callers.

### Modified Capabilities

- `wishem/flow/ui-sweep`: `start` refuses with exit code 75 when the room check refuses, and the due item runs `due.mjs done ui-sweep` only after exit code 0.

## Impact

- Code: `nodejs/wishem/docs/flow-scripts/` (new `ui-room.mjs` and its test; `limits.mjs`, `gates.mjs`, `check-change.mjs`, `ui-sweep.mjs`, and their tests).
- Docs: `nodejs/wishem/docs/autonomous-flow.md`, `flow/scripts.md`, `flow/limits.md`, `flow/concierge.md`.
- State folder: the due file `control/due/ui-sweep.md` gets the new text of `flow/concierge.md` (the concierge writes it after the merge). The script reads `docker-host.csv`, which `tools/docker-host-log.mjs` writes (outside the repository).
- No package: `docs/flow-scripts/` is in no package. The changeset is empty.
