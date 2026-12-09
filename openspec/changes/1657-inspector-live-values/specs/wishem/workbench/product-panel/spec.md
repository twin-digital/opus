# Spec Delta

## ADDED Requirements

### Requirement: The inspector shows the live values during a run

While the construct `play` runs or is paused, and the select `Model` is `Game`, each field row of the inspector SHALL show the value of its field in the part `store` of the stage link as its main value. The row SHALL show a new live value in one second. A row of a component that the part `store` does not hold SHALL show the saved value.

#### Scenario: A script changes the count

- **WHEN** the sample product runs, the item `Counter, Color` is selected, and the script `Count` adds 1 to `count` on each tick
- **THEN** in one second the row `count` shows a live count that is more than `0`

#### Scenario: A step changes the live value

- **WHEN** the product is paused, and the designer presses `Step`
- **THEN** the row `count` shows the count of the new tick

#### Scenario: A step back changes the live value

- **WHEN** the product is paused after some ticks, and the designer presses `Step back`
- **THEN** the row `count` shows the count of the earlier tick

### Requirement: A row shows the saved value when the live value is different

While the inspector shows live values, a row whose live value is different from the saved value SHALL show the saved value as a second, smaller text `Saved value: <value>` below the control. A row whose two values are equal SHALL show no second text. The text of a value SHALL be `no value` when the field has no value, and `<n> items` for a list.

#### Scenario: The live count and the saved count are different

- **WHEN** the product runs, the saved count is `0`, and the live count is `7`
- **THEN** the row `count` shows `7` in its control and the text `Saved value: 0`

#### Scenario: The two values are equal

- **WHEN** the product runs, and the saved color and the live color are both `#1d4ed8`
- **THEN** the row `color` shows `#1d4ed8` and no text `Saved value`

### Requirement: An edit during a run changes the saved model and the game

While the inspector shows live values, a commit of a row SHALL send the same input to the store of the panel as with no run. The running game SHALL get the new value. After Stop, the row SHALL show the new value.

#### Scenario: The designer sets the color during a run

- **WHEN** the product runs, and the designer sets `color` to `#ff0000` and presses Enter
- **THEN** the page sends one `product/set-field` input, the stage shows the new color, `state.json` holds `#ff0000`, and after Stop the row `color` shows `#ff0000`

### Requirement: A row keeps the live value on request

A row that shows the text `Saved value` SHALL have the button `Keep live value`. A press SHALL send one `product/set-field` input with the live value, or one `product/clear-field` input when the live field has no value. The row SHALL show the state of this change as for a commit of the row.

#### Scenario: The designer keeps the live count

- **WHEN** the product runs, the row `count` shows `Saved value: 0`, and the designer presses `Keep live value`
- **THEN** the page sends one `product/set-field` input with the live count, and `state.json` holds that count

#### Scenario: The workbench refuses the keep

- **WHEN** the designer presses `Keep live value`, and the workbench refuses the change
- **THEN** the row shows `The value is not saved.` and the reason, in an element with the role `alert`

### Requirement: The names of the live value and the saved value

While the inspector shows live values, the control of a row SHALL have the description `Live value` in its accessible description. The text `Saved value: <value>` SHALL be in the accessible description of the control. The button `Keep live value` SHALL have the accessible name `Keep live value of <field label>`.

#### Scenario: A screen reader reads the row count

- **WHEN** the product runs, and the live count is different from the saved count
- **THEN** the accessible description of the control of `count` holds `Live value` and `Saved value: 0`

### Requirement: The run mark shows during a run

While the construct `play` runs or is paused, and the select `Model` is `Game`, the product panel SHALL show the run mark above the list, and the inspector SHALL have a border in the color `info`. The mark SHALL have the text `Running: the inspector shows live values.` or `Paused: the inspector shows live values.`, and the text `An edit changes the saved model and the running game.`.

#### Scenario: The mark while the product runs

- **WHEN** the designer presses `Run`
- **THEN** the product panel shows `Running: the inspector shows live values.`

#### Scenario: The mark while the product is paused

- **WHEN** the designer presses `Pause`
- **THEN** the product panel shows `Paused: the inspector shows live values.`

### Requirement: The inspector shows the saved values with no run

When the construct `play` is stopped, is starting, or failed, or the select `Model` is `Workbench (tools)`, the product panel SHALL show no run mark, and the inspector SHALL show the saved values with no text `Saved value` and no button `Keep live value`.

#### Scenario: After Stop

- **WHEN** the product runs, the live count is `7`, and the designer presses `Stop`
- **THEN** the row `count` shows the saved count `0`, and the product panel shows no run mark

#### Scenario: The workbench model during a run

- **WHEN** the product runs, and the designer selects the model `Workbench (tools)`
- **THEN** the product panel shows no run mark, and each row shows the value of the part `store` of the page
