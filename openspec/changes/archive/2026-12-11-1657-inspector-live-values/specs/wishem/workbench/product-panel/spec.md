# Spec Delta

## ADDED Requirements

### Requirement: The inspector shows the live values during a run

The run mode of the panel is on while the construct `play` runs or is paused, the select `Model` is `Game`, and the stage link has a port. In the run mode, each field row of the inspector of an entity SHALL show the value of its field in the part `store` of the stage link as its main value. The row SHALL show a new live value in one second. A row of a component that the part `store` does not hold SHALL show the saved value.

#### Scenario: A script changes the count

- **WHEN** the sample product runs, the item `Counter, Color` is selected, and the script `Count` adds 1 to `count` on each tick
- **THEN** in one second the row `count` shows a live count that is more than `0`

#### Scenario: A step changes the live value

- **WHEN** the product is paused, and the designer presses `Step`
- **THEN** the row `count` shows the count of the new tick

#### Scenario: A step back changes the live value

- **WHEN** the product is paused after some ticks, and the designer presses `Step back`
- **THEN** the row `count` shows the count of the earlier tick

#### Scenario: The stage link connects

- **WHEN** the construct `play` runs, and the stage link connects and has no port
- **THEN** the product panel shows no run mark, and each row shows the saved value

#### Scenario: An asset during a run

- **WHEN** the panel is in the run mode, and the designer selects the asset `ring`
- **THEN** each row of `ring` shows its saved value, with no text `Saved value` and no button `Keep live value`

### Requirement: The shown value of a row

The shown value of a field row of an entity SHALL be its live value in the run mode (see "The inspector shows the live values during a run"), and else the value of its field in the model of the panel. The shown value of a row of an asset SHALL be the value of its field in the model of the panel.

#### Scenario: The shown value during a run

- **WHEN** the panel is in the run mode, the saved count is `0`, and the live count is `7`
- **THEN** the shown value of the row `count` is `7`

#### Scenario: The shown value with no run

- **WHEN** the construct `play` is stopped, and the saved count is `0`
- **THEN** the shown value of the row `count` is `0`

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

In the run mode (see "The inspector shows the live values during a run"), the product panel SHALL show the run mark above the list, and the inspector SHALL have a border in the color `info`. The mark SHALL have the text `Running: the inspector shows live values.` or `Paused: the inspector shows live values.`, and the text `An edit changes the saved model and the running game.`.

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

### Requirement: The use of each part of the product panel

The product panel SHALL read `store` and `asset-files` only for the model `Workbench (tools)` and for the options of a `component` field of the workbench, and `bytes` and `product-bytes` only for the asset header (see "The header reads one entry of the byte index"). It SHALL read `constructs` only for the run status of `play`, and the part `store` of the stage link only in the run mode (see "The inspector shows the live values during a run").

#### Scenario: The run status from the part constructs

- **WHEN** the entry `play` of the part `constructs` has the status `Paused`, and the select `Model` is `Game`
- **THEN** the product panel shows `Paused: the inspector shows live values.`

#### Scenario: The live model from the stage link

- **WHEN** the panel is in the run mode, and the part `store` of the stage link holds the count `7`
- **THEN** the row `count` shows `7`

#### Scenario: No read of the stage link with no run

- **WHEN** the construct `play` is stopped, and the stage link is `down` and keeps a part `store` with the count `7`
- **THEN** the row `count` shows the saved count, and the panel shows no run mark

### Requirement: The value of a row after the outcome of a change

After a rejection, a text field SHALL keep the text of the designer. A text field with no focus is the exception. After a rejection, a check box and a select of a value SHALL show the shown value of the row (see "The shown value of a row"). After an accepted change, the row SHALL show the shown value of the row.

#### Scenario: A refused check box during a run

- **WHEN** the panel is in the run mode, the live value of a `boolean` field is off, the designer checks its check box, and the workbench refuses the change
- **THEN** the check box is not checked, and the row shows `The value is not saved.` and the reason

#### Scenario: An accepted change during a run

- **WHEN** the panel is in the run mode, and the workbench accepts a commit of `color` with `#ff0000`
- **THEN** the row `color` shows the live value `#ff0000`

### Requirement: The callout of the workbench model

With the model `Workbench (tools)`, the product panel SHALL show at its top a callout of the variant `warning` with the text `These are the entities of the workbench itself. A change here changes the tool and not the game.` With `Game`, the panel SHALL NOT show the callout.

#### Scenario: The callout during a run

- **WHEN** the product runs, and the designer selects `Workbench (tools)`
- **THEN** the panel shows the callout of the workbench model and no run mark

## MODIFIED Requirements

### Requirement: A row shows the state of its change

While a change waits for its outcome, the control of the row SHALL be read-only or disabled and SHALL have `aria-busy="true"`, and the row SHALL show the mono label `Saving`. After a rejection, the row SHALL show `The value is not saved.` and the reason, in an element with the role `alert`. The requirement "The value of a row after the outcome of a change" gives the value of the row. When a check box or a select of a value had the focus at the change, the focus SHALL return to it after the outcome. The focus SHALL stay on a different element that took it while the change waited.

#### Scenario: The workbench does not run

- **WHEN** the process of the workbench stopped, and the designer types a new count and presses Enter
- **THEN** the row shows `The value is not saved. The workbench does not run. Start it, and try again.`, and the text field keeps the new count

#### Scenario: A refused check box

- **WHEN** the check box of a `boolean` field is not checked, the designer checks it, and the workbench refuses the change
- **THEN** the check box is not checked, and the row shows `The value is not saved.` and the reason

#### Scenario: The focus after a refused choice

