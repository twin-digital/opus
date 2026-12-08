## Purpose

Defines the end-to-end run of the milestone `[WSH] Tasks`: its fixture, the e2e mode that serves it, the link client that rewinds the workbench, and the tests that do steps 1 to 9 of #948 with real processes and in a browser.

## ADDED Requirements

### Requirement: The fixture of the milestone

The fixture `workbench-app/tests/fixtures/tasks-milestone/` SHALL hold a workbench model with one `Generator` component and one `Trim` component, their scripts, and their React views. `target` of `Generator` SHALL refer to `Trim`, and `next` of `Trim` SHALL have no value. The script of `Generator` SHALL declare the secret `fake-image`.

#### Scenario: A chain of two tasks

- **WHEN** the key `fake-image` is in the store, `service` of `Generator` is the URL of the fake image service, and a person clicks `Generate` in the view of `Generator`
- **THEN** the task `generate` sends the key as `Authorization: Bearer <key>`, writes the PNG and `round` + 1 into `Generator` and through `target` into `Trim`, and the task `changed` of `Trim` writes `size`, the byte count of the PNG that it reads with `bytes.get`, and `seen` equals `round`

#### Scenario: A task that writes the key

- **WHEN** a person clicks `Leak the key` in the view of `Generator`
- **THEN** the task `leak` returns the key in `note`, the result is refused with `The task result holds the value of the secret "fake-image". The result is refused.`, and `note` does not change

### Requirement: The views of both components show a cycle

The view of `Generator` and the view of `Trim` SHALL each show `TaskStatus` of their own task. The view of `Generator` SHALL also show the status of its target with `taskOf(target)`.

#### Scenario: A write that enters the cycle

- **WHEN** `next` of `Trim` refers to `Generator`, and a person clicks `Generate`
- **THEN** the view of `Trim` shows `Failed`, `Cycle`, and the error `The write through the reference "next" enters a cycle: <G> -> <T> -> <G>.`, and the view of `Generator` shows `Idle`, `Cycle`, and `A chain of tasks makes a cycle: <G> -> <T> -> <G>`

### Requirement: The e2e mode selects the fixture of the tasks

The mode `--tasks` of `scripts/e2e-server.ts` SHALL take the option `--tasks-fixture <name>`, with the values `tasks-status` (the default) and `tasks-milestone`. It SHALL copy the workbench folders of that fixture to `<tasks root>/workbench/`, and its product folders to `<tasks root>/product/`. When the fixture has no product folder, it SHALL copy the product folders of `tasks-status`. It SHALL copy the fixture only when `<tasks root>/workbench/model/state.json` does not exist, and SHALL NOT overwrite a file. It SHALL NOT remove or overwrite `<tasks root>/store/`. The page SHALL be on the port of `--port`.

#### Scenario: The fixture of the milestone

- **WHEN** a test runs `node scripts/e2e-server.ts --tasks --tasks-fixture tasks-milestone --tasks-root <folder> --port <port>`
- **THEN** the workbench model in `<folder>/workbench/model` holds `Generator` and `Trim`, and the page is at `http://127.0.0.1:<port>`

#### Scenario: A start with an existing root

- **WHEN** the mode starts with a `--tasks-root` that holds a changed model and a store file
- **THEN** the model and the store file do not change

#### Scenario: A root with a file of facts only

- **WHEN** the mode starts with a `--tasks-root` that holds only `workbench/model/.wishem/tasks.json`
- **THEN** the server copies the fixture, and the file of facts does not change

#### Scenario: A name that is not known

- **WHEN** a test runs the mode with `--tasks-fixture other`
- **THEN** the server prints `e2e-server: --tasks-fixture must be tasks-status or tasks-milestone` and exits with code 2, and starts no workbench

### Requirement: The secret store of the mode tasks is in the tasks root

In the mode `--tasks`, the secret store SHALL be the file `<tasks root>/store/secrets.json`. A restart with the same `--tasks-root` SHALL keep the secrets that the last start stored.

#### Scenario: A restart keeps the key

- **WHEN** a person adds the key `fake-image` in the page, the server stops, and it starts again with the same `--tasks-root`
- **THEN** the panel of `Generator` shows `Stored` and no `Needs a key`

### Requirement: The link client rewinds and replays the workbench

`scripts/link-rewind.ts --component <id> [--url <link>]` SHALL send `hub/rewind` to the input before the task mark of that component (the `seq` of its entry minus 1), print the fields and the task of the component, then send `hub/rewind` to the input before the first rewind and print them again. It SHALL exit with 0 when both rewinds are accepted.

#### Scenario: A rewind and a replay

- **WHEN** a person runs the client for `Generator` after a successful `Generate`
- **THEN** it prints `rewound to <n>` with the old `round` and `outOfDate` `true`, then `replayed to <m>` with the new `round` and `outOfDate` `false`, and the log of the fake image service has no new line

#### Scenario: A component with no task

- **WHEN** a person runs the client for a component with no entry in the part `tasks`
- **THEN** it prints `link-rewind: the component <id> has no task entry`, sends no input, and exits with 1

#### Scenario: No link

- **WHEN** no workbench serves the link at the URL
- **THEN** the client prints `link-rewind: cannot open the link <url>: <message>` and exits with 1

### Requirement: A test does steps 1 to 9 with real processes

The test `start.tasks-milestone.guide.test.ts` SHALL start the workbench on the fixture as a real process, send the inputs of the steps through the link, restart the workbench one time, and run the link client as a real process. Each wait SHALL have its own limit of at least 3 times its expected time, and the test SHALL kill each process that it started.

#### Scenario: The steps of the milestone at the data level

- **WHEN** the test runs
- **THEN** each step of the test guide of the change gives its result in the part `tasks`, the part `store`, the record, the terminal lines, or the log of the fake service, and no process of the test stays after it

### Requirement: Two Playwright specs do steps 1 to 9 in the browser

`tests/tasks.milestone.guide.spec.ts` SHALL do steps 1 to 5 and `tests/tasks.cycle.guide.spec.ts` SHALL do steps 6 to 9, each with its own server of the mode `--tasks --tasks-fixture tasks-milestone` on the port of `e2eUrl('tasks')` and its own tasks root.

#### Scenario: The cycle in the browser

- **WHEN** the spec of steps 6 to 9 sets `next` of `Trim` to `Generator` in the inspector and clicks `Generate`
- **THEN** the views of both components show `Cycle`, and the terminal of the server shows the cycle warning of the validation
