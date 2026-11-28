## MODIFIED Requirements

### Requirement: Step sends one tick of the step length

While `play` is paused, the button `Step` SHALL send `constructs/send` with `play` and `time/advance` whose length is the `stepMs` of the part `time` of `play`, or 50 when the part has no `stepMs`. While `play` runs, has no part `time` on the stage link, or has a part `update` that holds a fault, `Step` SHALL be disabled.

#### Scenario: A step

- **WHEN** `play` of the sample product with its scripts is paused at the tick `t`, and the designer presses `Step`
- **THEN** the controls show the tick `t + 1`, the time increases by 50 milliseconds, and the count on the stage is one more than before

#### Scenario: Step while the construct runs

- **WHEN** `play` runs with the time state `running`
- **THEN** the button `Step` is disabled

#### Scenario: Step while a fault is held

- **WHEN** `play` is paused, and the part `update` of the stage link holds a fault
- **THEN** the button `Step` is disabled, the controls show only the line of the fault, and the button `Resume` is enabled

### Requirement: The controls show the state of the product construct

The controls SHALL show one status: `Not running` with no entry, `Starting` for the status `pending`, `Running` or `Paused` for the status `running` and its time state, `Stopped`, and `Failed` with the message of the entry. While the stage link has a part `time`, the controls SHALL show the tick and the time in seconds with two decimals.

#### Scenario: The readout

- **WHEN** `play` is paused with 42 ticks of 50 milliseconds
- **THEN** the controls show `Tick 42` and `2.10 s`

#### Scenario: A start that fails

- **WHEN** the workbench runs, a person adds a second script of the component type `Color` to the product scripts, and the designer presses `Run`
- **THEN** the controls show the status `Failed` and the message of the entry in an element with the role `alert`, and the button `Run`

## ADDED Requirements

### Requirement: The controls show the fault of a script

While the part `update` of the stage link holds a fault, the controls SHALL show the status of the time state and a line with the role `alert`: `The script <name> failed at the event <event>: <message>. Correct the script, then press Stop and Run.` The line SHALL go when the fault goes. `Resume` SHALL stay enabled, so that the designer can run the same code again.

#### Scenario: A handler throws

- **WHEN** `play` runs, and the handler of `time/advance` of the script `Color` throws `Error('boom')`
- **THEN** the controls show the status `Paused` and the line `The script Color failed at the event time/advance: boom. Correct the script, then press Stop and Run.`

#### Scenario: Resume

- **WHEN** the controls show the line of a fault, and the designer presses `Resume`
- **THEN** the line goes, and the status is `Running` until the handler throws again

#### Scenario: A corrected script

- **WHEN** the controls show the line of a fault, a person corrects `Color.ts`, and the designer presses `Stop` and then `Run`
- **THEN** the line goes, the status is `Running`, and the color on the stage changes at each tick
