# Spec Delta

## ADDED Requirements

### Requirement: The line of a fault of a write through a reference

When the fault of the part `update` of the stage link holds `reference`, the line of "The controls show the fault of a script" SHALL have the second sentence `Select a different component, or repair the target, then press Resume.` in place of `Correct the script, then press Resume.`. When a reload changed that script while the fault is held, the sentence of the reload SHALL stay.

#### Scenario: A write through a reference that is not valid

- **WHEN** `play` runs, and the handler of `time/advance` of `Painter` writes through `target`, whose target is gone
- **THEN** the controls show the status `Paused` and the line `The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a. Select a different component, or repair the target, then press Resume.`

#### Scenario: A reload of the script

- **WHEN** the controls show the line of a fault with `reference`, and the construct loads the script `Painter` again
- **THEN** the second sentence is `The construct has the new code. Press Resume to continue.`

#### Scenario: Resume after the repair

- **WHEN** the controls show the line of a fault of a write through a reference, a rewind of the workbench gives the target back, and the designer presses `Resume`
- **THEN** the line goes, the status is `Running`, and the next tick writes through `target` with no fault
