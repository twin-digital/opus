# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, test, and bench command with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, only for the packages of the task, with a turbo filter. Use no port from 4771 to 4773, and no fixed port for a test server (`docs/flow/ports.md`). Put temporary files in a folder of `mktemp -d`. Commit and push with `--no-verify`. No file or text of a game of the owner goes into a fixture.

Each test with real processes or a browser follows the margin rule: each limit is at least 3 times the expected time, each wait has its own limit below the test timeout, and the test kills each process that it started, on a pass and on a failure. The implementer runs each new or changed test of this kind 5 times (3 plain runs, and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <command for the one file>`) and gives the result line of each run in the report.

Order: Task 1, then Task 2 and Task 3, then Task 4, then Task 5, Task 7, and Task 8, then Task 6, then Task 9.

## Task 1: The key smooth of a number field

Read: design.md "Context", D1, "Interfaces", "Data Model", "Tests and fixtures"; spec `wishem/core/model` "A number field can be smooth", "The key smooth is correct only on a number field"; spec `wishem/core/store` "A change of the key smooth keeps the values"

Files: `core/src/model.ts`, `core/src/validate-model.ts`, `core/src/validate-model.test.ts`, `core/src/store.test.ts`, `core/README.md` (where it names `accept`), `docs/glossary.md` (the term **Field**), `docs/architecture/README.md` (the keys of `FieldDefinition`), `.changeset/1556-01-core-smooth.md`
Interfaces: produces `FieldDefinition.smooth` (Task 2, Task 3, Task 5, and the fixtures use it).

- [x] 1.1 Write the tests of each scenario of the requirements of the Read line first. Show the failing run.
- [x] 1.2 Add `smooth` to `FieldDefinition` and read it in `validateModel` with the two problem texts of D1. The validated field holds `smooth: true` only for `true`.
- [x] 1.3 Prove with `store.test.ts` that `replace-definitions` keeps the values and that `add-field` refuses `smooth` on a `string` field. Change no code of `store.ts` unless a test fails; report it if one does.
- [x] 1.4 Update the README of `core`, the glossary, and the list of the keys of `FieldDefinition` in `docs/architecture/README.md` (add `smooth`). Add the changeset (minor of `@thrashplay/wishem-core`). Run build, typecheck, lint, and test of `@thrashplay/wishem-core`.

## Task 2: The agent tools and the guide

Read: design.md D1, D2, "Tests and fixtures"; spec `wishem/agent/tool-server` "The agent can make a smooth field"; spec `wishem/agent/guide` "The guide gives the key smooth", "The guide says what a view gets for a smooth field"

Files: `agent/src/tools/schemas.ts`, `agent/src/tools/definitions.ts`, the test file of the definition tools in `agent/src/tools/`, `agent/guide/model-contract.md`, `agent/guide/view-api.md`, `.changeset/1556-02-agent-tools-smooth.md`, `.changeset/1556-02-agent-guide-smooth.md`
Interfaces: consumes `FieldDefinition.smooth` of Task 1.

- [x] 2.1 Write the tests of the three scenarios of "The agent can make a smooth field" first, next to the tests of `accept`. Show the failing run.
- [x] 2.2 Add `smooth` to `newFieldShape` with the description of D2, and copy it in `toField`.
- [x] 2.3 Write the paragraph of `model-contract.md` and of `view-api.md` (D2). Each code example passes the check of the guide.
- [x] 2.4 Add the two changesets of `@thrashplay/wishem-agent`: the agent tools take `smooth` (minor), and the guide gives the key `smooth` (patch). Run build, typecheck, lint, and test of `@thrashplay/wishem-agent`.

## Task 3: The blends and the frame source

Read: design.md D3, D4, "Interfaces", "Data Model", "The flow of one tick", "Tests and fixtures"; spec `wishem/renderer-html/renderer` "The renderer draws a smooth value between two ticks", "A blend moves the value in the time of its length", "A smooth value jumps when the new state is not the next tick", "The next tick keeps the blend of a value that does not change", "The renderer asks for a frame only while a value moves", "A page can give the frame source"

Files: `renderer-react/src/frames.ts`, `renderer-react/src/frames.test.ts`, `renderer-react/src/motion.ts`, `renderer-react/src/motion.test.ts`, `renderer-react/src/index.ts`, `renderer-react/src/index.test.ts`
Interfaces: consumes `FieldDefinition.smooth`. Produces `FrameSource`, `browserFrames`, `timePointOf`, `nextMotion`, `valueAt`, and `createMotionStore` (Task 4 uses them).

- [x] 3.1 Write `motion.test.ts` first, with fixed times, for each scenario of the requirements of the blend and of the jump (half of a tick, the end, a late tick, a field that jumps, a step back with a restored value that differs from the drawn value and from the value before, a write while paused, a write of a different component, a stop and a start, no part `time`, a component that is new, a value that was not a number, a time `t` before `start` that gives `from`). Write the tests of `createMotionStore` with a fake port and a fake frame source: one request while a blend runs, no request with no blend, a cancel at `close`. Show the failing run.
- [x] 3.2 Write `frames.ts` (`browserFrames`) and `motion.ts` (D3, D4). `motion.ts` reads the part `time` as data and imports no `@thrashplay/wishem-clock`.
- [x] 3.3 Export `FrameSource` and `browserFrames` from `src/index.ts`, and update `index.test.ts`. Run typecheck, lint, and test of `@thrashplay/wishem-renderer-react`.

## Task 4: The renderer draws between two ticks

Read: design.md "Context", D3, D4, D5, "Interfaces", "The flow of one tick", "Tests and fixtures", "Where this change meets #676"; spec `wishem/renderer-html/renderer` "The picture follows the part store", "A new draw calls only the changed views", "The renderer draws a smooth value between two ticks", "A blend moves the value in the time of its length", "A smooth value jumps when the new state is not the next tick", "The next tick keeps the blend of a value that does not change", "The renderer asks for a frame only while a value moves", "A page can give the frame source", "A view with the same props is not called again", "The renderer does not attach or close a port"

Files: `renderer-react/src/Renderer.tsx`, `renderer-react/src/Renderer.motion.test.tsx`, `renderer-react/src/Renderer.test.tsx`, `renderer-react/README.md`, `docs/architecture/README.md` (the steps 6 and 7 of the path to a new picture), `docs/concepts.md` ("The game loop": the row `Render`, the list "Not built", and the section "Decision: interpolation in a renderer"), `.changeset/1556-03-renderer-motion.md`, `.changeset/1556-04-renderer-memo.md`, `.changeset/1556-08-dependents.md`
Interfaces: consumes Task 3. Produces the prop `frames` of `Renderer` (Task 5 uses it).

- [x] 4.1 Write `Renderer.motion.test.tsx` first: a direct hub with a time subsystem of the test (id `time`, part `{ now, ticks, running }`, input `time/advance`), a wrapper of `createStore` with the id `store` that also applies `time/advance` and sets `x` (so that the part `time` and the part `store` change in one `applied` event), and a fake frame source. Cover each scenario of the requirements of the Read line. Add the case "pause, wait, Step": the tick commit gives the value from before the tick. Add the scenarios of "A view with the same props is not called again" and the new scenario of "The picture follows the part store" and of "A new draw calls only the changed views" to `Renderer.test.tsx`. Show the failing run.
- [x] 4.2 Change `Renderer` (D4, D5): the motion store for each port, views, and frame source; `ViewHost` in `memo` with the compare of D5; a `ViewHost` with a blend reads the frame time. Each test of `renderer-react` that exists still passes. No `port.listeners()` count of `Renderer.test.tsx` changes (D4). The expected counts are: "reads the new port, removes its listener from the old port, and ignores the old port" 2, then 0 (old) and 2 (new); "leaves no listener and keeps the port open after the renderer is removed" 2, then 0; "lets two renderers on one port draw, and each removes only its own listener" 4, 2, then 0; "has one listener for each part that it reads after the mount in StrictMode" 2.
- [x] 4.3 Break checks: draw the value of the model at once (the blend tests fail), and start a blend at a rewind (the step-back test fails). Report each failing line, and restore the code.
- [x] 4.4 Update the README (`Renderer` draws a smooth value between two ticks; the prop `frames`; a view with the same props is not called again; the line "draws again only when" changes). Update the steps 6 and 7 of `docs/architecture/README.md`: the `Renderer` also reads the part `time`, blends a smooth value, and asks the browser for frames. Update `docs/concepts.md`: the row `Render` is built for the React renderer (#1556), "Not built" says that the PixiJS and Godot renderers draw no frame between two ticks, and the decision says that the key `smooth` is the fact of the model. Run `node nodejs/wishem/docs/architecture/render.mjs --check`: it passes with no change of a diagram.
- [x] 4.5 Add the two changesets of the renderer (minor of `@thrashplay/wishem-renderer-react` each). Add `.changeset/1556-08-dependents.md`: a patch of each dependent of `core` and `renderer-react` that has no changeset of its own (the packages of the folders `clock`, `command`, `construct-manager`, `docs-check`, `host-nodejs`, `pixi-page`, `renderer-godot`, `renderer-pixi`, `sample-product`, `scripts`, `three-renderers`, `ui`, `update`, `workbench`, and `workbench-archive`). Run build, typecheck, lint, and test of `...@thrashplay/wishem-renderer-react` (the package and its dependents). Run `test:ui` of `@thrashplay/wishem-bench` and `@thrashplay/wishem-three-renderers`, and the Playwright projects `run`, `tasks`, `stage-send`, and `refs-play` of `@thrashplay/wishem-workbench-app`. CI runs the other UI tests.

## Task 5: The bench measures the frame commit and the motion

Read: design.md "Context", D6, "Interfaces", "Tests and fixtures"; spec `wishem/bench/full-size-model` "The position of a mover is smooth"; spec `wishem/bench/tick-frame-bench` "The frame time is the time from a link message to the end of the commit", "The page measures two kinds of commits", "The page measures the motion between two frames", "The frame case has two modes"

Files: `bench/src/full-size.ts`, `bench/src/full-size.test.ts`, `bench/src/construct.ts`, `bench/src/views/Mover.tsx`, `bench/src/views/Mover.view.json`, `bench/src/views/Mover.test.tsx`, `bench/src/page/stamp-socket.ts` and its test, `bench/src/page/check-commit.ts` and its test, `bench/src/page/BenchPage.tsx`, `bench/src/page/main.tsx`, `bench/src/frame-case.ts`, `bench/src/frame-case.test.ts`, `bench/src/results.ts`, `bench/scripts/bench.ts` (the line of a frame case), `bench/tests/frame-case.ui.test.ts`, `bench/README.md` (the model, the frame case, and the result file)
Interfaces: consumes the prop `frames` and `browserFrames` of Task 4. Produces `samples.second` and `motion` of a frame result (Task 6 uses them).

- [x] 5.1 Write the unit tests first: the definitions of the movers, the check of a commit with `frame`, the stamp with `frame`, `frameCommitSamples` and `motionSamples` with a window (an entry before the first tick, in the window, and after the last tick), and a result file of a tick case with `motion: []`. Show the failing run.
- [x] 5.2 Write the code of D6. The line of a frame case gives the median, the 95th percentile, and the maximum of the tick commit, of the frame commit, and of the motion.
- [x] 5.3 Extend `frame-case.ui.test.ts` (D6). Build the package, and run the five runs of the UI test. Break check: give `Renderer` a frame source that never calls back (the motion test fails). Report the failing line and restore the code.
- [x] 5.4 Update the README. Run build, typecheck, lint, test, and `test:ui` of `@thrashplay/wishem-bench`. No changeset in this task: Task 6 adds the changesets of the bench.

## Task 6: The report of the bench

Read: design.md D7, "Examples", "Tests and fixtures"; spec `wishem/bench/tick-frame-bench` "The report compares the results with three limits", "The limit 3 is the motion of the worse page", "The line of a limit gives its details", "The report holds the numbers of each step", "The report gives the link part of a tick", "The report says which held work is needed", "Each result gives the median, the 95th percentile, and the maximum", "The page measures the motion between two frames"

Files: `bench/src/report.ts`, `bench/src/report.test.ts`, `bench/scripts/report.ts` (only when the lines change), `bench/README.md` (the table of the limits and the report), `.changeset/1556-05-bench-movers.md`, `.changeset/1556-05-bench-motion.md`, `.changeset/1556-05-bench-limits.md`
Interfaces: consumes the result files of Task 5.

- [x] 6.1 Write the tests of each scenario of the requirements of the report first, with fixture results. Show the failing run.
- [x] 6.2 Change `report.ts` (D7): the frame table, the limit 2 with its sub-line of the development page, the limit 3 from the worse of the two pages, the held work with two lines, and the text of the definitions. The run with the median value of the limit 2 is kept.
- [x] 6.3 Update the README. Add the three changesets (minor of `@thrashplay/wishem-bench` each): `x` and `y` of a mover are smooth; the frame case measures the frame commit and the motion; the report decides the limits 2 and 3 from them. Run build, typecheck, lint, and test of `@thrashplay/wishem-bench`.

## Task 7: The moving ball on the stage

Read: design.md D8, "Tests and fixtures", test guide; spec `wishem/workbench/stage` "The stage draws a smooth value between two ticks"

Files: `workbench-app/tests/fixtures/motion/` (the workbench, a copy of `tasks-status/workbench`, and the product of D8), `workbench-app/scripts/e2e-server.ts` (accept `--tasks-fixture motion`, and its usage comment), `workbench-app/tests/tasks-support.ts`, `workbench-app/tests/tasks.motion.guide.spec.ts`, `.changeset/1556-06-stage-motion-test.md`
Interfaces: consumes Task 1 and Task 4.

- [x] 7.1 Write the fixture and the spec first. The spec starts its own server with `tasks-support.ts`, does the steps 2 to 7 of the test guide, and reads the drawn values with one `page.evaluate` that runs its own frame loop with a limit of 5 seconds. Start the `page.evaluate` reader before the click of `Step back` and of `Run`. The step back uses a history in which the restored `x` differs from the current `x`. Show the failing run with the renderer broken as in 4.3 (it draws the value of the model at once), and restore it.
- [x] 7.2 Change `e2e-server.ts` to accept the fixture `motion`. Widen the type of `start` in `tasks-support.ts` to `'tasks-milestone' | 'motion'`.
- [x] 7.3 Run the five runs of the spec (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/tasks.motion.guide.spec.ts`). Add the changeset (patch of `@thrashplay/wishem-workbench-app`, a new guide test). Run typecheck and lint of `@thrashplay/wishem-workbench-app`.

