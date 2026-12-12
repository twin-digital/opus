# Tasks

The implementer writes the tests first and shows the failing run in the report. All paths are in `nodejs/wishem/` unless the path says otherwise. Run heavy commands from the root of the worktree as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). Divide a job of more than 150 seconds, for example one test file for each command. Run no `test:ui` and no Playwright. A server that a test starts uses port 0. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Each task adds its changeset in `.changeset/` for the packages that it changes (`@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app`, minor, see design.md "Package Impact").

## Task 1: The stream gives the turns and the totals

Read: design.md "Context", D1, "Interfaces", "Tests and fixtures"; spec `wishem/agent/claude-adapter` "The adapter reads the stream", "The adapter reports the turns of the model", "The adapter reports the totals of the result line"; spec `wishem/agent/agent-subsystem` "The agent subsystem runs each wish through the adapter"

Files: `agent/src/adapters/claude-stream.ts`, `agent/src/adapters/claude-stream.test.ts`, `agent/src/adapters/claude.ts`, `agent/src/adapters/claude.test.ts`, `agent/src/adapters/types.ts`, `agent/src/runner/attach.ts` (only the filter of `tool` events), `agent/src/runner/attach.test.ts`, `agent/tests/claude-stream/turns.ndjson` (new), `agent/tests/claude-stream/usage-bad.ndjson` (new), `agent/README.md`
Interfaces: produces the `turn` and `usage` types of `StreamStep` and `AdapterEvent`.

- [ ] 1.1 Write the cases of design.md "Tests and fixtures" for `claude-stream.test.ts` and `claude.test.ts` with the two new recorded files, and one `attach.test.ts` case where a fake adapter sends `turn` and `usage` events and the tools of the entry hold only the `tool` names. Show the failing run.
- [ ] 1.2 Add the steps to `createClaudeStream` (D1), pass them in `createClaudeAdapter`, widen `AdapterEvent`, and make `handleWish` add only `tool` events to `used` and to the running reports. Keep each other step and each problem of the stream as now. Change the three assertions that list only tool steps: `claude.test.ts:371` and `claude-stream.test.ts:50` and `:60` compare the `tool` steps only (filter by `type === 'tool'`), and a new case in each file asserts the `turn` and `usage` steps of `success.ndjson` and `real-success.ndjson` (design.md "Tests and fixtures").
- [ ] 1.3 Describe the events of an adapter in `agent/README.md`.
- [ ] 1.4 Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-agent exec vitest run src/adapters src/runner/attach.test.ts`, and with the typecheck of `@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app` (it builds `tests/wish-box-agent.ts`).

## Task 2: The tool server times each call and each check

Read: design.md "Context", D2, "Interfaces", "Failure Modes", "Tests and fixtures", "Rules of the tests with real processes"; spec `wishem/agent/tool-server` "The tool server times each tool call", "The check time of a call counts each code check of the call"

Files: `agent/src/mcp.ts`, `agent/src/check/timed.ts` (new), `agent/src/check/timed.test.ts` (new), `agent/src/tools/types.ts`, `agent/src/sessions.ts`, `agent/src/tool-server.ts`, `agent/src/tool-server.times.test.ts` (new), `agent/src/sessions.test.ts`, `agent/src/index.ts`, `agent/README.md`
Interfaces: produces `CallRow`, `ToolContext.onCall`, `timedChecker`, `MAX_CALL_ROWS`, and `WishSession.calls()`.

- [ ] 2.1 Write `timed.test.ts` and `tool-server.times.test.ts` with the cases of design.md "Tests and fixtures" and each scenario of the two requirements. Show the failing run.
- [ ] 2.2 Add `timedChecker`, the timer of `register`, `onCall` in the context of `tool-server.ts`, and the rows of the open session with the cap and the count in `sessions.ts` (D2). Export the new names from `src/index.ts`.
- [ ] 2.3 Describe the call rows and `WishSession.calls()` in `agent/README.md`.
- [ ] 2.4 Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-agent exec vitest run src/check/timed.test.ts src/tool-server.times.test.ts src/sessions.test.ts src/tool-server.test.ts`, and with the typecheck and the lint of `@thrashplay/wishem-agent`.
- [ ] 2.5 Run `src/tool-server.times.test.ts` 5 times by the rules of design.md "Rules of the tests with real processes", and write the result lines in the report.

## Task 3: The time record of a wish and the totals on the entry

Read: design.md "Context", D3, D4, "Interfaces", "Data Model", "Sequence", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/agent/agent-subsystem` "The agent subsystem makes the time record of each wish", "The end report gives the time totals", "The terminal gets the time totals of each wish"; spec `wishem/agent/wish-list` "The entry holds the time totals of the wish", "A report sets the full state"

Files: `agent/src/runner/times.ts` (new), `agent/src/runner/times.test.ts` (new), `agent/src/runner/attach.ts`, `agent/src/runner/attach.test.ts`, `agent/src/wishes/wish-list.ts`, `agent/src/wishes/wish-list.test.ts`, `agent/src/index.ts`, `agent/README.md`
Interfaces: consumes `AdapterEvent` of Task 1 and `WishSession.calls()` of Task 2; produces `WishTimes`, `WishTimeTotals`, `TurnTime`, `CallTime`, `wishTimes`, `WishEntry.times`, `WishReport.times`, and `AgentOptions.onTimes`.

- [ ] 3.1 Write `times.test.ts`, the new cases of `attach.test.ts`, and the new cases of `wish-list.test.ts` (design.md "Tests and fixtures"). Show the failing run.
- [ ] 3.2 Add `wishTimes` (D3) and the record in `handleWish`: the start, the turn rows, the last `usage`, `session.calls()` before the close, the end report with `times`, the terminal line after the end line, and `onTimes` with its failure line.
- [ ] 3.3 Add `times` to `WishEntry`, `WishReport`, `parseWishReport` (the refusal of a form that is not correct), `setEntry`, `reportOf`, `wishKey`, and the `kept` entries (D4).
- [ ] 3.4 Describe the record, `onTimes`, and the meaning of each total (the model time is the time outside tool calls, `toolMs` is a sum) in `agent/README.md`.
- [ ] 3.5 Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-agent exec vitest run src/runner src/wishes`, then the full test of `@thrashplay/wishem-agent` in parts of at most 150 s, and its typecheck and lint.

