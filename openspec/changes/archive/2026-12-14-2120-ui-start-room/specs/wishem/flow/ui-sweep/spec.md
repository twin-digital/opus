# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: The sweep starts only with room

`ui-sweep.mjs start` SHALL run the room check after the check for an active run, and before the lock and the start of a run. On a refusal, it SHALL print `UI-SWEEP no room: <reason>`, write no lock, start no run, and end with exit code 75. The due item `ui-sweep` SHALL tell the lead agent to run `due.mjs done ui-sweep` only after exit code 0.

#### Scenario: No room for a sweep

- **WHEN** the lead agent runs `ui-sweep.mjs start`, no run is active, and the room check refuses
- **THEN** the output is `UI-SWEEP no room: <reason>`, no lock exists, no run starts, and the exit code is 75

#### Scenario: An active sweep

- **WHEN** a sweep run is active
- **THEN** `start` prints `UI-SWEEP running since <time> (<short sha>)` and runs no room check
