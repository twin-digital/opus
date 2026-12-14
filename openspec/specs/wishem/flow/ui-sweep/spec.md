# wishem/flow/ui-sweep Specification

## Purpose

The full UI suite of `origin/main` runs on a schedule: in a GitHub Actions workflow and, until that workflow passed one time, in a local run that the lead agent starts. A failed run gets a bug, and the bug is the first work.

## Requirements

### Requirement: A scheduled workflow runs the full UI suite of main

The workflow `.github/workflows/ui-sweep.yaml` SHALL run the full `test:ui` of each package of `main` every 2 hours, and on `workflow_dispatch`. A dispatch on another branch SHALL run no test. The workflow SHALL restore no turbo cache. Only the job that files the bug SHALL have the permission to write issues.

#### Scenario: The schedule

- **WHEN** the time of the schedule comes and the head of `main` did not pass the workflow
- **THEN** the UI parts run the full suite

### Requirement: The workflow skips a commit that already passed

`ui-sweep.mjs ci-check` SHALL write `skip=true` when a successful run of the workflow on `main` has the commit `GITHUB_SHA`, else `skip=false`. With `skip=true`, the workflow SHALL run no UI part.

#### Scenario: A passed commit

- **WHEN** the head of `main` already passed the workflow
- **THEN** the run has no UI part and files no bug

### Requirement: A failed run of the workflow files the bug

When a job of the workflow fails or reaches its time limit, `ui-sweep.mjs ci-report` SHALL create the `Bug` issue `UI sweep fails on main at <short sha>` with the label `app:wishem`, or use the open issue with that title. The failing specs come from the logs of the failed parts. The commit range starts at the newest commit that passed the workflow. The token of the workflow cannot add the issue to the project 6. When the issue is not filed, the command SHALL end with exit code 1.

#### Scenario: A failed part

- **WHEN** a UI part of the workflow fails
- **THEN** an open issue with the title of the commit names the failing specs

### Requirement: The heartbeat shows each open sweep bug

`due.mjs lines` without `--mark` SHALL print one line `FIRST WORK (R-052): #<n> <title>` for each open issue with the label `app:wishem` and a title that starts with `UI sweep fails on main at `. When the read fails, it SHALL print one line that starts with `unknown:`.

#### Scenario: A bug of the workflow

- **WHEN** an open sweep bug exists and the lead agent runs `due.mjs lines` at its heartbeat
- **THEN** the output holds one `FIRST WORK` line with the number of the bug

### Requirement: A failed full UI run is the first work

A failure of the full UI run of `main` SHALL be the first work, before each milestone item (owner rule R-052). A fixer of the bug SHALL start at once, or in the next free slot, with one UI run in its brief.

#### Scenario: A sweep bug and a free slot

- **WHEN** the lead agent reads a `FIRST WORK` line or the `request` mail of a sweep bug, and no agent works on the bug
- **THEN** its next dispatch is the fixer of that bug, before each other dispatch

#### Scenario: No free slot

- **WHEN** a sweep bug is open and no slot is free
- **THEN** the fixer of the bug takes the next free slot

### Requirement: The lead agent starts a local sweep every 2 hours

Until the workflow passed one time on `main`, the control folder SHALL hold the due item `ui-sweep` with `every: 2h`. Its body tells the lead agent to run `ui-sweep.mjs start` from `flow-main`, and then, after exit code 0, `due.mjs done ui-sweep`. `ui-sweep.mjs start` SHALL start the run as a detached process, when the room check gives room, and return in less than 10 seconds.

#### Scenario: A start with no active run

- **WHEN** the lead agent runs `ui-sweep.mjs start` and no run is active
- **THEN** the output is `UI-SWEEP started <short sha> log <path>`, and the command ends with exit code 0 in less than 10 seconds

### Requirement: Only one sweep runs at one time

When a run is active (the lock `<state>/ui-sweep/run.lock` holds the ID of a live process), `start` SHALL start no second run and print `UI-SWEEP running since <time> (<short sha>)`. The next `start` SHALL remove a lock of a process that ended.

#### Scenario: A start during an active run

- **WHEN** the lead agent runs `ui-sweep.mjs start` while a run is active
- **THEN** no second run starts, and the output names the time and the SHA of the active run

#### Scenario: A lock of a process that ended

- **WHEN** the lock holds the ID of a process that ended
- **THEN** `start` removes the lock, and starts a run when the room check gives room

### Requirement: A sweep runs the full UI suite of origin/main

`ui-sweep.mjs run` SHALL fetch `origin/main`, set its own worktree (detached HEAD) to that commit, run `pnpm install --frozen-lockfile`, and run `check-change.mjs run --ui-only --ui-all --packages <each package with test:ui>` from that worktree. It SHALL run the command again after exit code 3, until the total time is 3 hours. Each part goes through `heavy.mjs`.

#### Scenario: All parts pass

- **WHEN** each UI part of the run passes
- **THEN** the result of the run is `pass`

#### Scenario: A test fails

