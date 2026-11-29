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
- **THEN** the button `Step` is disabled, the line of the fault is the first line of the controls and no other line shows except the line of a failed reload under it, and the button `Resume` is enabled

### Requirement: The controls show the fault of a script

While the part `update` of the stage link holds a fault, the controls SHALL show the status of the time state and a line with the role `alert`: `The script <name> failed at the event <event>: <message>. Correct the script, then press Resume.` When the construct loaded that script again while the fault is held, the second sentence SHALL be `The construct has the new code. Press Resume to continue.` The line SHALL go when the fault goes. `Resume` SHALL stay enabled.

#### Scenario: A handler throws

- **WHEN** `play` runs, and the handler of `time/advance` of the script `Color` throws `Error('boom')`
- **THEN** the controls show the status `Paused` and the line `The script Color failed at the event time/advance: boom. Correct the script, then press Resume.`

#### Scenario: Resume

- **WHEN** the controls show the line of a fault, and the designer presses `Resume`
- **THEN** the line goes, and the status is `Running` until the handler throws again

#### Scenario: A corrected script

- **WHEN** the controls show the line of a fault, a person corrects `Color.ts`, and the designer presses `Stop` and then `Run`
- **THEN** the line goes, the status is `Running`, and the color on the stage changes at each tick

#### Scenario: A corrected script that the construct loads again

- **WHEN** the controls show the line of a fault, a person corrects `Color.ts`, and the construct loads it again
- **THEN** the line is `The script Color failed at the event time/advance: boom. The construct has the new code. Press Resume to continue.`, and after the designer presses `Resume`, the line goes, the status is `Running`, the color on the stage changes at each tick, and the count did not go back to the count of the model

## ADDED Requirements

### Requirement: The controls show a failed reload

While `reloadError` of the part `update` of the stage link holds a message, the controls SHALL show a line with the role `alert`: `The scripts cannot be loaded again: <message>. The construct runs the earlier code.` The line SHALL go when a reload succeeds or the stage link goes. The other controls SHALL stay as they are. When the part also holds a fault, the controls SHALL show the line of the fault first.

#### Scenario: A file with an error

- **WHEN** `play` runs, and a person writes a text that is not correct TypeScript into `Count.ts`
- **THEN** the controls show the status `Running` and a line that starts with `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded:` and ends with `The construct runs the earlier code.`

#### Scenario: The correction

- **WHEN** the controls show the line of a failed reload, and a person corrects `Count.ts`
- **THEN** the line goes after the reload

### Requirement: The controls give the version of the scripts

The run bar SHALL hold the attribute `data-scripts-version` with `version` of the part `update` of the stage link, and SHALL have no such attribute when the stage link has no part `update`. The attribute SHALL not show.

#### Scenario: After a reload

- **WHEN** `play` runs the version 1 of its scripts, and a person changes `Count.ts`
- **THEN** the attribute `data-scripts-version` of the run bar changes from `1` to `2`
