## MODIFIED Requirements

### Requirement: A view on the stage sends a custom event to the product construct

The stage SHALL give the React renderer an input port that accepts only `update/send` and `tasks/stop`. The port SHALL send each of them to `play` as `constructs/send` through the link of the workbench, and SHALL reject each other input type with `not-permitted`. The link of the stage SHALL keep no input subsystem. The outcome of `wishem.send` and of `wishem.stopTask` SHALL be the result of the product construct. The record of `play` SHALL hold the input with the source `construct-manager`.

#### Scenario: A button of a product view

- **WHEN** a product view on the stage calls `wishem.send('generate')`, and the script of its component type has the handler `generate`
- **THEN** the record of `play` holds `update/send` with the source `construct-manager`, the component of the view, and the name `generate`, and the stage shows the change that the handler wrote

#### Scenario: A refusal of the product construct

- **WHEN** a product view on the stage calls `wishem.send('generate')`, and `play` holds a fault of a script
- **THEN** the outcome is a rejection with the reason `invalid` and the problem `A fault of the script <name> holds the construct.`

#### Scenario: A field input from the stage

- **WHEN** a product view on the stage calls `wishem.setField('count', 5)`
- **THEN** the outcome is a rejection with the reason `not-permitted`, and the record of `play` holds no input

#### Scenario: The link of the stage

- **WHEN** the stage draws `play`
- **THEN** the link of the stage has one output subsystem and no input subsystem, and the record of the workbench holds one `constructs/send` for each call of `wishem.send`

#### Scenario: A product that does not run

- **WHEN** `play` does not run, and no stage is drawn
- **THEN** no view can call `wishem.send`

#### Scenario: A stop of a task from the stage

- **WHEN** the task of a product component works in `play`, and its view on the stage calls `wishem.stopTask()`
- **THEN** the record of `play` holds `tasks/stop` with the source `construct-manager` and that component, the stage shows the status `failed` with `The task was stopped.`, and the page shows no refusal message

### Requirement: The page shows why the stage refuses an input

When the stage refuses an input (each input that is not `update/send` or `tasks/stop`), the page SHALL show one message below the stage in a polite live region: `The stage takes only custom events and the stop of a task. Ask the agent to use a custom event for this input.` The message SHALL NOT take the focus or block the stage. A new refusal while it shows SHALL keep it and SHALL NOT announce it again. It SHALL go away when `play` stops or starts again.

#### Scenario: A refused field input

- **WHEN** a product view on the stage calls `wishem.setField('count', 5)`
- **THEN** the message shows below the stage, the focus stays where it was, and the view can still call `wishem.send`

#### Scenario: A second refusal

- **WHEN** the stage refuses a second input while the message shows
- **THEN** the page shows one message and not two, and the message element stays the same

#### Scenario: A burst of refusals

- **WHEN** a product view refuses 50 inputs in a row while the message shows
- **THEN** the page keeps the same message element and makes no new render of the stage for them

#### Scenario: An accepted send

- **WHEN** a product view on the stage calls `wishem.send('generate')` and no input was refused
- **THEN** the page shows no message

#### Scenario: A stop

- **WHEN** the message shows and the designer presses `Stop`
- **THEN** the message goes away

#### Scenario: A new start

- **WHEN** the message shows, `play` stops, and `play` starts again
- **THEN** the message does not show
