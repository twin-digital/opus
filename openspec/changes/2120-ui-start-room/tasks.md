# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder, calls `docker`, or calls GitHub. Run no `test:ui` and no Playwright. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`) or `/workspace/.agent/wishem/tools/`. The empty changeset `.changeset/2120-00-plan.md` of the plan commit covers the change (no package).

## Task 1: The room check and the limits

Read: design.md "Context", D1, D2, D5, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/flow/ui-room` "The room check counts the Playwright containers", "The room check reads the memory of the Docker host", "The room check refuses when Docker does not answer", "The command gives one line and an exit code"

Files: `ui-room.mjs` (new), `ui-room.test.mjs` (new), `limits.mjs`, `limits.test.mjs`, `gates.mjs`, `control.test.mjs`, `nodejs/wishem/docs/autonomous-flow.md` ("Caps for the smaller host", "The measure of memory"), `nodejs/wishem/docs/flow/limits.md`, `nodejs/wishem/docs/flow/sublead.md`, `nodejs/wishem/docs/flow/concierge.md` (line of the readers of `limits.json`), `nodejs/wishem/docs/flow/scripts.md` (new section "ui-room.mjs")
Interfaces: produces `uiRoom`, `checkRoom`, `browserContainer`, `PREFIX`, `ROOM_EXIT` of `ui-room.mjs`; `DEFAULT_LIMITS.caps.uiRuns` 4 and `DEFAULT_LIMITS.stops.dockerMemPct` 75.

- [ ] 1.1 Write `ui-room.test.mjs` with the `uiRoom`, `browserContainer`, and CLI cases of design.md "Tests and fixtures" (the CLI with a fixture state folder and a fake `docker` on `PATH`). Change `limits.test.mjs` and `control.test.mjs` for the new defaults, the new `FLOW_NUMBERS` entry, and the new line `ui-runs` (D2). Show the failing run.
- [ ] 1.2 Add `ui-room.mjs` (D1). Change `limits.mjs` (defaults, `FLOW_NUMBERS`, header comment) and the line `ui-runs` of `gates.mjs` (D2).
- [ ] 1.3 Change the docs of D5 that name the cap and the limit: `autonomous-flow.md` "Caps for the smaller host" (the text must match the pattern of `stops.dockerMemPct`; replace "No script applies it." and add `ui-room.mjs` to the readers of `limits.json`, line 98) and "The measure of memory"; `flow/limits.md` line 5; `flow/sublead.md` line 52; `flow/concierge.md` line 85; the new section "ui-room.mjs" of `flow/scripts.md` (usage, lines, exit codes, inputs) before "The scripts".
- [ ] 1.4 Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/ui-room.test.mjs nodejs/wishem/docs/flow-scripts/limits.test.mjs nodejs/wishem/docs/flow-scripts/control.test.mjs nodejs/wishem/docs/flow-scripts/gates.test.mjs nodejs/wishem/docs/flow-scripts/lead-card.test.mjs`. Run the new test file 5 times in one `heavy.mjs` call.

## Task 2: The UI gate waits for room

Read: design.md "Context", D1, D3, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/flow/ui-room` "The UI gate waits for room before each UI part", "A refusal of the UI gate counts as a try with no slot"

Files: `check-change.mjs`, `check-change.test.mjs`, `nodejs/wishem/docs/flow/scripts.md` ("check-change.mjs")
Interfaces: consumes `checkRoom` and `browserContainer` of Task 1; produces the optional `io.uiRoom({ own })` and `io.sleep(ms)` of `check-change.mjs`, and the line `CHECK ui-room: <reasons>`.

- [ ] 2.1 Write the `check-change.test.mjs` cases of design.md "Tests and fixtures" with a fake `io.uiRoom` and `io.sleep`, and show the failing run.
- [ ] 2.2 Change `check-change.mjs` (D3): `ROOM_WAIT_MS`, the check in the try loop, `uiRoom: checkRoom` and `sleep` in the real `io`, and `removeBrowser` with `browserContainer`. Keep each other behavior of the loop.
- [ ] 2.3 In `scripts.md` "check-change.mjs", describe the room wait of UI parts: the line, the wait of 60 seconds, a refusal counts as a try with no slot.
- [ ] 2.4 Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/check-change.test.mjs`. Run it 5 times in one `heavy.mjs` call.

## Task 3: The sweep starts only with room

Read: design.md "Context", D4, D5, "Interfaces", "Examples", "Tests and fixtures", "Migration Plan"; spec `wishem/flow/ui-sweep` "The sweep starts only with room"

Files: `ui-sweep.mjs`, `ui-sweep.test.mjs`, `nodejs/wishem/docs/flow/scripts.md` ("ui-sweep.mjs"), `nodejs/wishem/docs/flow/concierge.md` ("The due item ui-sweep"), `nodejs/wishem/docs/autonomous-flow.md` ("The UI sweep")
Interfaces: consumes `checkRoom` of Task 1; produces the `io.uiRoom()` of `ui-sweep.mjs` and the exit code 75 of `start`.

- [ ] 3.1 Write the `ui-sweep.test.mjs` cases of design.md "Tests and fixtures", and show the failing run.
- [ ] 3.2 Change `startRun` and the real `io` of `ui-sweep.mjs`, and the exit codes of its header comment (D4).
- [ ] 3.3 Change the docs of D4 and D5: the due text of `flow/concierge.md` "The due item ui-sweep"; the items **The start** and **The slot** of `autonomous-flow.md` "The UI sweep"; the exit code 75 of `start` in `flow/scripts.md` "ui-sweep.mjs".
- [ ] 3.4 Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/ui-sweep.test.mjs nodejs/wishem/docs/flow-scripts/lead-card.test.mjs`. Run `ui-sweep.test.mjs` 5 times in one `heavy.mjs` call.

## Workflow follow-up

- After the merge: the lead agent asks the concierge to write `control/due/ui-sweep.md` with the new text of `flow/concierge.md` (design.md "Migration Plan").
