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

### Requirement: The update subsystem can refuse an input for a write through a reference that is not valid

With the mode `refuse`, an error of a write through a reference SHALL refuse the input with one problem: `The script <name> cannot write through the reference "<prop>" of the component <ID>: <reason>.`, with the path `["through", <ID>, <prop>]`. This SHALL apply to each input, also `update/reload`, `update/send`, and `update/resume`. For `tasks/result`, the error SHALL fail the task with no write (see `wishem/update/tasks`). For `update/start`, the error SHALL be a fault with `reference`, as in the default mode.

#### Scenario: A refused change

- **WHEN** the mode is `refuse`, the target of `target` is gone, and an input `store/set-field` makes the handler of `changed` of `Generator` write through `target`
- **THEN** the hub refuses the input with the reason `invalid` and the problem, records nothing, and no part changes

#### Scenario: The start

- **WHEN** the mode is `refuse`, the target of `target` is gone, and the handler of `start` of `Generator` writes through `target`
- **THEN** the hub accepts `update/start`, and the part `update` holds the fault with `reference: 'target'`

#### Scenario: A reload

- **WHEN** the mode is `refuse`, the target of `target` is gone, and an input `update/reload` gives a version whose handler of `reload` of `Generator` writes through `target`
- **THEN** the hub refuses `update/reload` with the reason `invalid` and the problem, records nothing, and `version` and `digest` of the part `update` keep their values

#### Scenario: A resume

- **WHEN** the mode is `refuse`, the part `update` holds a fault, `missed` holds `changed` of `prompt` for `Generator`, the target of `target` is gone, and an input `update/resume` comes
- **THEN** the hub refuses `update/resume` with the problem, and the part `update` keeps the fault

#### Scenario: A different fault

- **WHEN** the mode is `refuse`, and a handler of `changed` throws `Error('boom')`
- **THEN** the hub accepts the input, and the part `update` holds the fault, as in the default mode
