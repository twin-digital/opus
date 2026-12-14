# wishem/flow/ui-sweep Specification

## Purpose

A periodic run checks the full UI suite on `origin/main` every 2 hours. It records each run, and a failed run gets a bug and a fixer at once.

## Requirements

### Requirement: The lead agent starts a sweep every 2 hours

The control folder SHALL hold the due item `ui-sweep` with `every: 2h`. Its body tells the lead agent to run `ui-sweep.mjs start` from `flow-main`, and then, after exit code 0, `due.mjs done ui-sweep`. `ui-sweep.mjs start` SHALL start the run as a detached process, when the room check gives room, and return in less than 10 seconds.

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

### Requirement: The lead agent puts the bug first and starts a fixer

The lead agent SHALL put a sweep bug first in the order of work. Its next dispatch SHALL be a fixer of the bug, with one UI run in its brief.

#### Scenario: A sweep bug and a free slot

- **WHEN** the lead agent reads the `request` mail of a sweep bug
- **THEN** its next dispatch is the fixer of that bug, before each other dispatch

### Requirement: The sweep starts only with room

`ui-sweep.mjs start` SHALL run the room check after the check for an active run, and before the lock and the start of a run. On a refusal, it SHALL print `UI-SWEEP no room: <reason>`, write no lock, start no run, and end with exit code 75. The due item `ui-sweep` SHALL tell the lead agent to run `due.mjs done ui-sweep` only after exit code 0.

#### Scenario: No room for a sweep

- **WHEN** the lead agent runs `ui-sweep.mjs start`, no run is active, and the room check refuses
- **THEN** the output is `UI-SWEEP no room: <reason>`, no lock exists, no run starts, and the exit code is 75

#### Scenario: An active sweep

- **WHEN** a sweep run is active
- **THEN** `start` prints `UI-SWEEP running since <time> (<short sha>)` and runs no room check
