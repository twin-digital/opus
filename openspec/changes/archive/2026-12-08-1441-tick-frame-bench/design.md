# Design

## Context

- #1447 makes the private package `@thrashplay/wishem-bench` (`nodejs/wishem/bench`) with `fullSizeModel` and `moverScript` (`src/full-size.ts`): 95 entities, 19 rooms with one text field of tiles each, 9 movers that the script `Mover` moves at each tick in the shown room (640 × 320 logical pixels), and 67 other things. Only the room of 40 × 20 tiles has `shown` `true`. This change adds to that package. It starts after #1447 is merged.
- `startProductConstruct` (`@thrashplay/wishem-construct-manager/node`) starts a product construct in the calling process from a model and a list of loaded scripts, and serves its link on a port. `three-renderers/src/sample-construct.ts` uses it this way. With `scripts`, `update/start` is the first input. `running: false` gives a stopped clock.
- `Renderer` of `@thrashplay/wishem-renderer-react` draws the part `store` of a port with a table of views. `three-renderers/src/ReactPage.tsx` is a page that opens a link with `connectLink` and a `createSocket` function, and gives the port to `Renderer`.
- `runBrowserServer` (`@thrashplay/wishem-browser-server/browser-server`) starts the pinned browser image in Docker and runs a command. `three-renderers/scripts/browser-server.ts` and `three-renderers/tests/` show the use. The browser reaches a loopback address of the test runner through the control connection (see the README of `workbench-app`, "The browser is in the container").
- `startLinkPage` (`@thrashplay/wishem-browser-server/link-page`) serves a page with the development server of Vite. The stage of the workbench also runs a development page. A product build holds a production build of its page.
- The probe of the plan of #1447 gave an early number on a computer under load: about 12 ms for a tick with 9 movers in one process, and 2.8 ms with one mover.

## Goals / Non-Goals

**Goals:**

- The numbers of the issue: the tick time and the frame time at 50, 33, and 16 ms, with the median, the 95th percentile, and the maximum.
- A report that gives a pass or a fail for each limit, and `needed` or `not needed` for each held item of work.
- A bench that a person can run again after a change of the update subsystem or of the renderer.

**Non-Goals:**

