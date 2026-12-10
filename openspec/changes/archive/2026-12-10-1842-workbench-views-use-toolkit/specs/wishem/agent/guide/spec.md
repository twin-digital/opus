## ADDED Requirements

### Requirement: The topic view-api gives the toolkit of a workbench view

The topic `view-api` SHALL have the section "The toolkit of a workbench view". The section SHALL name each value export of `@thrashplay/wishem-ui` with its use, and SHALL give the rules of a view of the target `workbench`. It SHALL say that a view of the target `product` has no toolkit, and that the rules do not apply to it.

#### Scenario: The list of the toolkit

- **WHEN** a test reads the section "The toolkit of a workbench view" and the value exports of `@thrashplay/wishem-ui`
- **THEN** the section names each value export, and names no component that the package does not export

#### Scenario: The rules of a workbench view

- **WHEN** an agent reads the section "The toolkit of a workbench view"
- **THEN** the section says that the root of the view is one `Panel` with a `title`
- **AND** each control with a label is the one child of a `Field` with that `label`
- **AND** each control is a component of the toolkit: `TextInput` (also for a number, with `type='number'`), `TextArea`, `Select`, `Checkbox`, or `Button`, and the view has no element `input`, `button`, `select`, `textarea`, or `label`
- **AND** the layout uses utility classes with the token names in `className`, and the view has no `style` prop and no raw colour

### Requirement: Each workbench view example of the guide follows the rules of the toolkit

Each `tsx` block of the guide that imports `@thrashplay/wishem-ui` SHALL follow the rules of the section "The toolkit of a workbench view". Each `tsx` block of the topic `view-api` that calls `wishem.setField` SHALL import `@thrashplay/wishem-ui`.

#### Scenario: A test reads each workbench view example

- **WHEN** a test parses each `tsx` block of the guide that imports `@thrashplay/wishem-ui`
- **THEN** the component returns one `Panel` with a `title` as its root, no JSX element is `input`, `button`, `select`, `textarea`, or `label`, no JSX element has a `style` attribute, and no `className` value has a `#` colour or `rgb(`

#### Scenario: A workbench example that changes a field

- **WHEN** a test reads each `tsx` block of `view-api` that calls `wishem.setField`
- **THEN** the block imports `@thrashplay/wishem-ui`

### Requirement: The system prompt points to the toolkit of a workbench view

The system prompt SHALL tell the agent to write each view of the target `workbench` with the components of the toolkit, and to follow the section "The toolkit of a workbench view" of the topic `view-api`.

#### Scenario: The rule in the system prompt

- **WHEN** a test reads `prompt/system.md`
- **THEN** it names `@thrashplay/wishem-ui`, the topic `view-api`, and the section "The toolkit of a workbench view"

### Requirement: The view of the topic generators uses the toolkit

The `tsx` block of the topic `generators` SHALL draw one `Panel` with the title `Generator`, with a `Field` `Prompt`, a `Field` `Batch size` with a number input, the `Button` `Generate`, the `TaskStatus` of the task, the `Thumbnail` of the picked image, and the number of the candidates. A blur of a field with a new value SHALL set that field. Enter in the field `Prompt` SHALL set the prompt. The script of the generator refuses a batch size that is not valid.

#### Scenario: The drawn view

- **WHEN** a test draws the `tsx` block with the prompt `a small red fox`, the batch size 4, and two candidates
- **THEN** the view has the heading `Generator`, a text box `Prompt` with `a small red fox`, a number box `Batch size` with `4`, the button `Generate`, the badge `Idle`, and the text `2 candidates`

#### Scenario: A change of the batch size

- **WHEN** the test sets the number box `Batch size` to `1` and moves the focus out of it
- **THEN** the view calls `setField('batch', 1)` one time

#### Scenario: Enter in the prompt

- **WHEN** the test types `a big blue fox` in the text box `Prompt` and presses Enter
- **THEN** the view calls `setField('prompt', 'a big blue fox')` one time

#### Scenario: No number or the same number

- **WHEN** the test empties the number box `Batch size`, or sets it to the value that it has, and moves the focus out of it
- **THEN** the view does not call `setField`

#### Scenario: Generate

- **WHEN** the test clicks `Generate`
- **THEN** the view calls `send('generate')` one time