- **WHEN** a select of a value has the focus, the designer selects a different option, and the workbench refuses the change
- **THEN** the focus is on the select

### Requirement: Escape restores the value

Escape in a text field SHALL restore the shown value of the row (see "The shown value of a row"), SHALL clear the state "not saved", and SHALL send no input. The focus SHALL stay in the text field.

#### Scenario: Escape

- **WHEN** the designer types `99` in the row `count` and presses Escape
- **THEN** the row shows the count of the part `product`, and the page sends no input

#### Scenario: Escape during a run shows the live value

- **WHEN** the panel is in the run mode, the saved count is `0`, the live count is `7`, and the designer types `99` in the row `count` and presses Escape
- **THEN** the row shows the live count `7` and the text `Saved value: 0`, and the page sends no input

### Requirement: A change of the value while the designer types

While a text field holds text that the designer did not commit, a change of the shown value of the row (see "The shown value of a row") SHALL NOT replace that text. After the commit or Escape, the row SHALL show the shown value of the row.

#### Scenario: A hand edit while the designer types

- **WHEN** the designer types `12` in the row `count` and does not commit, and a hand edit sets the count to `5`
- **THEN** the text field still holds `12`, and after Escape it shows `5`

#### Scenario: A tick while the designer types

- **WHEN** the panel is in the run mode, the designer types `12` in the row `count` and does not commit, and a tick sets the live count to `8`
- **THEN** the text field still holds `12`, and after Escape it shows the live count

### Requirement: A text field with no focus shows the value of the model

This requirement applies to the text field of each field type that takes text: `string`, `number`, and `bytes`. When a text is not saved, and the field does not have the focus, the field SHALL show the shown value of the row. The row SHALL then show `"<text>" is not saved.` and the reason, in an element with the role `alert`, where `<text>` is the text that is not saved, with a `\` before each `"` and each `\`. The alert SHALL stay until the next edit of the field or Escape in the field.

#### Scenario: The focus leaves a text that is not a number

- **WHEN** the row `count` holds `0`, and the designer types `abc` and clicks out of the field
- **THEN** the text field shows `0`, the row shows `"abc" is not saved. Type a number.`, and the page sends no input

#### Scenario: A refusal after the focus left

- **WHEN** the designer types `ring.png` in the row of a `bytes` field, moves the focus out of the field, and the store refuses the text
- **THEN** the text field shows the value of the model, and the row shows `"ring.png" is not saved.` and the problem of the store

#### Scenario: Escape after the focus left

- **WHEN** the row shows `"abc" is not saved. Type a number.`, and the designer presses Escape in the field
- **THEN** the text field shows the value of the model, and the alert leaves

#### Scenario: The next edit

- **WHEN** the row shows `"abc" is not saved. Type a number.`, and the designer types `7` and presses Enter
- **THEN** the alert leaves, and the page sends one `set-field` input with the number `7`

#### Scenario: The focus leaves a text during a run

- **WHEN** the panel is in the run mode, the live count is `7`, and the designer types `abc` in the row `count` and clicks out of the field
- **THEN** the text field shows the live count, and the row shows `"abc" is not saved. Type a number.`

### Requirement: The select Model selects the model of the panel

The product panel SHALL show the select `Model` above the entity list, with the options `Game` and `Workbench (tools)`. The first value SHALL be `Game`, also after a reload of the page. With `Game`, the list, the inspector, and the assets section SHALL show the part `product`, except the live values of the inspector in the run mode. With `Workbench (tools)`, they SHALL show the part `store`. The requirement "The callout of the workbench model" gives the callout. A change of the select SHALL clear the selection of the entity.

#### Scenario: The workbench model

- **WHEN** the designer selects `Workbench (tools)` in the select `Model`
- **THEN** the list shows each entity of the part `store`, and the inspector shows the zero state

#### Scenario: Back to the product

- **WHEN** an entity of the workbench is selected, and the designer selects `Game`
- **THEN** the list shows the entities of the part `product`, and no entity is selected

#### Scenario: The callout of the workbench model

- **WHEN** the designer selects `Workbench (tools)` in the select `Model`
- **THEN** the panel shows at its top the callout `These are the entities of the workbench itself. A change here changes the tool and not the game.`

#### Scenario: No callout with the model Game

- **WHEN** the select `Model` is `Workbench (tools)`, and the designer selects `Game`
- **THEN** the panel shows no callout

#### Scenario: A reload of the page

- **WHEN** the select `Model` is `Workbench (tools)`, and the designer reloads the page
- **THEN** the select `Model` is `Game`, and the panel shows no callout

#### Scenario: The assets of the workbench model

- **WHEN** the workbench model has no asset, the product has one asset, and the designer selects `Workbench (tools)`
- **THEN** the assets section shows `No assets yet.`, and after a change back to `Game` it shows the asset of the product

### Requirement: The parts that the product panel reads

The product panel SHALL read only the parts `product`, `store`, `constructs`, `product-asset-files`, `asset-files`, `product-bytes`, and `bytes` of the page port and the part `store` of the stage link. The requirement "The use of each part of the product panel" limits the reads. It SHALL read the parts of the asset files only for the label of an asset. A part of the asset files that is missing or not valid SHALL give no path.

#### Scenario: A part of the asset files that is not valid

- **WHEN** the part `product-asset-files` is not valid, and an asset of the product has no name and only an `Image` component
- **THEN** the assets section shows the asset with the label `Image`

#### Scenario: A late entry of the byte index

- **WHEN** the selected asset of the product has an image hash with no entry in `product-bytes`, and a client of the link sends `product-bytes/add` for that hash with `image/png`, width 2, and height 2
- **THEN** the header shows `image/png` and `2 × 2 px` with no reload
