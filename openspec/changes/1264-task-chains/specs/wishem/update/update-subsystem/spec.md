# Spec Delta

## MODIFIED Requirements

### Requirement: The event changed comes for a change of a field by an input

When an input other than `time/advance` changes a field of a started, enabled component, and the prop map of its script names that field, the update subsystem SHALL send `changed` to that component, with the names of the changed props in the order of the map. A write of a handler SHALL NOT send `changed`. A write through a reference SHALL NOT send `changed` to its target, except a write through a reference in a task result (see `wishem/update/tasks`).

#### Scenario: A change of the panel

- **WHEN** an input `store/set-field` changes the color of a started `Color` component from `#1d4ed8` to `#000000`
- **THEN** the handler of `changed` runs for that component with the event `{ type: 'changed', props: ['color'] }`

#### Scenario: The same value

- **WHEN** an input `store/set-field` sets the color to the color that it has
- **THEN** the handler of `changed` does not run

#### Scenario: A write of a handler

- **WHEN** the handler of `time/advance` of `Color` writes a new color
- **THEN** the handler of `changed` does not run in that tick

#### Scenario: A write through a reference

- **WHEN** the handler of `changed` of `Generator` writes `image` through `target`, and the target has a script with a handler of `changed` that maps `image`
- **THEN** the handler of `changed` of the target does not run for that input

#### Scenario: A write through a reference in a task result

- **WHEN** the task result of `Generator` writes `image` through `target`, and the target has a script with a handler of `changed` that maps `image`
- **THEN** the handler of `changed` of the target runs in the input of the task result, with the event `{ type: 'changed', props: ['image'] }`