- A change of a source file of another package. A fix of a slow tick or of a slow frame.
- A measurement of the link message (#1447 does it).
- An issue or a milestone for a held item. The owner decides each one from the report.
- A bench in CI. The numbers depend on the computer.

## Decisions

### D1: The construct of the bench is the product construct in the process of the bench

`startBenchConstruct({ stepMs, running, port })` (`src/construct.ts`) calls `startProductConstruct` with `fullSizeModel()`, `[moverScript()]`, no bytes, and the step. Reason: this is the construct that a product runs, and the bench can measure a tick from the outside with no change of a package.

The bench sends each tick itself: with `running: false`, it attaches one input subsystem to `construct.hub`, sends `time/advance` with `ms` set to the step, and waits for the result before the next one. The time of a tick is `performance.now()` after the result minus `performance.now()` before the send.

### D2: The tick time with one link client decides the limit 1

A game always has one page on its link, and the hub side makes the link message in the same turn as the tick. So the case measures two constructs: one with one client of the link, and one with no client. The client is in the bench process and completes the link (`connectLink` with one output subsystem). The case checks that the client got `welcome` before the first measured tick. The limit 1 uses the first number, because each real construct has a page on its link. The report shows the two, and the difference of their 95th percentiles as "the link part of a tick". This is a decision of the planner that the owner can change: only the limit line of the report changes.

### D3: The page measures a frame with a stamp on the socket and a probe component

The page (`index.html`, `src/page/main.tsx`, `src/page/BenchPage.tsx`) follows `ReactPage.tsx`. It gets the address of the link from the query (`?link=ws://127.0.0.1:<port>/link`).

- **The arrival.** The arrival is the dispatch of the `message` event, not the arrival of the bytes. `createSocket` gives a socket whose first `message` listener stores `performance.now()` for the sequence number of each tick. The listener is added before `connectLink` adds its own. A regular expression, anchored at the start of the message, matches `seq` and the type `time/advance` inside the `input` object. The listener also records `x` of the first mover for that number, which a regular expression reads at the path of that mover in `patches.store`. It does not parse the message.
- **The first mover.** The check uses one mover of the model whose `x` changes at each tick of the run, at each of the three steps. A unit test proves this with `moverScript`. If no mover of the model does this, the implementer stops and reports it.
- **The end of the commit.** The component `CommitProbe` wraps `Renderer`. It reads its tick number with `useSyncExternalStore` on the same port as `Renderer`. The snapshot is the `seq` of the last `applied` input. The probe sets no state from `port.subscribe`. Its `useLayoutEffect` with no list of dependencies runs in each commit of the probe, after the layout effects of the views. It stores `performance.now()` for the number of its snapshot, one time for each number.
- **The check.** A `MutationObserver` watches the attributes of the element of the first mover (`attributeFilter: ['data-x']`). The probe starts it when the element exists. The callback of the observer takes the records and counts them as "drawn before the probe". In the layout effect of the probe, `observer.takeRecords()` gives the records of the current commit only. The pure function `checkCommit({ pending, domX, tickX })` (`src/page/check-commit.ts`) gives valid only when `pending` holds a `data-x` record and `domX` (the `data-x` of the element) equals `tickX` (the recorded `x` of that number). An empty list means that the renderer drew in an earlier commit. A tick with no stored commit, or that is not valid, counts as not valid.
- The page puts the samples in `window.__wishemBench`. The script of the case reads them with Playwright when the page holds 1,100 ticks.

### D4: The production page decides the limit 2, and the development page is also measured

The frame case runs two modes. `production`: the bench builds the page with the `build` function of Vite and serves it with `preview`. `development`: the bench serves the page with `createServer` of Vite. The limit 2 uses the production page, because a player gets a build. The report shows the development page as "the stage", because the stage of the workbench is a development page. When the development page is above 8 ms and the production page is below, the report says so in one line under the limit 2.

This is a decision of the planner that the owner can change: the issue does not name the mode. A fail of the limit 2 leads to #832 and #945, which are about the product build. If the owner wants the stage to decide, only the limit line of the report changes. The report holds the two numbers.

### D5: The views

- `src/views/Room.tsx` with `Room.view.json`: it draws nothing when `shown` is not `true`. For the shown room it draws one `div` for each tile (`data-tile`), in a CSS grid of 40 columns with cells of 16 × 16 logical pixels, with a class for each of the 2 tile characters of the model (`#` and `.`).
- `src/views/Mover.tsx` with `Mover.view.json`: one `div` of 16 × 16 logical pixels with `data-mover`, `data-x`, and the position as a CSS `transform`.
- The things have no view. The issue asks for a view of the room and a view of each thing that moves.
- The table of views comes from the function of `@thrashplay/wishem-renderer-react` that `three-renderers/src/main.tsx` uses.

### D6: The cases, the results, and the 150 second rule

`scripts/bench.ts` is the package script `bench`. With no option it runs the 9 cases in order: tick at 50, 33, and 16 ms, and frame at the three steps in the two modes. The options `--kind tick|frame`, `--step 50|33|16`, and `--mode production|development` select cases. `--out <folder>` sets the folder of the result files (default `nodejs/wishem/bench/.results/`, which `.gitignore` names). `--ticks <n>` and `--discard <n>` are for the tests (default 1,000 and 100).

A result file is `<kind>-<mode>-<step>.json` (`tick-node-50.json`, `frame-production-16.json`):

```json
{
  "kind": "frame",
  "mode": "production",
  "stepMs": 16,
  "counts": { "entities": 95, "tiles": 6570, "moved": 9 },
  "samples": { "main": [4.1, 3.9], "second": [] },
  "notValid": 0,
  "environment": { "cpu": "…", "cores": 16, "node": "v26.13.1", "browser": "Chromium 131.0" },
  "commit": "0d2d2cd4",
  "date": "2026-12-08"
}
```

For a tick case, `main` is the construct with one link client and `second` is the construct with no client. A frame case of 50 ms takes about 55 seconds of ticks, so each case ends in less than 150 seconds, and an agent runs one case for each command of `heavy.mjs`. The frame cases run through `scripts/browser-server.ts` (`runBrowserServer`), as `test:ui` of `three-renderers` does.

The frame case runs the construct and the page server in the process of the bench. It closes the page, the server, and the construct in a `finally` block, and leaves no process. Each wait has its own limit: 60 seconds for the start of the page (expected: 10 seconds), and 3 times the expected time of the ticks plus 30 seconds for the samples.

### D7: The report

`scripts/report.ts` is the package script `bench:report`. It reads the 9 result files of `--in <folder>` and writes the Markdown file of `--out <file>`. `src/report.ts` holds the pure functions: `stats(samples)`, `limits(results)`, and `reportText(results)`. The report file of this change is `nodejs/wishem/docs/milestones/smooth-motion-measurement.md`. Its sections: the computer and the versions; the table of the tick time; the table of the frame time; the three limit lines; the three lines of the held work; how to run the bench again. The table of the tick time also gives the link part of a tick (D2). The report says that the arrival of a tick is the dispatch of the message event. When the limit 2 is `not valid`, `bench:report` writes the report, gives `not decided (limit 2 not valid)` as the spec says, and ends with exit code 1. When the limit 2 is `fail` and a line cannot be decided because the 16 ms production case is not valid, the line says `not decided (the step of 16 ms is not valid)`, and the exit code is 1.

The model of the processor comes from `os.cpus()[0].model`, and the number of cores from `os.availableParallelism()`. The report takes no value from `os.hostname()`, `process.cwd()`, or a path.

### D8: A number near its limit is measured three times

The computer of the agents runs other work. When a 95th percentile is from 75 % to 125 % of its limit, the implementer runs that case two more times and keeps the run with the median 95th percentile. The report says for each case how many runs it had. The bench writes the load average of the start of each case in the result file (`loadAverage`, from `os.loadavg()`), and the report shows it.

## The plan set

The planner of #1380 planned #1447, #1441, and #1446 at one time. These decisions are the same in the three changes.

- **Order.** #1447 is first. This change starts after #1447 is merged: it uses the package `bench`, and its frame time includes the read of a link message, which #1447 makes smaller. #1446 does not depend on the two others.
- **One model.** Only `bench/src/full-size.ts` defines the model of the full size. This change does not change the model. If a view needs a field that the model does not have, the implementer stops and reports it.
- **The link message.** This change does not measure the size of a link message. `bench/README.md` holds those numbers from #1447.
- **An early number.** The probe of the plan of #1447 measured about 12 ms for a tick with 9 movers. So the limit 1 will probably fail, and the report will probably say `needed` for #676.

## Examples

```
$ pnpm --filter @thrashplay/wishem-bench bench --kind tick --step 16
bench: tick, 16 ms, one link client: median 9.84 ms, p95 12.31 ms, max 20.07 ms (1000 ticks)
bench: tick, 16 ms, no client: median 9.61 ms, p95 12.02 ms, max 19.55 ms (1000 ticks)
bench: wrote nodejs/wishem/bench/.results/tick-node-16.json

$ pnpm --filter @thrashplay/wishem-bench bench --kind tick --step 20
bench: the step 20 is not 50, 33, or 16

$ pnpm --filter @thrashplay/wishem-bench bench:report --in .results --out ../docs/milestones/smooth-motion-measurement.md
bench: limit 1 (tick below 4 ms): fail (12.31 ms at 16 ms)
bench: limit 2 (frame below 8 ms): pass (5.20 ms at 16 ms)
bench: limit 3 (motion of 2 logical pixels or less): fail (no step passes the limits 1 and 2)
bench: wrote ../docs/milestones/smooth-motion-measurement.md
```

The numbers of this example are not measured. The lines of the report for the held work:

```
- The batch write of a tick (#676): needed (the limit 1 fails).
- The milestone for a PixiJS stage (#832, #945): not needed (the limit 2 passes).
- The React renderer draws between two ticks: needed (the limit 3 fails).
```

## Package Impact

| Package                         | Published or private | Bump  | Why                                                                                           |
| ------------------------------- | -------------------- | ----- | --------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-bench`      | private              | minor | The bench, the views, the page, the scripts `bench` and `bench:report`, and new dependencies. |
| `@thrashplay/wishem-docs-check` | private              | patch | Only when the package dependency view changes its inputs.                                     |

No other package changes.

## Tests and fixtures

- `src/report.test.ts`: `stats` (the known list), each scenario of the limits and of the held work with fixture results, a missing case, the case of a limit 2 that is `not valid` (the text and the exit code 1), and the scenario of the host name and the home folder (the test gives fixture values for the environment, and checks the text).
- `src/views/Room.test.tsx` and `Mover.test.tsx`: 800 tile elements for the shown room, nothing for another room, and the position of a mover.
- `src/page/check-commit.test.ts`: `checkCommit` with no pending record, with the `x` of the number N-1, and with a valid tick. It also proves that `x` of the first mover changes at each tick (D3).
- `src/page/stamp-socket.test.ts`: a tick message, a different message, and a message with the text `time/advance` inside `patches` whose input is not a tick.
- `src/tick-case.test.ts`: the tick case with `--ticks 20 --discard 5`: 20 samples for each of the two constructs, exactly 18 fields for each tick, the counts, equal counts for two runs, and the `welcome` of the link client before the first measured tick. It closes each construct in a `finally` block. Its waits have a limit of 30 seconds (expected: 2 seconds).
- `tests/frame-case.ui.test.ts` (the script `test:ui`, with the pinned browser): the frame case with `--ticks 30 --discard 5` at 50 ms in the two modes: 30 samples, `notValid` 0, 800 tile elements, and 9 mover elements. The implementer runs it 5 times (3 plain, 2 with `under-load.mjs`) and reports the 5 result lines.
- The break checks of the frame case. The implementer restores the code after each run and reports the failing line of each.
  1. The probe is later: the subscribe callback of the probe runs in a `setTimeout`. The UI test gives `notValid` greater than 0 and fails.
  2. The probe is earlier: the unit case of `checkCommit` with the `x` of the number N-1.
- No test compares a measured time with a limit. Reason: the time depends on the load of the computer.

## The test guide

Each result is the result after the change. Run each command from the root of the repository with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The bench selects free ports by itself.

1. `pnpm --filter @thrashplay/wishem-bench bench --kind tick --step 50`. Result: two lines with the median, the 95th percentile, and the maximum for 1,000 ticks, and the line `bench: wrote ... tick-node-50.json`. Exit code 0.
2. The same command again. Result: the file holds the same `counts` as before (95 entities, the same number of tiles, 9 moved).
3. `pnpm --filter @thrashplay/wishem-bench bench --kind tick --step 20`. Result: `bench: the step 20 is not 50, 33, or 16`, exit code 2, and no new file.
4. `pnpm --filter @thrashplay/wishem-bench bench --kind frame --step 50 --mode production`. Result: one line with the three numbers for 1,000 ticks, `not valid: 0`, and the line `bench: wrote ... frame-production-50.json`. No browser window opens. After the command, `docker ps` shows no container of the browser image, and `pgrep -af vite` shows no process of the bench.
5. Run the 7 other cases (tick at 33 and 16 ms; frame at 33 and 16 ms in production; frame at 50, 33, and 16 ms in development), one command for each case.
6. `pnpm --filter @thrashplay/wishem-bench bench:report --in .results --out ../docs/milestones/smooth-motion-measurement.md`. Result: three lines `bench: limit <n> ...` with `pass` or `fail`, and the report file. The report has the two tables, the three limit lines, and the three lines of the held work. `grep -c "$(hostname)" nodejs/wishem/docs/milestones/smooth-motion-measurement.md` gives 0.
7. Delete `frame-production-33.json` from the folder of the results, and run the command of step 6 again. Result: a line that names the missing case `frame production 33`, exit code 1, and the report file does not change. Run the case again to restore the file.
8. Set `notValid` to 1 in `frame-production-33.json`, and run the command of step 6 again. Result: the line of the PixiJS stage and the line of the limit 3 say `not decided (limit 2 not valid)`, and the exit code is 1. Run the case and the command of step 6 again to restore the file and the report.

The steps 1 to 3 are `src/tick-case.test.ts` as a program (with fewer ticks). Step 4 is `tests/frame-case.ui.test.ts`. The steps 6, 7, and 8 are `src/report.test.ts`.

## Decisions that the owner can change

- D2: the construct with one link client decides the limit 1.
- D4: the production page decides the limit 2.

## Open work in the same files

- No open issue of the type `Bug` names the package `bench`, because #1447 makes it.
- #1426 and #1305 are faults of the Godot UI tests. This change runs no Godot.
- If #676 or a change of the renderer merges before this change runs, the report measures the code of its commit, and names the commit.

## Risks / Trade-offs

- The numbers depend on the load of the computer. Mitigation: D8, the load average in the report, and the commit and the date.
- The browser runs in Docker with no GPU. A frame time in the browser of a player can be lower. The report says that the browser has no window and no GPU.
- The arrival of a tick is the dispatch of the message event. The time that the main thread is busy before the dispatch is not in the sample. The report says so.
- The frame time is the time to the end of the commit. It does not hold the style, the layout, and the paint of the browser after the commit. The issue defines it this way. The report says so.
- At 16 ms, a tick that takes longer than the step makes the construct late. The frame case then takes longer than 18 seconds. Its limit of the wait (D6) allows 3 times the expected time.

## Migration Plan

None. The change adds files to one private package and two documents.