- **WHEN** a UI part fails with a failing test
- **THEN** the result of the run is `fail`, and the failing spec files come from the part logs

### Requirement: A run that cannot finish is an error

When the fetch, the install, or `check-change.mjs` fails with no failed part (exit code 2, no slot, a cut part, or the end of the 3 hours), the result SHALL be `error` with a reason, and no bug is filed.

#### Scenario: No slot

- **WHEN** a part of the run has the result `noslot` and no part has the result `failed`
- **THEN** the result of the run is `error`, and no issue is created

### Requirement: Each sweep run adds one log row

Each run SHALL append one row to `<state>/ui-sweep.csv`. A new or empty file gets the header `time,sha,result,bug,failing_specs,last_green,run_min,reason` first. Each cell with a comma, a `"`, or a `;` is in double quotes.

#### Scenario: A passed run

- **WHEN** a run passes
- **THEN** the log gets one row with `pass`, an empty `bug`, and an empty `failing_specs`

#### Scenario: A new log file

- **WHEN** a run ends and `ui-sweep.csv` does not exist
- **THEN** the file holds the header and then the row

### Requirement: The cells of a log row

In a row, `time` SHALL be the ISO 8601 UTC start time, `sha` the full SHA of the run, and `result` one of `pass`, `fail`, or `error`. `bug` SHALL be the issue number, `not-filed`, or empty. `failing_specs` SHALL be the failing spec files joined with `;`. `last_green` SHALL be the SHA of the newest earlier `pass` row, or empty. `run_min` SHALL be the run time in minutes with one decimal. `reason` SHALL be the cause of an `error` row.

#### Scenario: A failed run

- **WHEN** a run fails and the bug is filed as #2100
- **THEN** the log gets one row with `fail`, `2100`, and the failing spec files

### Requirement: A failed sweep run files a bug at once

When the result is `fail`, the run SHALL create one `Bug` issue in `twin-digital/opus` with the label `app:wishem`, and add it to the project 6. The title is `UI sweep fails on main at <short sha>`. Before it creates the issue, the run SHALL look for an open issue with the same title and use it when it exists.

#### Scenario: A second run of the same SHA files no second bug

- **WHEN** an open issue `UI sweep fails on main at abc1234` exists and a run of `abc1234` fails again
- **THEN** no new issue is created, and the log row has the number of the open issue

### Requirement: The bug names the specs, the range, and the pull requests

The body of the bug SHALL hold the failing specs (file and test title, at most 30 lines), the commit range from the last green run to the SHA of the run with a compare link, and each pull request merged in that range (from the `(#<n>)` of the first-parent commit subjects). With no earlier green run, the body SHALL say so and list no pull request.

#### Scenario: The bug holds the three items

- **WHEN** a run of `abc1234` fails in `tests/run.guide.spec.ts`, the last green run is `def5678`, and the range holds the merges of #2080 and #2081
- **THEN** the bug names `tests/run.guide.spec.ts` with the failing test titles, the range `def5678..abc1234`, and #2080 and #2081

### Requirement: A bug that is not filed can be filed later

When the creation of the issue fails, the `bug` cell SHALL be `not-filed`. `ui-sweep.mjs bug` SHALL file the bug of the newest `not-filed` row and write its number in that row.

#### Scenario: The bug command fills the row

- **WHEN** the newest `fail` row has `not-filed` and the lead agent runs `ui-sweep.mjs bug`
- **THEN** the bug is filed, and the row holds its number

### Requirement: The sweep mails the lead agent

After the bug step of a `fail` run, the run SHALL send a mail from `sweep` to `lead` with the kind `request` and the priority `now`. The mail names the bug, the SHA, and the failing spec files. An `error` run SHALL send a mail with the kind `notice` and the priority `next`. A `pass` run SHALL send no mail.

#### Scenario: A failed run mails the lead agent

- **WHEN** a run fails and the bug is #2100
- **THEN** the mail of the lead agent holds one `request` with the priority `now` that names #2100

#### Scenario: A bug that is not filed

- **WHEN** a run fails and the creation of the issue fails
- **THEN** the mail tells the lead agent to run `ui-sweep.mjs bug`

### Requirement: The sweep starts only with room

`ui-sweep.mjs start` SHALL run the room check after the check for an active run, and before the lock and the start of a run. On a refusal, it SHALL print `UI-SWEEP no room: <reason>`, write no lock, start no run, and end with exit code 75. The due item `ui-sweep` SHALL tell the lead agent to run `due.mjs done ui-sweep` only after exit code 0.

#### Scenario: No room for a sweep

- **WHEN** the lead agent runs `ui-sweep.mjs start`, no run is active, and the room check refuses
- **THEN** the output is `UI-SWEEP no room: <reason>`, no lock exists, no run starts, and the exit code is 75

#### Scenario: An active sweep

- **WHEN** a sweep run is active
- **THEN** `start` prints `UI-SWEEP running since <time> (<short sha>)` and runs no room check
