# Spec Delta

## Purpose

A UI run starts only when the Docker host has room for it: fewer Playwright containers than the cap, and memory at or below the limit.

## ADDED Requirements

### Requirement: The room check counts the Playwright containers

The room check SHALL count each running container whose name starts with `wishem-playwright-`, and SHALL not count the containers that the caller names as its own. It SHALL refuse a start when the count is `caps.uiRuns` of `control/limits.json` or more. The default of `caps.uiRuns` SHALL be 4.

#### Scenario: Four containers run

- **WHEN** 4 containers `wishem-playwright-*` run and `caps.uiRuns` is 4
- **THEN** the check refuses, and its reason gives the count 4 and the cap 4

#### Scenario: The own container of the caller

- **WHEN** 4 containers `wishem-playwright-*` run, one of them is the own container of the caller, and `caps.uiRuns` is 4
- **THEN** the check counts 3 and does not refuse for the count

### Requirement: The room check reads the memory of the Docker host

The room check SHALL read the newest row of `<state>/docker-host.csv`. It SHALL refuse a start when `mem_pct` of that row is above `stops.dockerMemPct` of `control/limits.json` (default 75). It SHALL refuse a start when the file is missing, when the newest row is older than `stops.maxLogAgeMinutes`, or when its `mem_pct` is not a number.

#### Scenario: High memory

- **WHEN** the newest row is 1 minute old and has `mem_pct` 81.2
- **THEN** the check refuses, and its reason gives 81.2 and the limit 75

#### Scenario: Memory at the limit

- **WHEN** the newest row is 1 minute old, has `mem_pct` 75.0, and 2 containers run
- **THEN** the check does not refuse

#### Scenario: An old row

- **WHEN** the newest row is 10 minutes old and `stops.maxLogAgeMinutes` is 3
- **THEN** the check refuses, and its reason gives the age of the row

### Requirement: The room check refuses when Docker does not answer

The room check SHALL refuse a start when `docker ps` fails or does not end in 30 seconds.

#### Scenario: No answer from Docker

- **WHEN** `docker ps` ends with an exit code that is not 0
- **THEN** the check refuses, and its reason gives the first line of the error

### Requirement: The command gives one line and an exit code

`ui-room.mjs check [--own <name>]...` SHALL print one line. It SHALL end with exit code 0 when there is room, 75 when it refuses, and 2 for a usage error. The line of a refusal SHALL hold each reason that applies.

#### Scenario: Room

- **WHEN** 1 container runs and the newest row has `mem_pct` 37.8
- **THEN** the line is `UI-ROOM yes: 1 Playwright containers (cap 4), mem_pct 37.8 (limit 75)` and the exit code is 0

#### Scenario: Two reasons

- **WHEN** 5 containers run and `mem_pct` is 90.0
- **THEN** the line starts with `UI-ROOM no:`, holds both reasons, and the exit code is 75

### Requirement: The UI gate waits for room before each UI part

`check-change.mjs run` SHALL run the room check before each try of a part of the kind `ui`, with the browser container of the package of the part as its own container. On a refusal, it SHALL print one line `CHECK ui-room: <reason>`, and wait 60 seconds or the rest of the queue time when that is shorter.

#### Scenario: Room after one refusal

- **WHEN** the room check refuses the first try of a UI part and gives room at the second try
- **THEN** the output has one `CHECK ui-room:` line, the part runs once, and its result is the result of that run

#### Scenario: A part of another kind

- **WHEN** a part of the kind `build`, `lint`, `typecheck`, or `test` starts
- **THEN** no room check runs

### Requirement: A refusal of the UI gate counts as a try with no slot

`check-change.mjs run` SHALL count each refusal of the room check as a try with no heavy slot. A part that gets no room in 40 tries SHALL have the result `noslot`. A run that ends its time while it waits for room SHALL end as a stopped run (exit code 3).

#### Scenario: No room in 40 tries

- **WHEN** the room check refuses each of the 40 tries of a UI part
- **THEN** the part does not run, and its result is `noslot`

#### Scenario: The time of the run ends

- **WHEN** the room check refuses, and the rest of the queue time is less than one second
- **THEN** the run ends with exit code 3

### Requirement: The sweep starts only with room

`ui-sweep.mjs start` SHALL run the room check after the check for an active run, and before the lock and the start of a run. On a refusal, it SHALL print `UI-SWEEP no room: <reason>`, write no lock, start no run, and end with exit code 75. The due item `ui-sweep` SHALL tell the lead agent to run `due.mjs done ui-sweep` only after exit code 0.

#### Scenario: No room for a sweep

- **WHEN** the lead agent runs `ui-sweep.mjs start`, no run is active, and the room check refuses
- **THEN** the output is `UI-SWEEP no room: <reason>`, no lock exists, no run starts, and the exit code is 75

#### Scenario: An active sweep

- **WHEN** a sweep run is active
- **THEN** `start` prints `UI-SWEEP running since <time> (<short sha>)` and runs no room check
