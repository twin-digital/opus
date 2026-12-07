# Design

## Context

See proposal.md for the reason. The **Agreed** items of #948 bind this design. The outline and the rulings of the lead are in `/workspace/.agent/wishem/reports/1268/` (`plan/1268-outline.txt`, `ruling.txt`). The options of the UI, the alternatives, and the facts that the planner checked are in `design-record.md`.

**Base.** The change applies after #951 (`951-task-status`) and #1272 (`1272-task-secrets`) merge. Base of the plan: `origin/main` `bfa7e8fc`. From #951 it uses: `TaskView` and `taskView` of `core`, `wishem.task`, `wishem.stopTask()`, and `wishem.taskOf()` of `renderer-react`, `TaskStatus` and its group `tasks` in the style guide (its Task 5), the task storage (`.wishem/tasks.json`), the e2e mode `--tasks` on port 4208 with `--tasks-root`, `tests/tasks-support.ts`, and the fixture `tests/fixtures/tasks-status/`. From #1272 it uses `context.secrets`, `SECRET_MISSING`, and the secret guard. #1264, #950, #949, and #1275 are on `main`.

**Facts of `main`.**

- `TaskView.cycle` is on `main` (`update/src/part.ts`). `update/src/tasks.ts` (`fromResult`) gives the cycle to the target entry with `error` `null`, and to the own entry of the failed result. Its error is the text of `ThroughCycleError` (`update/src/through.ts`): `The write through the reference "<prop>" enters a cycle: <describeComponentCycle(cycle)>.`
- `describeComponentCycle` is exported by `@thrashplay/wishem-core` and gives IDs only (`a -> b -> a`).
- The validation warning of a reference cycle is a terminal line of the storage subsystem: `wishem: warning in state.json: Entity <e> has the field "next" of "<Type>", which refers to the component "<c>", and the component references make a cycle: <ids>` (#1264).
- `hub/rewind` restores the state after the input `seq`, stays in the record, and removes no input. A rewind to a later `seq` restores the later state. The workbench link has no `rewindSources`, so each input subsystem of a link client can send it.
- The workbench prints `wishem: link at <url>` at the start. The e2e server starts the workbench with `hubPort: 0`.
- `playwright.config.ts` of `workbench-app` has `workers: 1`, so two specs on port 4208 do not run at the same time.

## Goals / Non-Goals

**Goals:** the views of both components show a cycle (step 9 of #948), and steps 1 to 9 of #948 run together with real processes, at the data level and in a browser.

**Non-Goals:** a rewind control in the page (ruling R3). A new read of the part `tasks` (`taskOf` of #951 is the read). Names of components in the cycle text (a view cannot read the names). A warning surface of the validation in the page (the warning stays a terminal line of #1264). The test guide of the milestone in `docs/milestones/` (the step "milestone complete" writes it). The agent guide (#952, #1358).

## Decisions

### D1. The cycle in TaskStatus

`TaskStatus` (`ui/src/components/TaskStatus.tsx`, made by #951) shows the cycle when `task.cycle !== null && task.cycle.length > 0`:

- The badge `Cycle` with the `warning` variant of `Badge`, after the status badge and after `Out of date`, in the element with `role="status"`. `Badge` shows it as `CYCLE`, as it shows `OUT OF DATE`.
- When `task.error === null`: one more line in the same element, `A chain of tasks makes a cycle: ${describeComponentCycle(task.cycle)}`, with `text-fg` and `break-words`. It is in the place of the error line, which this state does not have.
- When `task.error !== null`: the error line of #951 only. The error of the failed task holds the text of the cycle (Context), so the text shows one time.

The props do not change. `describeComponentCycle` comes from `@thrashplay/wishem-core`, which `ui` depends on after #951. Option A of ruling R2: the same form as `Out of date` of #951 (ruling O3), so a person reads the two marks the same way, and the screen reader says the cycle with the status. Options B and C are in `design-record.md`.

### D2. The fixture of the milestone

`workbench-app/tests/fixtures/tasks-milestone/workbench/` holds `model/`, `scripts/`, and `views/`. It has no product folder (D3).

The model: the types `Generator` and `Trim`, and the entities `generator` and `trim` with one component each. The IDs are fixed in the fixture, so the tests and the guide name them:

| Type        | Fields                                                                                                                                                                                                                      |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Generator` | `service` (string), `prompt` (string, `a slime`), `image` (bytes, `image/png`), `round` (number, 0), `note` (string, `none`), `target` (component, requires `image` bytes `image/png` and `round` number; refers to `Trim`) |
| `Trim`      | `image` (bytes, `image/png`), `round` (number, 0), `size` (number, 0), `next` (component, the same requirement; no value)                                                                                                   |

The scripts (`task()` of `@thrashplay/wishem-scripts`, `timeLimit: 20`):

- `Generator.script.json` declares `"secrets": ["fake-image"]` and the props `service`, `prompt`, `round`, `target`, `note`. The generated `Generator.script.gen.ts` is in the fixture, written by the generator of #1272.
- `generate`: posts `{ description: prompt, image_size: { width: 32, height: 32 } }` to `service` with `Authorization: Bearer ${secrets['fake-image']}` and `signal`, throws `The service answered <status>.` for a status that is not 200, puts the PNG with `bytes.put`, calls `progress('Asking the service')` before the request, and returns `{ image, round: round + 1 }` with `through: { target: { image, round: round + 1 } }` when `target` has a value.
- `leak`: returns `{ note: secrets['fake-image'] }`. The guard of #1272 refuses the result.
- `Trim`: `changed`: returns nothing when `event.props` has no `image`; else reads `bytes.get(image)`, and returns `{ size: <byte count> }` with `through: { next: { round: round + 1 } }` when `next` has a value. With `next` set to `Generator`, the path is `[G, T]` and the write enters the cycle.

The views (`views/Generator.tsx`, `views/Trim.tsx`, each with its `.view.json`):

- `Generator`: the prompt as text, `Round <n>`, a 64 by 64 `Thumbnail` of `image`, the buttons `Generate` (`wishem.send('generate')`) and `Leak the key` (`wishem.send('leak')`), `Note: <note>`, `TaskStatus` with `wishem.task` and `onStop={wishem.stopTask}`, and the line `Target: <status>` with `wishem.taskOf(target)?.status ?? 'none'`.
- `Trim`: a `Thumbnail` of `image`, `Round <n>`, `Size <n>`, and `TaskStatus` with `wishem.task` and no `onStop`.

Each view imports `TaskStatus` and `Thumbnail` from `@thrashplay/wishem-ui`. One pair of components serves step 2 (the chain runs at each `Generate`) and step 8.

### D3. The option --tasks-fixture and the secret store of the mode

`scripts/e2e-server.ts` mode `--tasks` (of #951) gets `--tasks-fixture <name>`:

- Values: `tasks-status` (default, the behavior of #951) and `tasks-milestone`. Each other value prints `e2e-server: --tasks-fixture must be tasks-status or tasks-milestone` and exits with code 2 before any folder is made. The option outside the mode `--tasks` gives the same exit with `e2e-server: --tasks-fixture needs --tasks`.
- The mode copies `tests/fixtures/<name>/workbench/` to the tasks root as #951 does. When `tests/fixtures/<name>/product/` does not exist, it copies `product/` of `tasks-status`.
- In the mode `--tasks`, the secret store is `<tasks root>/store/secrets.json` (the folder `store/` is made by the mode), and not `.e2e-tasks-secrets-<id>/`. With `--tasks-root`, the folder stays after the stop, so a restart keeps the key. With no `--tasks-root`, the root is the new folder of #951, which the server removes.
- The port stays 4208. No new route. The header comment and the usage line name the option.

### D4. The link client of the rewind

`workbench-app/scripts/link-rewind.ts` (run with `node`, Node.js type stripping, as `scripts/call-tools.ts`). Usage: `node scripts/link-rewind.ts --component <id> [--url <link>]`, default URL `ws://127.0.0.1:4747/link`.

1. Opens the link with `openLink(webSocketChannel(...))` and one input subsystem `rewinder-<pid>`.
2. Reads the part `tasks`. With no entry for the component: prints `link-rewind: the component <id> has no task entry`, exit 1.
3. `before = entry.seq - 1` (the input before the mark). Submits `hubInputs.rewind(before)`; the result `seq` is `r`. Prints `rewound to <before> (input <r>)` and the line `fields: <JSON>` and `task: <JSON>` (the fields of the component by field ID; `status`, `error`, `outOfDate` of `taskView`).
4. Submits `hubInputs.rewind(r - 1)` (the state before the first rewind). Prints `replayed to <r - 1> (input <r2>)` and the two lines again.
5. Closes the link, exit 0.

A rejection prints `link-rewind: the rewind was refused: <reason> <problems JSON>` and exit 1. Each submit and the open have a limit of 10 s; a timeout prints `link-rewind: no answer in 10 s`, exit 1. A link that cannot open prints `link-rewind: cannot open the link <url>: <message>`, exit 1. Bad options print the usage line, exit 2. The client calls no service: the hub applies the inputs again from the record, and the task runner sees no new pending task (#949).

Reason for the mark of the component and not a `seq`: the person does not see sequence numbers in the page. Reason for a script and not a page control: ruling R3, and the form of `docs/milestones/a2-time/rewind-client.mjs`.

### D5. The test with real processes

`workbench-app/src/start.tasks-milestone.guide.test.ts` (`@vitest-environment node`), with the helpers of `start.tasks-status.guide.test.ts` of #951 (`within`, `stateWhen`, the spawn in a process group). It copies the fixture to a temporary folder, sets `WISHEM_SECRETS_FILE` to a file in it, starts the fake image service in the test process (`startFakeImageService({ key: 'fake-key-5f2c' })`), and starts `scripts/start.ts` with `--port 0 --hub-port 0`. It reads `wishem: link at <url>` and connects one port. It does steps 1 to 9 of "The test guide" with link inputs in place of clicks:

- Step 1: `generate` with no key gives `failed` with `SECRET_MISSING('fake-image')`; then `createSecretStore({ file }).set('fake-image', ...)` (the store is read at each run, #1272 D3).
- Step 3: `hold()` of the service; `tasks/stop` after `nextRequest()` resolves (the hold point); `release()` after the check.
- Step 5: the restart is SIGTERM to the process group; the test waits for its exit and starts again with the same folders.
- Step 6: runs `link-rewind.ts` as a child process with `--url` and `--component <G>`, reads its lines, and checks the restored values against the current values (`round`, `outOfDate`), the part `tasks` after the replay, and `requests().length` of the service before and after.
- Step 9: `store/set-field` of `next` of `Trim`, then `generate`; checks both entries (`cycle` `[G, T, G]`), and the warning line.

Limits: 2 starts of 30 s (expected 8 s), the service start 5 s (under 1 s), 9 task waits of 10 s (2 s), 14 inputs of 3 s (under 1 s), the held request 10 s (1 s), 1 stop 15 s (3 s), the client run 30 s (5 s), the warning line 10 s (1 s), the file wait 10 s (1 s). The sum is 60 + 5 + 90 + 42 + 10 + 15 + 30 + 10 + 10 = 272 s; the test timeout is 300 s. The test kills each process group that it started, also on a failure, and closes the service.

A test of a rewind uses restored values that differ from the current values (`round` 1 and 2, `outOfDate` `true` and `false`).

### D6. The Playwright specs

`tests/tasks.milestone.guide.spec.ts` (steps 1 to 5) and `tests/tasks.cycle.guide.spec.ts` (steps 6 to 9) use `tests/tasks-support.ts` of #951 with `--tasks --tasks-fixture tasks-milestone --tasks-root <new temporary folder>`, and the fake service in the spec process. The cycle spec writes the key into `<root>/store/secrets.json` with `createSecretStore` before its start. It reads the URL of the link from the line `wishem: link at <url>` of the server, and runs `link-rewind.ts` with `child_process.spawn`. Each spec kills the server group and the client at the end and on a failure, and removes its root.

Limits (each wait at least 3 times its expected time): server start 45 s (15 s), page 15 s (3 s), each status wait 10 s (2 s), stop 15 s (3 s), fake service 10 s (1 s), held request 10 s (1 s), line wait 10 s (1 s), client run 30 s (5 s). `tasks.milestone`: 2 starts, 2 pages, 11 waits, 1 held request, 1 stop, 1 service: 90 + 30 + 110 + 10 + 15 + 10 = 265 s; timeout 330 s. `tasks.cycle`: 1 start, 1 page, 9 waits, 1 line wait, 1 client run, 1 service: 45 + 15 + 90 + 10 + 30 + 10 = 200 s; timeout 270 s.

## Interfaces

No API of a package changes. `TaskStatusProps` of #951 stays. The command lines:

```text
node scripts/e2e-server.ts --tasks [--tasks-root <folder>] [--tasks-fixture tasks-status|tasks-milestone]
node scripts/link-rewind.ts --component <id> [--url <link>]
```

No new type: the fixture uses `TaskView`, `TaskContext.secrets`, and the result form of `main`. No data model changes: no new part, input, file, or field of a store.

## Sequence

```mermaid
sequenceDiagram
  participant C as link-rewind.ts
  participant H as Hub (workbench process)
  participant R as Task runner
  participant F as Fake service
  C->>H: hello (input subsystem rewinder-<pid>)
  C->>H: read part tasks: entry of G, seq m
  C->>H: hub/rewind seq m-1
  H-->>C: ok, seq r (state before the mark)
  Note over H,R: the record applies again; no new pending task
  C->>H: hub/rewind seq r-1
  H-->>C: ok, seq r2 (state before the first rewind)
  Note over R,F: no request reaches F
  C->>H: close
```

## Examples

A rewind after step 6 (IDs cut; the values are the results after the change):

```text
$ node nodejs/wishem/workbench-app/scripts/link-rewind.ts --url ws://127.0.0.1:41873/link --component c_1a6e…
rewound to 23 (input 31)
fields: {"fld_…service":"http://127.0.0.1:39215/v2/create-image-pixen","fld_…prompt":"a slime, blue","fld_…round":1,…}
task: {"status":"idle","error":null,"outOfDate":true}
replayed to 30 (input 32)
fields: {"fld_…service":"http://127.0.0.1:39215/v2/create-image-pixen","fld_…prompt":"a slime, blue","fld_…round":2,…}
task: {"status":"idle","error":null,"outOfDate":false}
$ echo $?
0
$ node nodejs/wishem/workbench-app/scripts/link-rewind.ts --url ws://127.0.0.1:41873/link --component c_nope
link-rewind: the component c_nope has no task entry
$ echo $?
1
```

## UI

**Option.** A (ruling R2): the badge `Cycle` and one text line in the live region of `TaskStatus`. B and C are in `design-record.md`.

**Look.**

```text
Cycle, target       [IDLE] [CYCLE]
                    A chain of tasks makes a cycle: c_1a6e… -> c_7f20… -> c_1a6e…
Cycle, failed       [FAILED] [CYCLE]  changed
                    The write through the reference "next" enters a cycle: c_1a6e… -> c_7f20… -> c_1a6e….
Cycle, out of date  [IDLE] [OUT OF DATE] [CYCLE]
                    A chain of tasks makes a cycle: c_1a6e… -> c_7f20… -> c_1a6e…
```

The view of `Generator` in step 9:

```text
┌ Generator ───────────────────────────────────────────┐
│ a slime, blue                 Round 4                │
│ [64×64 PNG]   [ Generate ] [ Leak the key ]          │
│ Note: none                                           │
│ [IDLE] [CYCLE]                                       │
│ A chain of tasks makes a cycle: c_… -> c_… -> c_…    │
│ Target: failed                                       │
└──────────────────────────────────────────────────────┘
```

**Roles and tokens.** `Cycle` uses the `warning` variant of `Badge`. The line uses `text-fg`. No new token and no raw colour.

**States.** The three lines of the Look, in light mode and in dark mode, and the narrow specimen. Loading, empty, and disabled states do not change (#951): a cycle is a mark on each status.

**ARIA.** The badge and the line are in the element with `role="status"`, so a screen reader says the cycle with the status. No new control, so the tab order does not change.

**Narrow viewport.** The badges stay together on one line. The cycle line wraps with `break-words`, also inside a long ID. No horizontal scroll at 320 pixels.

**Style guide.** The group `tasks` of #951 gets the specimens "Task status, cycle", "Task status, cycle and failed", and "Task status, cycle, narrow" (in a frame 320 pixels wide), with `TaskView` values of three full component IDs. The baselines `components-tasks-{light,dark}.png` are taken again.

## Failure Modes

| Failure                                         | Behavior                                                   | Recovery                            |
| ----------------------------------------------- | ---------------------------------------------------------- | ----------------------------------- |
| No link at the URL                              | `link-rewind: cannot open the link …`, exit 1, no input    | start the workbench                 |
| The component has no task entry                 | one line, exit 1, no input                                 | run its task first                  |
| The first rewind is refused                     | one line, exit 1, no second rewind                         | none needed                         |
| The second rewind is refused or times out       | one line, exit 1; the workbench stays at the rewound state | run `hub/rewind` to the printed seq |
| The workbench stops between the two rewinds     | `no answer in 10 s` or the close error, exit 1             | restart the workbench               |
| A task is working at the rewind                 | the rewound state has no such task; #949 rules apply       | none needed                         |
| `--tasks-fixture` with a wrong name             | exit 2, no folder made                                     | none needed                         |
| The store file of the tasks root cannot be read | the error of `createSecretStore` of #950; the start stops  | remove the root                     |

A rewind is idempotent for the state: the same target gives the same state. Each rewind is one more input in the record.

## Package Impact

| Package                            | Published or private | Bump  | Why                                                                                                              |
| ---------------------------------- | -------------------- | ----- | ---------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-ui`            | private              | minor | `TaskStatus` shows a cycle                                                                                       |
| `@thrashplay/wishem-workbench-app` | private              | minor | the style guide specimens, `--tasks-fixture`, the store of the mode, `link-rewind.ts`, the fixture and the tests |
| `@thrashplay/wishem`               | private              | patch | it depends on `ui` and `workbench-app`, and the installed workbench shows the cycle                              |

No published package changes. No package imports change, so the architecture document and `render.mjs` do not change.

## The test guide

The expected results are the results after the change. `<G>` and `<T>` are the IDs of the components of `Generator` and `Trim` in the fixture. Run each command from the root of the repository.

1. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-fake-image-service`. Run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log /tmp/t1268/fake.log`. It prints `fake-image-service: listening at http://127.0.0.1:<port>`. Copy `nodejs/wishem/workbench-app/tests/fixtures/tasks-milestone/workbench/` to `/tmp/t1268/` and `tasks-status/product/` to `/tmp/t1268/product/`. Run `WISHEM_SECRETS_FILE=/tmp/t1268/store/secrets.json node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/t1268/model --scripts /tmp/t1268/scripts --views /tmp/t1268/views --product /tmp/t1268/product/model --product-scripts /tmp/t1268/product/scripts --product-views /tmp/t1268/product/views`. Open the page, select Model `Workbench`, and open the panel of `Generator`. The header shows `Needs a key`. Type `fake-key-5f2c` in `Key of fake-image` and save. The header shows no `Needs a key`, and the row shows `Stored`.
2. Set `service` of `Generator` to `http://127.0.0.1:<port>/v2/create-image-pixen`. Click `Generate`. The view of `Generator` shows `WORKING` and `generate · Asking the service`, then `IDLE`, the PNG, and `Round 1`. The view of `Trim` shows the PNG, `Round 1`, and `Size 105` after its task ends. `/tmp/t1268/fake.log` has one line with `"auth":"ok"`.
3. Set `service` to the port of a service that never answers (`node -e "const s=require('net').createServer(()=>{}).listen(0,'127.0.0.1',()=>console.log(s.address().port))"`). Click `Generate`, then `Stop`. The view shows `FAILED` and `The task was stopped.`, and `Round 1`.
4. Set `service` to the URL of step 2 with the path `/missing`. Click `Generate`. The view shows `FAILED` and `The service answered 404.`. The run bar does not show `Paused`.
5. Set `service` to the URL of step 2, and change `prompt` to `a slime, blue`. The view shows `OUT OF DATE`. Stop the workbench with Ctrl+C and run the command of step 1 again. The view shows `OUT OF DATE`, and the panel of `Generator` shows `Stored`.
6. Click `Generate`. The view shows `IDLE`, `Round 2`, and no `OUT OF DATE`. Count the lines of `/tmp/t1268/fake.log`. Run `node nodejs/wishem/workbench-app/scripts/link-rewind.ts --url <the URL of the line "wishem: link at"> --component <G>`. It prints `rewound to …` with `round` 1 and `"outOfDate":true`, then `replayed to …` with `round` 2 and `"outOfDate":false`, and exits with 0. The view shows `Round 2`. `/tmp/t1268/fake.log` has the same number of lines.
7. Click `Leak the key`. The view shows `FAILED` and `The task result holds the value of the secret "fake-image". The result is refused.`, and `Note: none`. Neither the page nor the terminal shows `fake-key-5f2c`.
8. Click `Generate`. The view of `Trim` shows `Round 3` and `Size 105`, and the view of `Generator` shows `Target: idle`.
9. In the inspector, set `next` of `Trim` to `Generator`. The terminal shows `wishem: warning in state.json: …the component references make a cycle: …`. Click `Generate`. The view of `Trim` shows `FAILED`, `CYCLE`, and `The write through the reference "next" enters a cycle: <G> -> <T> -> <G>.`. The view of `Generator` shows `IDLE`, `CYCLE`, `A chain of tasks makes a cycle: <G> -> <T> -> <G>`, and `Target: failed`. The run bar does not show `Paused`.

Automated tests: `src/start.tasks-milestone.guide.test.ts` does steps 1 to 9 at the data level (D5). `tests/tasks.milestone.guide.spec.ts` does steps 1 to 5 and `tests/tasks.cycle.guide.spec.ts` does steps 6 to 9 in the browser (D6). Step 3 holds the fake service with `hold()` in the automated tests. The ui test and the style guide cover D1.

## Other work and open bugs

- #951 (`951-task-status`, apply; Task 5 not done): owns `TaskStatus`, the group `tasks`, the mode `--tasks`, `tests/tasks-support.ts`, and the fixture `tasks-status`. It merges first. Task 1 changes the files of its Task 5, so it starts after #951 merges.
- #1272 (`1272-task-secrets`, apply): `context.secrets`, the guard, `start.ts`, and the fixture `secrets`. It merges first.
- #952 (PR #1416, agent guide) and #1358 (the guide topic of tasks): own the agent guide; this change does not touch `agent/guide`.
- #1355 (PR #1405, the assets section): changes screenshots of `workbench-app`. The change that merges second takes its baselines again.
- #1353 (fake service batch, branch only): the fixture uses `FAKE_PNG` only. #1365 (PR #1414, network outside a task): the fixture fetches only in a task.
- Bug #1301 (ui-tests job time): the two specs add about 4 minutes to the job; this change does not fix it.
- Bug #1374 (Vite cache folders): the specs use the mode, which removes its cache folder; no fix here.
- Bug #1304 (rewind scan wait of the script host): the rewind of step 6 has no wait on a scan; this change does not fix it.
- Bug #941 (the update state after a failure of the script process during a replay): step 6 has no failure of the script process. No fix.
- Bug #1058 (a list value with `toJSON` in a result): the fixture returns plain values. Bug #1364 (APIs that Node.js 24 does not have): the fixture uses only `fetch`, `Buffer`, and the context.
