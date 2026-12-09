# Spec Delta

## ADDED Requirements

### Requirement: A product construct starts again after an install

When a load of the product scripts finds a package of the product whose slot folder the product construct process does not read, or a package that `product/node_modules` links and whose installed version changed after the start of the process, the product construct SHALL start again in a new process when no task runs and the part `update` holds no fault. The terminal SHALL show `wishem: construct <id> started again in the process <pid> to load <names>.` A play-test launch SHALL NOT start again.

#### Scenario: A package added to the product

- **WHEN** `play` runs with the version 3 of the scripts, the add of `noise` ends, and a person changes `Count.ts` to import `step` of `noise`
- **THEN** the terminal shows `wishem: construct play started again in the process <pid> to load noise.` with a new process id, and the count goes up by 2 at each tick

#### Scenario: A changed version of a product package

- **WHEN** `play` loaded `noise` 1.0.0 at its start, an install changes `noise` to 2.0.0, and a person then changes `Count.ts`
- **THEN** `play` has a new process id, and the scripts import `noise` 2.0.0

#### Scenario: A changed version in a slot that play reads

- **WHEN** the read paths of `play` hold the slot of `noise` 2.0.0 or `node_modules/.pnpm`, `play` loaded `noise` 1.0.0, an install changes `noise` to 2.0.0, and a person then changes `Count.ts`
- **THEN** `play` has a new process id, the terminal shows the line with `noise`, and the scripts import `noise` 2.0.0

#### Scenario: An install that adds no package of the product

- **WHEN** `play` runs, the add of `png` to the workbench ends, and a person saves `Count.ts`
- **THEN** the process id of `play` does not change

### Requirement: A restart of a product construct keeps its state

The new process SHALL start from the parts and the sequence number of the earlier hub, with no `update/start`. When its scripts differ from the current version of the part `update`, its first input SHALL be `update/reload` at the next version. Else it SHALL submit no reload, and the version SHALL stay. It SHALL serve its link on the port of the earlier process. The construct list entry SHALL keep its `link`, `startSeq`, and status `running`.

#### Scenario: The live values and the time

- **WHEN** `play` has the count 57 and the tick 40, the time runs, and `play` starts again to load `noise`
- **THEN** the first part of the new process has the count 57 and the tick 40, the ticks go on from 40, and the count goes on from 57

#### Scenario: The link address

- **WHEN** `play` has the link `ws://127.0.0.1:41377/link`, and it starts again
- **THEN** the new process serves `ws://127.0.0.1:41377/link`, and a client that uses `connectLink` on that address gets a `welcome` of the new process

#### Scenario: The version of the scripts

- **WHEN** the part `update` of `play` has the version 3, the load of a changed `Count.ts` fails in the earlier process, and `play` starts again
- **THEN** the part `update` of the new process has the version 4 and no `reloadError`, and the next change of a product script gives the version 5

#### Scenario: A restart with equal scripts

- **WHEN** the part `update` of `play` has the version 3, the count is 57, the scripts do not differ from the version 3, and `play` starts again
- **THEN** the part `update` of the new process is at the version 3, the count is 57, and no `reloadError` is held

#### Scenario: The bytes and a paused time

- **WHEN** the part `bytes` of `play` holds the entry of a hash, the time is paused, and `play` starts again
- **THEN** the part `bytes` of the new process holds the same entry, and the time stays paused

### Requirement: A restart of a product construct waits for its tasks and its fault

While a task of the construct runs or the part `update` holds a fault, the earlier process SHALL stay, and the load SHALL fail with the message of a new package (see `wishem/distribution/project-packages`). When the last task ends, or the fault clears, the construct SHALL start again with no save of a file.

#### Scenario: A task runs at the load

- **WHEN** a task of `play` holds at a hold point of the test, the add of `noise` ends, and a person changes `Count.ts` to import `noise`
- **THEN** the process id does not change, and the part `update` holds `reloadError` with `Count.ts: the code file cannot be loaded: The package noise was installed after the start of play. Play starts again to load noise when no task runs and no fault is held.`

#### Scenario: The task ends

- **WHEN** the task then ends
- **THEN** `play` starts again with a new process id, with no save of a file, and the count goes up by 2 at each tick

#### Scenario: A fault is held at the load

- **WHEN** the part `update` holds a fault, and a load finds the new package `noise`
- **THEN** the process id does not change until a client sends `update/resume`, and then `play` starts again

### Requirement: A failed restart of a product construct keeps the earlier process

When the new process does not load the scripts, does not start in the start limit, or cannot serve the link on the port, the launcher SHALL end the new process. When the earlier process runs, it SHALL go on with its hub, its clock, its watch, and its link on the same port. The construct manager SHALL print `wishem: construct <id> did not start again: <message>. The earlier process runs.`

#### Scenario: A script that does not load in the new process

- **WHEN** the add of `noise` ends, and a person changes `Count.ts` to import `noise` and to hold a text that is not correct TypeScript
- **THEN** the terminal shows the line with the message of the load, the process id does not change, and the part `update` holds `reloadError`

#### Scenario: The port is in use

- **WHEN** a test holds the port of the link between the stop of the earlier link and the start of the new link
- **THEN** the terminal shows the line with `EADDRINUSE`, and the earlier process serves its link on the same port again

### Requirement: A failed restart of a product construct reports an earlier process that ended

When the earlier process ended before or during the restart, the construct manager SHALL print the line of the failed restart with `The earlier process ended.` The construct SHALL be `failed`.

#### Scenario: The earlier process ends during a restart

- **WHEN** a test kills the earlier process after a new process fails
- **THEN** the terminal shows the line with `The earlier process ended.`, and the construct is `failed`

### Requirement: A load after a failed restart of a product construct tries again

A load from a save in the earlier process, after the restart starts or after it fails, SHALL try again. A save while the earlier process is frozen SHALL wait for the next save.

#### Scenario: A save after a failed restart

- **WHEN** a restart fails, and a person fixes `Count.ts` and saves it
- **THEN** the construct manager tries the restart again with the saved text

### Requirement: The step back of a product construct reaches back to its last restart

After a restart, the construct manager SHALL keep only the ticks of the new process. A step back SHALL go back at most to the restart.

#### Scenario: A step back after a restart

- **WHEN** `play` starts again at the tick 40, runs 3 ticks, and a client sends `constructs/rewind` with `ticks` 10
- **THEN** the tick is 40 and the count is the count of the restart

#### Scenario: A step back at the restart

- **WHEN** `play` starts again with the time paused, and a client sends `constructs/rewind` with `ticks` 1
- **THEN** the result is `invalid` with the problem `The construct has no tick to step back.`