## Task 4: The workbench keeps the time record files

Read: design.md "Context", D5, D8, "Examples", "Failure Modes", "Migration Plan", "The test guide", "Tests and fixtures", "Rules of the tests with real processes"; spec `wishem/workbench/start` "The start script keeps the time record of each wish", "A failed write of a time record does not stop the workbench"; spec `wishem/architecture/diagrams` "The entity diagram of the wish times", "The diagrams show the write of the wish times", "The description and the container table name the write of the wish times", "Each diagram is written by the render script"

Files: `workbench-app/scripts/wish-times.ts` (new), `workbench-app/src/wish-times.test.ts` (new), `workbench-app/scripts/start.ts`, `workbench-app/src/start.wish-times.test.ts` (new), `workbench-app/README.md` (new section "The time record of a wish" under "The agent subsystem"), `docs/architecture/render.mjs`, `docs/architecture/README.md`, `docs/architecture/entities-wish-times-light.svg` and `-dark.svg` (new), `docs/architecture/components-workbench-process-light.svg` and `-dark.svg`
Interfaces: consumes `WishTimes` and `AgentOptions.onTimes` of Task 3; produces `wishTimesWriter`, `MAX_WISH_TIME_FILES`, and the files `.wishem/wish-times/<wish>.json`.

- [ ] 4.1 Write `wish-times.test.ts` and `start.wish-times.test.ts` with the cases of design.md "Tests and fixtures" (step 3 of "The test guide"). Show the failing run.
- [ ] 4.2 Add `wishTimesWriter` (D5) and give it to `attachAgent` in `startWorkbench` with the model folder and the log of the start.
- [ ] 4.3 Add the section of the README of `workbench-app`. Change `render.mjs` and the architecture README (D8), run `node nodejs/wishem/docs/architecture/render.mjs`, and look at the rendered image of the two changed diagrams in each theme (the `diagrams` skill). Verify with `node nodejs/wishem/docs/architecture/render.mjs --check`.
- [ ] 4.4 Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/wish-times.test.ts src/start.wish-times.test.ts`, and with the typecheck and the lint of `@thrashplay/wishem-workbench-app`.
- [ ] 4.5 Run `src/start.wish-times.test.ts` 5 times by the rules of design.md "Rules of the tests with real processes" (measure the time, a limit for each wait, the workbench closed on a failure), and write the result lines in the report.

## Task 5: The bench case and the measurement note

Read: design.md "Context", D6, D7, "Interfaces", "Examples", "Failure Modes", "Risks / Trade-offs", "The test guide", "Tests and fixtures", "Rules of the tests with real processes"; spec `wishem/bench/wish-time-bench` (all)

Files: `workbench-app/src/bench/wish-fixture.ts` (new), `workbench-app/src/bench/wish-fixture.test.ts` (new), `workbench-app/scripts/bench-wish.ts` (new), `workbench-app/src/bench-wish.test.ts` (new), `workbench-app/package.json` (script `bench:wish`: `node scripts/bench-wish.ts`), `workbench-app/README.md` (new section "Measure the time of a wish"), `.gitignore` of `workbench-app` only when `.results/` is not ignored there, `docs/measurements/wish-time.md` (new), `docs/README.md` (the entry `measurements/`)
Interfaces: consumes `startWorkbench` of `start.ts`, `createScriptedAdapter` of `@thrashplay/wishem-agent`, and the files of Task 4; produces `wishFixture`, `writeFixture`, `fixtureCalls`, `handSaveText`, and the script `bench:wish`.

- [ ] 5.1 Write `wish-fixture.test.ts` and `bench-wish.test.ts` (design.md "Tests and fixtures"). Show the failing run.
- [ ] 5.2 Add the fixture and the case (D6): the replay, the read of the record file, the hand saves, the lines, the result file, the options, and the exit codes.
- [ ] 5.3 Add the section of the README. Check that `pnpm sync` does not remove the script `bench:wish` (run `pnpm sync` and `git diff workbench-app/package.json`).
- [ ] 5.4 Run steps 1 and 2 of design.md "The test guide" and record the output in the report. Write `docs/measurements/wish-time.md` with the numbers of step 1 run with `--runs 3` (D7), and add the entry `measurements/` to `docs/README.md` ("Files" and "What to read").
- [ ] 5.5 Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/bench`, then `... vitest run src/bench-wish.test.ts`, and with the typecheck and the lint of `@thrashplay/wishem-workbench-app`.
- [ ] 5.6 Run `src/bench-wish.test.ts` 5 times by the rules of design.md "Rules of the tests with real processes". Measure the time of the `--small` run and keep the limit at 3 times or more of it. Show that no child process, workbench, or `play` stays behind after a failure: break the case on purpose, run the test, and check the process list for the PIDs of the run. Write the result lines in the report.