## Task 8: The moving ball in a build

Read: design.md D8, "Tests and fixtures", test guide; spec `wishem/distribution/product-page` "The page of a build draws a smooth value between two ticks"

Files: `product-build/tests/fixtures/motion/` (the product of D8), `product-build/tests/motion.page.ui.test.ts`, `product-build/playwright.config.ts` (`testMatch`), `product-build/tests/support.ts`, `.changeset/1556-07-build-motion-test.md`
Interfaces: consumes Task 1 and Task 4.

- [ ] 8.1 Write the fixture and the test first: `wishem build` of the fixture with `--step-ms 50`, the extract, `node run.mjs --port 0`, press `#start`, the steps 8 and 9 of the test guide, and the cleanup of each process (the helpers of `tests/support.ts`). Add the helper `buildFixture(out, folder, stepMs)` to `tests/support.ts` for the build. Start the `page.evaluate` reader before the restart of `run.mjs`. Show the failing run with the renderer broken as in 4.3, and restore it.
- [ ] 8.2 Run the five runs of the test (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-product-build exec node scripts/browser-server.ts playwright test tests/motion.page.ui.test.ts`). Add the changeset (patch of `@thrashplay/wishem-product-build`, a new guide test). Run typecheck and lint of `@thrashplay/wishem-product-build`.

## Task 9: The new measurement

Read: design.md D7, "Examples", test guide, "Where this change meets #676", "Risks / Trade-offs"; spec `wishem/bench/tick-frame-bench` "The report compares the results with three limits", "The limit 3 is the motion of the worse page", "The line of a limit gives its details"

Files: `docs/milestones/smooth-motion-measurement.md` (written by `bench:report`, not by hand)
Interfaces: consumes Task 5 and Task 6.

- [x] 9.1 Build the bench. Delete the folder `.results`. Run the 9 cases, one command for each case (the steps 10 and 11 of the test guide). Apply the rule of three runs from 75 % to 125 % of a limit, also for the motion.
- [x] 9.2 Run `bench:report` and write the report. Check that it holds no host name and no path of a computer.
- [x] 9.3 Report the three limit lines. When a limit 2 or 3 fails, do not change the code: report the numbers and the frame rate of the browser (the count of motion samples for each second) to the lead agent. When the limit 3 fails only on the development page, report it. The lead agent then asks the owner in a Question issue.

## Task 10: Steady blends

Read: design.md D3, D7, `.superpowers/diagnosis-1556-limit3.txt`, Question issue #1786; spec `wishem/renderer-html/renderer` "The renderer draws a smooth value between two ticks"

Files: `renderer-react/src/motion.ts`, `renderer-react/src/motion.test.ts`, `renderer-react/src/Renderer.motion.test.tsx`, `docs/milestones/smooth-motion-measurement.md`, `.changeset/1556-09-queued-blends.md`
Interfaces: consumes Task 1 and Task 9.

- [x] 10.1 Confirm the cause: log the arrival gaps next to the motion samples in one frame case at 16 ms. Record the result in the ledger. Remove the log.
- [x] 10.2 Write the tests of the queued blends first and show the failing run. Queue the blends in `motion.ts` (D3). Update design.md D3 and the spec.
- [x] 10.3 Run the six frame cases and `bench:report`. Update the measurement report. Limit 3 still fails: report to the lead agent. Do not change the bench method (the owner decides).
