# wishem/workbench/product-panel Specification

## Purpose

Defines the product panel: the tool of the workbench page that lists the entities of the mounted product and changes the field values of one entity, through inputs to the workbench construct.

## Requirements

### Requirement: The page shows the product panel when a product is mounted

When the joined state of the link has the part `product`, the page SHALL show the product panel in the space below the pictures of the views. With no part `product`, the page SHALL NOT show it.

#### Scenario: A workbench with the sample product

- **WHEN** the workbench runs with the sample product mounted, and a web browser opens the page
- **THEN** the page shows the app bar, and below it the product panel with the select `Model` at `Game`, one entity in the list, and the assets section with `No assets yet.`

#### Scenario: A workbench with no product

- **WHEN** the workbench runs with no product, and a web browser opens the page
- **THEN** the page shows the app bar and the zero state, and no product panel and no callout

### Requirement: The list shows each entity of the product

The product panel SHALL show one item for each entity of the model of the panel, in the order of the entities. Each item SHALL show the name of the entity (see "The name of an entity and the text of an asset") and the short form of its ID. The short form SHALL be the first 10 characters of the ID.

#### Scenario: The sample entity

- **WHEN** the product panel shows the sample product
- **THEN** the list has one item with the name `Counter, Color` and the short ID `e_99969ed3`

#### Scenario: A product with no entity

- **WHEN** the model of the panel has no entity
- **THEN** the list shows the zero state with the text `No entities yet.`

### Requirement: The list follows the part product

After each input that changes the model of the panel, the product panel SHALL show the new entities and the new values. The person SHALL NOT need to reload the page. The selection SHALL stay on the same entity ID while that entity exists. When the selected entity is removed, the panel SHALL clear the selection.

#### Scenario: A hand edit adds an entity

- **WHEN** the panel shows the sample product, and a person adds a second entity to the `state.json` of the product folder
- **THEN** the list shows two items, and the selection does not change

#### Scenario: A hand edit removes the selected entity

- **WHEN** the designer selected an entity, and a hand edit removes that entity
- **THEN** the list does not show it, and the inspector shows the text `Select an entity to change it.`

### Requirement: The inspector shows the selected entity

When no entity and no asset is selected, the inspector SHALL show the zero state with the text `Select an entity or an asset to change it.`. When an entity is selected, the inspector SHALL show its name and its full ID, and one group for each of its components, in the order of the components. Each group SHALL show the label of the component type and one row for each field of the component type, in the order of the fields, also for a field with no value.

#### Scenario: The sample entity is selected

- **WHEN** the designer selects the item `Counter, Color`
- **THEN** the inspector shows the group `Counter` with the row `count` and the value `0`, and then the group `Color` with the row `color` and the value `#1d4ed8`

#### Scenario: A field with no value

- **WHEN** the component of the selected entity has no value for a field of its component type
- **THEN** the row of that field shows an empty control and the text `no value`

#### Scenario: No selection

- **WHEN** the product panel shows a model, and the designer has selected no entity and no asset
- **THEN** the inspector shows the zero state `Select an entity or an asset to change it.`

### Requirement: Each field type has its control

A row SHALL show a control for the type of its field. A `string` field SHALL have the catalog text area (see "A string field keeps its line breaks"). A `number` field SHALL have a text field with the number in decimal form. A `boolean` field SHALL have a check box. A `reference` field SHALL have a select of the entities of the model of the panel, with the name and the short ID of each. A `reference-list` field SHALL have the list control. A `component` field SHALL have a select of the components, and an `asset` field one of the assets, that meet its requirement.

#### Scenario: A reference field

- **WHEN** the selected entity has a `reference` field, and the product has two entities
- **THEN** the row of the field shows a select with two options, and the option of the entity that the field names is selected

#### Scenario: A reference-list field

- **WHEN** the selected entity has a `reference-list` field that holds the IDs of `goat` and `owl`
- **THEN** the row of the field shows the list control with two items, `goat` first

#### Scenario: A component field

- **WHEN** the selected entity has a `component` field
- **THEN** the row of the field shows a select of the components that meet the requirement of the field

#### Scenario: An asset field

- **WHEN** the selected entity has an `asset` field, and the model has two assets that meet its requirement
- **THEN** the row of the field shows a select of the assets that meet the requirement of the field, with two options, and the option of the asset that the field names is selected

### Requirement: A string field keeps its line breaks

A `string` field SHALL have the catalog text area, with one row for each line of the value, from 1 to 12 rows. Shift+Enter in the text area SHALL add a line break. A paste SHALL keep each line break of the pasted text. A commit SHALL keep each line break that the designer did not remove. When the value has a CR LF line break, a commit SHALL write each line break as CR LF. Else a commit SHALL write each line break as LF. A commit of a text that is equal to the value, when each line break is read as LF, SHALL send no input.

#### Scenario: An edit of one character

- **WHEN** a `string` field holds `abc`, a line break, and `def`, and the designer changes `e` to `X` and presses Enter
- **THEN** the page sends one `set-field` input with `abc`, a line break, and `dXf`

#### Scenario: A new line

- **WHEN** the designer presses Shift+Enter in the text area
- **THEN** the text area gets a line break, and the page sends no input

#### Scenario: The first line break

- **WHEN** a `string` field holds `abc`, and the designer puts the caret after `abc`, presses Shift+Enter, types `def`, and presses Enter
- **THEN** the page sends one `set-field` input with `abc`, a line break, and `def`

#### Scenario: A paste of many lines

- **WHEN** a `string` field is empty, and the designer pastes `ab`, a line break, and `cd`, and presses Enter
- **THEN** the page sends one `set-field` input with `ab`, a line break, and `cd`

### Requirement: A commit sends one set-field input to the product

A commit in a row SHALL send one `<store>/set-field` input through the input port of the page, with the ID of the component, the field, and the new value. In a text field, Enter or a move of the focus out of the field SHALL commit. In a check box and in a select, a change SHALL commit. A commit of a value that is equal to the current value SHALL send no input. The hub SHALL record the input with the source of the input subsystem of the page.

#### Scenario: A new count

- **WHEN** the designer selects the sample entity, types `7` in the row `count`, and presses Enter
- **THEN** the hub applies one `product/set-field` input with the value `7` as a number, its source is `page-<hex>-input`, and the `state.json` of the product folder holds the count `7`

#### Scenario: A new color while a product construct runs

- **WHEN** a product construct `play` runs, and the designer commits `#b91c1c` in the row `color`
- **THEN** the `state.json` of the product folder holds `#b91c1c`, and the part `store` of `play` holds `#b91c1c`

#### Scenario: The same value

- **WHEN** the designer moves the focus out of the row `count` with no change of its text
- **THEN** the page sends no input

#### Scenario: The second of two components of one type

- **WHEN** the selected entity has two `Color` components, and the designer commits `#15803d` in the row `color` of the second group
- **THEN** the hub applies one `product/set-field` input with the ID of the second component, and the first group still shows its color

### Requirement: A number field sends only a number

A commit in the text field of a `number` field SHALL send the value as a JSON number. When the text does not give a finite number, the row SHALL send no input, and SHALL show the state "not saved" with the reason `Type a number.`.

#### Scenario: Text that is not a number

- **WHEN** the designer types `ten` in the row `count` and presses Enter
- **THEN** the page sends no input, the row shows `The value is not saved. Type a number.`, and the text field with the focus holds `ten`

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

### Requirement: A rewind of the workbench is an undo of a change in the panel

A change that the product panel sends SHALL be an input of the record of the workbench construct. A rewind of the workbench construct to the sequence number before that input SHALL restore the value in the panel and in the `state.json` of the model folder of the panel.

#### Scenario: Undo of a count

- **WHEN** the designer commits the count `7`, and a client of the link sends `hub/rewind` with the sequence number before that input
- **THEN** the row `count` shows `0`, and the `state.json` of the product folder holds the count `0`

### Requirement: A row clears the value of its field

Each row SHALL show a button with the label `Clear` and the accessible name `Clear <label of the field>`, for each field type. A press SHALL send one `<store>/clear-field` input through the input port of the page, with the ID of the component and the field. The hub SHALL record the input with the source of the input subsystem of the page. After an accepted clear, the row SHALL show an empty control and the text `no value`.

#### Scenario: The count is cleared

- **WHEN** the designer selects the sample entity and presses the button `Clear count`
- **THEN** the hub applies one `product/clear-field` input for the field `count`, its source is `page-<hex>-input`, the row `count` shows an empty text field and `no value`, and the `state.json` of the product folder holds no value for `count`

#### Scenario: A reference is cleared

- **WHEN** the selected entity has a `reference` field that names a different entity, and the designer presses its button `Clear`
- **THEN** the select of the row shows `No value`, and the hub then accepts `product/remove-entity` for the entity that the field named

#### Scenario: A boolean is cleared

- **WHEN** a `boolean` field holds `false`, and the designer presses its button `Clear`
- **THEN** the check box is not checked, and the row shows `no value`

#### Scenario: A clear while a product construct runs

- **WHEN** a product construct `play` of the sample product is paused with a count of `25`, and the designer clears the row `color`
- **THEN** the part `store` of `play` holds no value for `color`, and it still holds the count `25`

### Requirement: The Clear button is disabled when it can do nothing

The button `Clear` of a row SHALL be disabled when the field has no value, while a change of the row waits for its outcome, and when the page has no input port. A disabled button SHALL keep the focus and SHALL send no input. After an accepted clear, the focus SHALL stay on the button.

#### Scenario: A field with no value

- **WHEN** the row of a field with no value is shown
- **THEN** its button `Clear` has `aria-disabled="true"`, and a press sends no input

#### Scenario: The focus after a clear

- **WHEN** the designer presses the button `Clear count` with the keyboard, and the hub accepts the input
- **THEN** the focus is on the button `Clear count`, and the button is disabled

#### Scenario: A clear while the row saves

- **WHEN** a change of the row waits for its outcome
- **THEN** its button `Clear` is disabled

### Requirement: A row shows the state of a clear

While a clear waits for its outcome, the row SHALL show the state "saving" of the requirement "A row shows the state of its change". After a rejection, the row SHALL keep the value of the model of the panel and SHALL show `The value is not cleared.` and the reason, in an element with the role `alert`. A later accepted change or clear of the row SHALL remove the alert.

#### Scenario: The workbench does not run

- **WHEN** the process of the workbench stopped, and the designer presses the button `Clear count`
- **THEN** the row shows `The value is not cleared. The workbench does not run. Start it, and try again.`, and the text field still holds the count

### Requirement: A rewind of the workbench is an undo of a clear

A clear that the product panel sends SHALL be an input of the record of the workbench construct. A rewind of the workbench construct to the sequence number before that input SHALL restore the value in the panel and in the `state.json` of the model folder of the panel.

#### Scenario: Undo of a cleared count

- **WHEN** the designer clears the count `0`, and a client of the link sends `hub/rewind` with the sequence number before that input
- **THEN** the row `count` shows `0`, and the `state.json` of the product folder holds the count `0`

### Requirement: A list of references has a list control

The list control SHALL show one item for each ID of the value, in the order of the value, with the name and the short ID of the entity and a button `Remove`. Below the items, it SHALL show a select of the entities of the model of the panel that the list does not hold, and a button `Add`. An empty list SHALL show the text `empty list`, and an omitted field SHALL show the text `no value`.

#### Scenario: A deck of two cards in a product of four entities

- **WHEN** the selected entity `deck` has a `reference-list` field that holds the IDs of `goat` and `owl`, and the product also has the entity `wolf`
- **THEN** the row shows the items `goat` and `owl`, each with a button `Remove`, and a select whose options are `deck` and `wolf`

#### Scenario: The list holds each entity

- **WHEN** the list holds the ID of each entity of the product
- **THEN** the select and the button `Add` are disabled

### Requirement: A change of a list sends one list input to the product

The button `Add` SHALL send one `<store>/add-reference` input with the ID of the component, the field, and the ID of the selected option. The button `Remove` of an item SHALL send one `<store>/remove-reference` input with the ID of that item. The row SHALL show the state of the change by the requirement "A row shows the state of its change". The hub SHALL record the input with the source of the input subsystem of the page.

#### Scenario: A third card

- **WHEN** the designer selects `wolf` in the select of the row `cards` and activates `Add`
- **THEN** the hub applies one `product/add-reference` input with the ID of `wolf`, its source is `page-<hex>-input`, the row shows three items with `wolf` last, and the `state.json` of the product folder holds the three IDs in that order

#### Scenario: A card is removed

- **WHEN** the designer activates `Remove` of the item `owl`
- **THEN** the hub applies one `product/remove-reference` input with the ID of `owl`, and the row shows the other items in their order

#### Scenario: A hand edit of the order

- **WHEN** the row shows `goat` and then `owl`, and a hand edit of the `state.json` of the product folder reverses the list
- **THEN** the row shows `owl` and then `goat`, and the person does not reload the page

#### Scenario: A removal of an entity in a list

- **WHEN** a client of the link sends `product/remove-entity` for `goat`, and the list of `deck` holds `goat`
- **THEN** the hub refuses the input, and the row still shows `goat`

#### Scenario: Undo of a removal from the list

- **WHEN** the designer removes `owl` from the list, and a client of the link sends `hub/rewind` with the sequence number before that input
- **THEN** the row shows `owl` again, and the `state.json` of the product folder holds the ID of `owl`

### Requirement: A check box sets the flag enabled

The check box `Enabled` of the entity SHALL show the flag `enabled` of the entity, and a change SHALL send one `<store>/set-entity-enabled` input with the ID of the entity and the new value. The check box `Enabled` of a component SHALL show the flag of the component, and a change SHALL send one `<store>/set-component-enabled` input with the ID of the component and the new value. The hub SHALL record the input with the source of the input subsystem of the page.

#### Scenario: A component is disabled

- **WHEN** the designer selects the sample entity and clears the check box `Enabled` of the `Color` group
- **THEN** the hub applies one `product/set-component-enabled` input with the ID of the `Color` component and `false`, its source is `page-<hex>-input`, the check box is not checked, and the `state.json` of the product folder holds `"enabled": false` for that component

#### Scenario: An entity is disabled

- **WHEN** the designer clears the check box `Enabled` of the sample entity
- **THEN** the hub applies one `product/set-entity-enabled` input with `false`, the list item shows the badge `Disabled`, and the check boxes of the components keep their values

#### Scenario: A disabled component while a product construct runs

- **WHEN** a product construct `play` of the sample product runs with its views on the stage, and the designer clears the check box `Enabled` of the `Color` group
- **THEN** the stage draws no picture of the `Color` component, and the part `store` of `play` holds `enabled: false` for that component

#### Scenario: A hand edit of the flag

- **WHEN** the panel shows the sample entity, and a hand edit of the `state.json` of the product folder sets `enabled` of the `Counter` component to `false`
- **THEN** the check box `Enabled` of the `Counter` group is not checked, and the person does not reload the page

### Requirement: The names of a check box Enabled

The check box `Enabled` of the entity SHALL have the accessible name `Entity enabled`. The check box of a component SHALL have the accessible name `<label of the component type> <short ID of the component> enabled`.

#### Scenario: The names

- **WHEN** the designer selects the sample entity
- **THEN** the inspector has a check box with the name `Entity enabled`, and check boxes with the names `Counter <short ID> enabled` and `Color <short ID> enabled`

### Requirement: A rewind of the workbench is an undo of a change of a flag

A change of a flag that the product panel sends SHALL be an input of the record of the workbench construct. A rewind of the workbench construct to the sequence number before that input SHALL restore the flag in the panel and in the `state.json` of the model folder of the panel.

#### Scenario: Undo of a disabled component

- **WHEN** the designer clears the check box `Enabled` of the `Color` group, and a client of the link sends `hub/rewind` with the sequence number before that input
- **THEN** the check box `Enabled` of the `Color` group is checked, and the `state.json` of the product folder holds `"enabled": true` for that component

### Requirement: The list marks a disabled entity

The list SHALL show one label for each component in the name, also for two components of one type. An entity with `enabled: false` SHALL show the badge `Disabled` after its name.

#### Scenario: Two components of one type

- **WHEN** the sample entity has the components `Counter`, `Color`, and a second `Color`, in this order
- **THEN** its item has the name `Counter, Color, Color`

#### Scenario: A disabled entity

- **WHEN** the sample entity has `enabled: false`
- **THEN** its item shows the name `Counter, Color` and the badge `Disabled`

### Requirement: A check box Enabled shows the state of its change

While a change waits for its outcome, the check box SHALL be disabled and SHALL have `aria-busy="true"`. After a rejection, the check box SHALL show the flag of the model of the panel, and a line below it SHALL show `The change is not saved.` and the reason, in an element with the role `alert`. With no input port, the check box SHALL be disabled.

#### Scenario: The workbench does not run

- **WHEN** the process of the workbench stopped, and the designer clears the check box `Enabled` of the `Color` group
- **THEN** the check box is checked again, and the line shows `The change is not saved. The workbench does not run. Start it, and try again.`

### Requirement: The inspector shows the ID and the flag of each component

The inspector SHALL show the check box `Enabled` of the selected entity. Each group SHALL show the short form of the ID of its component, the first 10 characters, and the check box `Enabled` of the component.

#### Scenario: Two components of one type

- **WHEN** the selected entity has two `Color` components with the colors `#1d4ed8` and `#b91c1c`
- **THEN** the inspector shows two groups `Color`, each with the short ID of its own component, the first with `#1d4ed8` and the second with `#b91c1c`

### Requirement: The inspector shows the fault of a script on its component

While the part `update` of the stage link of `play` holds a fault, and the selected entity has the component of the fault, the group of that component SHALL show a callout of the variant `danger` with the title `Script error` and the text `The script <name> failed at the event <event>: <message>`. The callout SHALL come after the checkbox `Enabled` of the group and before its rows. No other group SHALL show it.

#### Scenario: A fault of the color

- **WHEN** the handler of `time/advance` of `Color` throws `Error('boom')` for the `Color` component of the sample entity, and the designer selects the sample entity
- **THEN** the group of the `Color` component shows the callout `Script error` with the text `The script Color failed at the event time/advance: boom`, and the group of the `Counter` component shows no callout

#### Scenario: The fault goes

- **WHEN** the callout shows, and the designer presses `Resume` or `Stop`
- **THEN** the callout goes

#### Scenario: No stage link

- **WHEN** `play` does not run
- **THEN** no group shows the callout

### Requirement: The list marks the entity of a fault

While the part `update` of the stage link of `play` holds a fault, the item of the entity of the fault SHALL show the badge `Script error` of the variant `danger`, after the name. The name of the item SHALL hold the text of the badge, so that a screen reader reads it.

#### Scenario: The sample entity

- **WHEN** the part `update` of `play` holds a fault of the component `c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94`
- **THEN** the item `Counter, Color` shows the badge `SCRIPT ERROR`, and the accessible name of the item holds `Script error`

### Requirement: The model of the panel and its store

The model of the panel SHALL be the part `product` when the select `Model` is `Game`, and the part `store` when the select is `Workbench (tools)`. The store of the panel SHALL be `product` with `Game`, and `store` with `Workbench (tools)`. The model folder of the panel SHALL be the product folder with `Game`, and the model folder of the workbench with `Workbench (tools)`. In each requirement of the product panel, `<store>/<operation>` SHALL be the input of that operation to the store of the panel.

#### Scenario: A clear in the workbench model

- **WHEN** the select `Model` is `Workbench (tools)`, and the designer presses the button `Clear target` of the `Generator` entity
- **THEN** the page sends one `store/clear-field` input, and no `product/clear-field` input

#### Scenario: A clear in the product model

- **WHEN** the select `Model` is `Game`, and the designer presses the button `Clear count` of the sample entity
- **THEN** the page sends one `product/clear-field` input, and no `store/clear-field` input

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

### Requirement: A change of the workbench model goes to the store store

With the model `Workbench (tools)`, each change of the panel, other than an import of a file, SHALL send the input of the same operation to the store `store`: `store/set-field`, `store/clear-field`, `store/add-reference`, `store/remove-reference`, `store/set-entity-enabled`, or `store/set-component-enabled`. The hub SHALL record the input with the source of the input subsystem of the page, and a rewind of the workbench construct to the sequence number before it SHALL restore the value.

#### Scenario: A commit in the workbench model

- **WHEN** the model is `Workbench (tools)`, and the designer commits a new value in a row
- **THEN** the page sends one `store/set-field` input, and no `product/set-field` input

#### Scenario: An undo of a change of the workbench model

- **WHEN** the designer changes a `component` field of the workbench from `C1` to `C2`, and the workbench construct rewinds to the sequence number before that input
- **THEN** the row shows `C1` again

#### Scenario: An undo of a clear of the workbench model

- **WHEN** the designer clears a `component` field of the workbench that holds `C1`, and the workbench construct rewinds to the sequence number before that input
- **THEN** the row shows `C1` again, and the `state.json` of the workbench model folder holds `C1`

### Requirement: A component field has a select of the components that meet its requirement

A `component` field SHALL have a select with one option for each component that meets its requirement: of the part `product` for a field of the product, and of the parts `store` and `product` for a field of the workbench, in the groups `Workbench` and `Product`. An option SHALL give the component type label, the component short ID, and the owner: `in asset <asset text>`, or `in <entity name> · <entity short ID>`. A group with no option SHALL NOT show. A change of the select SHALL commit.

#### Scenario: Only the components that meet the requirement

- **WHEN** a field of the workbench requires `[{ "name": "image", "type": "bytes", "accept": "image/*" }]`, the product has a `Sprite` component of an asset with an image field and a `Caption` component with a string field `image`, and the part `product-asset-files` has no key for the asset
- **THEN** the group `Product` of the select holds the option `Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c`, and no option of `Caption`, `Counter`, or `Color`

#### Scenario: The row of a component field

- **WHEN** the selected entity has a `component` field
- **THEN** the row of the field shows a select, and the mono label `COMPONENT`

#### Scenario: An owner that is an entity

- **WHEN** a component that meets the requirement is the `Caption` component of the sample entity
- **THEN** its option is `Caption · c_1a2b3c4d in Counter, Color, Caption · e_99969ed3`

#### Scenario: A field with no value

- **WHEN** the `component` field has no value
- **THEN** the select shows the option `No value`, and the row shows `no value`

### Requirement: A reference that is not valid shows in an error state

When the value of a `component` field is a reference that is not valid, the row SHALL keep the value, SHALL show it as the selected option with the text `(not valid)`, SHALL mark the select as invalid, and SHALL show a line with the reason below the control. The row SHALL leave the error state when the reference is valid again: after a selection of a different component, after a clear, or after a change of the target that meets the requirement.

#### Scenario: A rename of the field of the target

- **WHEN** a person renames the field `image` of the type `Sprite` of the product to `picture`
- **THEN** the row of the workbench field shows the line `The reference is not valid: Sprite · c_9d8c7b6a has no field "image" of the type "bytes" that accepts "image/*". Select a different component.`, and the select has `aria-invalid="true"`

#### Scenario: The rename back

- **WHEN** the person renames the field `picture` back to `image`
- **THEN** the row shows no error line, and the select has no `aria-invalid`

#### Scenario: A rewind of the rename

- **WHEN** a `product/replace-model` renames the field `image` of the type `Sprite` to `picture`, and the workbench construct rewinds to the sequence number before that input
- **THEN** the part `product` has the label `image` again, the row shows no error line, the select has no `aria-invalid`, and the value of the field does not change

#### Scenario: The removal of the target

- **WHEN** a person removes the asset that holds the target
- **THEN** the row shows the line `The reference is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a. Select a different component.`, and the value of the field does not change

#### Scenario: A repair by a selection

- **WHEN** the row is in the error state, and the designer selects an option of the select
- **THEN** the page sends one `set-field` input with the ID of that component, and after its acceptance the row shows no error line

### Requirement: A refused write through a reference shows on the component of the script

When the panel shows the workbench model, and the hub refuses a change of the panel for a write through a reference, the row or the check box of that change SHALL show the problem of the refusal in its line with the role `alert`, in the group of the component of the script. The `component` field of the reference SHALL show the error state of a reference that is not valid.

#### Scenario: A change of the prompt

- **WHEN** the select `Model` is at `Workbench (tools)`, the target of `target` of the `Generator` component is gone, and the designer commits `c` in the row `prompt`
- **THEN** the row `prompt` shows the line `The script Generator cannot write through the reference "target" of the component c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b.`, and the row `target` shows its reason line

#### Scenario: The next change

- **WHEN** the line shows, a rewind gives the target back, and the designer commits `b` in the row `prompt`
- **THEN** the line goes, and the row `target` shows no reason line

### Requirement: The inspector shows the fault of a write through a reference

When the part `update` of `play` holds a fault of a write through a reference, the callout `Script error` of the group of the component of the script SHALL give the message of the fault, which names the reference and the reason.

#### Scenario: A removed asset

- **WHEN** `play` runs, the asset of the target of `target` of the `Painter` component is removed, and the designer selects the entity of `Painter`
- **THEN** the group of the `Painter` component shows the callout `Script error` with the text `The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a.`

### Requirement: A bytes field has a text field

A row of a `bytes` field SHALL have a text field of one line. A commit SHALL send the text as a string in one `<store>/set-field` input. The store checks the value.

#### Scenario: A bytes field

- **WHEN** the selected entity has a `bytes` field, and the designer commits `sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`
- **THEN** the hub applies one `product/set-field` input with that string

#### Scenario: A text that is not a hash

- **WHEN** the designer commits `ring.png` in the row of a `bytes` field
- **THEN** the page sends one `product/set-field` input with that text, the store refuses it, and the row shows `The value is not saved.` and the problem of the store

### Requirement: An asset field has a select of the assets that meet its requirement

The select of an `asset` field SHALL have one option for each asset of the model of the panel that has a component of the type `requires`, in the order of the model. With no `requires`, each asset SHALL be an option. The flag `enabled` SHALL NOT remove an option. The text of an option SHALL be the text of the asset (see "The name of an entity and the text of an asset"). A selection SHALL send one `<store>/set-field` input with the ID of the asset.

#### Scenario: A requirement

- **WHEN** the field `picture` has `requires` of the type `Image`, one asset has an `Image`, and one asset has only a `Sound`
- **THEN** the select has one option, the asset with the `Image`

#### Scenario: A selection

- **WHEN** the designer selects a second asset in the row
- **THEN** the page sends one `product/set-field` input with the ID of that asset, and a rewind to the sequence number before the input selects the first asset again

#### Scenario: A disabled asset

- **WHEN** the only asset with an `Image` has `enabled` `false`
- **THEN** the asset is an option

#### Scenario: A refused selection

- **WHEN** a different client removes the asset before the store applies the selection
- **THEN** the row shows `The value is not saved.` and the problem of the store, the value of the field does not change, and the select shows the value of the model of the panel

#### Scenario: A choice after a refused selection

- **WHEN** the designer selects the first asset in the list after that refusal
- **THEN** the page sends one `product/set-field` input with the ID of that asset

#### Scenario: A value that no option has

- **WHEN** the field has a string that no asset has as its ID, or that names an asset that does not meet the requirement
- **THEN** the selected option is disabled and shows the short ID of the string, or the text of that asset, and no asset option is selected

#### Scenario: No asset

- **WHEN** no asset meets the requirement, and the field has no value
- **THEN** the select has no asset option, and the row shows `no value`

### Requirement: The assets section shows each asset of the model

The product panel SHALL show an assets section below the entity list. The section SHALL show the assets of the model of the panel, in the order of the model, with the label of the asset, its short ID, a thumbnail, and its number of uses. The number of uses SHALL count each `asset` value, `asset-list` item, and `image-list` candidate of that model that names the asset. A disabled asset SHALL have the badge `Disabled`. An item SHALL select its asset. Only the import SHALL change a value.

#### Scenario: One asset with two uses

- **WHEN** two entities name the asset `ring` in an `asset` field, and `ring` has only an `Image` component, no name, and no key in the part of the asset files
- **THEN** the section shows one item with `Image`, the short ID of `ring`, its thumbnail, and `2 uses`

#### Scenario: An asset that an asset names

- **WHEN** one component of an asset names `ring`, and no entity does
- **THEN** the item of `ring` shows `1 use`

#### Scenario: No use

- **WHEN** no value names `ring`
- **THEN** the item of `ring` shows `0 uses`

#### Scenario: No asset

- **WHEN** the model of the panel has no asset
- **THEN** the section shows `No assets yet.`

#### Scenario: A different client adds an asset

- **WHEN** a different client sends `product/add-asset`
- **THEN** the section shows the new asset with no reload

#### Scenario: An asset in a list

- **WHEN** an `asset-list` field of one entity names `ring`, and an `asset` field of a different entity names `ring`
- **THEN** the item of `ring` shows `2 uses`

#### Scenario: The assets of the workbench with their images

- **WHEN** the workbench model has two assets with an `Image` component, a client of the link sends `store/add-asset` for a third one, and the designer selects `Workbench (tools)`
- **THEN** the section shows three items with a thumbnail each, in the order of the part `store`, with no reload

#### Scenario: A candidate of two items

- **WHEN** two items of the `images` of one entity name `first` as `candidate`, and an `asset-list` field of a different entity names `first`
- **THEN** the item of `first` in the assets section shows `3 uses`

#### Scenario: The import of hero.png

- **WHEN** the designer imports the file `hero.png` into a product whose import type has no value of a name field
- **THEN** the section shows a new item with the label `hero`

### Requirement: A thumbnail shows the image of an asset

The thumbnail of an asset SHALL show the bytes of its first `bytes` value whose field accepts an image media type, in the order of the components and of the fields of each definition. An image media type is an item of `accept` that is `*/*` or starts with `image/`. The page SHALL load the bytes only as an image, from `bytesUrl(hash)`. An asset with no such value SHALL show `no image`. A load that fails SHALL show `not shown`, and a new link SHALL load the image again.

#### Scenario: A hand edit of the file

- **WHEN** the panel shows the thumbnail of `H1`, 2 by 2 pixels, and a person saves an image of 3 by 1 pixels in the asset file
- **THEN** the thumbnail shows the image of `H2`, 3 by 1 pixels, with no reload

#### Scenario: Bytes that the workbench does not have

- **WHEN** the request for the bytes gets status 404
- **THEN** the thumbnail shows `not shown`, and the rest of the panel works

#### Scenario: An asset with only a sound

- **WHEN** the only `bytes` value of the asset is in a field that accepts `audio/*`
- **THEN** the thumbnail shows `no image`, and the page requests no bytes for it

#### Scenario: An SVG with a script

- **WHEN** the bytes are an SVG that holds a script
- **THEN** the thumbnail shows the picture, and the script does not run

#### Scenario: A new link

- **WHEN** the load of a thumbnail failed while the workbench was down, and the page opens a new link
- **THEN** the page requests the image again and shows it

### Requirement: The label of a component type opens its panel

In the legend of each group of the inspector, the label of the component type SHALL be a button with the name `<label>` and the description `Opens the component type panel`, so the name of the group stays `<label> <short ID>`. A press SHALL open the component type panel of that type, for the model of the product panel (see `wishem/workbench/component-type-panel`). With no part `agent`, the button SHALL still open the panel.

#### Scenario: Open the panel of Color

- **WHEN** the designer selects the sample entity and presses `Color` in the legend of the group `Color`
- **THEN** the component type panel of `Color` of the product shows in place of the product panel

#### Scenario: The name of the group

- **WHEN** the inspector has a button on the label of the component type `Color`
- **THEN** the group has the accessible name `Color <short ID>`, and the button has the name `Color` and the description `Opens the component type panel`

#### Scenario: The workbench model

- **WHEN** the select `Model` is `Workbench (tools)`, and the designer presses the label of a component type of the workbench in the inspector
- **THEN** the component type panel shows that type of the workbench

### Requirement: A list of assets has the list control of assets

The list control of assets SHALL show one item for each shown ID of the value, in the order of the value, with the thumbnail of the asset, the text of the asset, and a button `Remove`. Below the items, it SHALL show a select of the assets of the model of the panel that meet `requires` and that the list does not hold, and a button `Add`. An empty list SHALL show `empty list`, and an omitted field SHALL show `no value`. The flag `enabled` SHALL NOT remove an option.

#### Scenario: An asset-list field

- **WHEN** the selected entity has an `asset-list` field that holds the IDs of the assets `first` and `second`
- **THEN** the row of the field shows the list control of assets with two items, `first` first

#### Scenario: Two candidates and one more image

- **WHEN** the field `outputs` requires `Image` and holds `first` and `second`, and the model also has the asset `third` with an `Image` and the asset `tune` with only a `Sound`
- **THEN** the row shows the items `first` and `second`, each with a thumbnail and a button `Remove`, and a select whose only option is `third`

#### Scenario: The list holds each asset that meets the requirement

- **WHEN** the list holds each asset of the model that meets `requires`
- **THEN** the select and the button `Add` are disabled

#### Scenario: An item whose asset has no image

- **WHEN** an item names an asset with no `bytes` field that accepts an image
- **THEN** the thumbnail of the item shows `no image`

### Requirement: A change of a list of assets sends one list input

The button `Add` of the list control of assets SHALL send one `<store>/add-reference` input with the ID of the component, the field, and the ID of the selected asset. The button `Remove` of an item SHALL send one `<store>/remove-reference` input with the ID of that asset. The row SHALL show the state of the change by the requirement "A row shows the state of its change".

#### Scenario: A candidate is added in the workbench model

- **WHEN** the select `Model` is `Workbench (tools)`, and the designer selects `third` in the row `outputs` and activates `Add`
- **THEN** the hub applies one `store/add-reference` input with the ID of `third`, its source is `page-<hex>-input`, the row shows three items with `third` last, and the `state.json` of the model folder of the workbench holds the three IDs in that order

#### Scenario: An add that the store refuses

- **WHEN** a different client removes the asset `third` before the store applies the `Add` of `third`
- **THEN** the row shows `The value is not saved.` and the problem of the store, and the list does not change

### Requirement: A rewind of the workbench restores a list of assets

A rewind of the workbench construct to the sequence number before a list input SHALL restore the list in the row and in the `state.json` of the model folder of the panel.

#### Scenario: Undo of a removal from the list

- **WHEN** the designer removes `first` from the list, and a client of the link sends `hub/rewind` with the sequence number before that input
- **THEN** the row shows `first` again at the first position, and the `state.json` of the model folder of the panel holds the ID of `first`

### Requirement: A list of images shows its images and notes

The row of an `image-list` field SHALL show one item for each shown item of the value, in the order of the value. Each item SHALL show the image of its hash, the label and the short ID of its candidate (see "The label of an asset") or `no candidate`, and each note as its name and its value, in the order of the names, or `no notes`. An empty list SHALL show `empty list`, and an omitted field SHALL show `no value`.

#### Scenario: Two items

- **WHEN** the selected entity has the field `images` with two items: `H1` with the candidate `first` and no notes, and `H2` with no candidate and the notes `{ "dropped": "fills 40 %", "changed": 12 }`
- **THEN** the row shows two items, the first with the image of `H1`, the label of `first` (`first`, the stem of its asset file `assets/first.png`), `·`, and the short ID of `first`, and `no notes`, and the second with the image of `H2`, `no candidate`, `changed 12`, and then `dropped fills 40 %`

#### Scenario: An empty list

- **WHEN** the field `images` holds `[]`
- **THEN** the row shows `empty list`

#### Scenario: Bytes that the workbench does not have

- **WHEN** the request for the bytes of an item gets status 404, for example for an item image that the start found no bytes for
- **THEN** the image of the item shows `not shown`, and the rest of the row works

#### Scenario: A list that a different client changes

- **WHEN** a client of the link sends `store/set-field` with a list of three items for the field `images` that the row shows
- **THEN** the row shows the three items with no reload

### Requirement: The row of a list of images clears the list and changes no item

The row of an `image-list` field SHALL have no control that adds, removes, or changes an item. Its button `Clear` SHALL send one `<store>/clear-field` input, and SHALL show the state of the clear by the requirement "A row shows the state of a clear".

#### Scenario: A clear

- **WHEN** the field `images` holds two items, and the designer activates `Clear`
- **THEN** the hub applies one `store/clear-field` input, its source is `page-<hex>-input`, and the row shows `no value`

#### Scenario: The controls of an item

- **WHEN** the row shows two items
- **THEN** no item holds a button, a select, or a text field

### Requirement: A rewind of the workbench restores a list of images

A rewind of the workbench construct to the sequence number before a `set-field` of an `image-list` field SHALL restore the list in the row and in the `state.json` of the model folder of the panel.

#### Scenario: Undo of a replacement

- **WHEN** the row shows `[A, B]`, a client sends `store/set-field` with `[C]`, and then `hub/rewind` with the sequence number before that input
- **THEN** the row shows `A` and `B` again with no reload, and `state.json` holds the two items

### Requirement: A long list shows its last items

The row of an `image-list` field and the list control of assets SHALL show at most the last `LIST_LIMIT` (8) items of the value, in the order of the value. Above the limit, a line above the items SHALL show the text `<shown> of <count> shown` and the button `Show all <count>`. A list of 8 items or fewer SHALL show each item and no such line. The list of images SHALL number each item by its position in the whole value.

#### Scenario: Twenty images

- **WHEN** the field `images` holds 20 items
- **THEN** the row shows the items 13 to 20 with the numbers 13 to 20, the text `8 of 20 shown`, and the button `Show all 20`

#### Scenario: Eight assets

- **WHEN** the field `outputs` holds 8 IDs
- **THEN** the list control shows the 8 items, and no count text and no button `Show all`

#### Scenario: Nine assets

- **WHEN** the field `outputs` holds 9 IDs
- **THEN** the list control shows the items 2 to 9, the text `8 of 9 shown`, and the button `Show all 9`

### Requirement: A long list shows all items on request

The button `Show all <count>` SHALL show each item of the value, the text `<count> of <count> shown`, and the button `Show the last 8`. The button `Show the last 8` SHALL show the last 8 items again. The button SHALL change no value and send no input. It SHALL work when the row has no change function and while a change is saving.

#### Scenario: Show all and back

- **WHEN** the row of `images` holds 20 items, and the designer activates `Show all 20`, and then `Show the last 8`
- **THEN** the row first shows the 20 items and `20 of 20 shown`, then the items 13 to 20 and `8 of 20 shown`, and the hub records no input

### Requirement: A long list keeps its state while its value changes

The row SHALL keep the state "all shown" or "last 8 shown" while the value changes and holds more than 8 items. The row SHALL return to "last 8 shown" when the value holds 8 items or fewer, and when the inspector shows a different entity. The counts of the text and the button SHALL follow the value.

#### Scenario: A new item while all items show

- **WHEN** the row of `images` shows all 20 items, and a client of the link sends `store/set-field` with 21 items
- **THEN** the row shows the 21 items, `21 of 21 shown`, and `Show the last 8`, with no reload

#### Scenario: A rewind to a short list

- **WHEN** the row of `images` shows all 20 items, and a client of the link sends `hub/rewind` to the sequence number before the `set-field` that gave the 20 items, and the earlier value has 2 items
- **THEN** the row shows the 2 items, and no count text and no button `Show all`

### Requirement: A remove in a long list keeps the focus on the next item

In the list control of assets, after an accepted `Remove` of an item, the focus SHALL go to the button `Remove` of the item that now has the whole index of the removed item. When that item is not shown or is absent, the focus SHALL go to the last shown `Remove`, and with no `Remove` to the select.

#### Scenario: Remove of the first shown item

- **WHEN** the list control of `outputs` holds 20 IDs and shows the last 8, and the designer activates `Remove` of the first shown item
- **THEN** the hub applies one `store/remove-reference`, the row shows `8 of 19 shown`, and the focus is on the second `Remove` of the shown items, which belongs to the item that followed the removed item

#### Scenario: Remove of the last item

- **WHEN** the list control of `outputs` holds 20 IDs and shows the last 8, and the designer activates `Remove` of the last item
- **THEN** the row shows `8 of 19 shown`, and the focus is on the last `Remove` of the shown items

### Requirement: The assets section shows its last assets

When the model of the panel holds more than `LIST_LIMIT` (8) assets, the assets section SHALL show the last 8 assets in the order of the model. A line above the items SHALL show the text `<shown> of <count> shown` and the button `Show all <count>`. With 8 assets or fewer, the section SHALL show each asset and no such line. The header SHALL show the number of all assets of the model, plus the run-only assets in the run mode. The run-only assets count as the last items of the list.

#### Scenario: Twenty-three assets

- **WHEN** the workbench model holds 23 assets, and the designer selects `Workbench (tools)`
- **THEN** the section shows the assets 16 to 23, the header number `23`, the text `8 of 23 shown`, and the button `Show all 23`

#### Scenario: Eight assets

- **WHEN** the model of the panel holds 8 assets
- **THEN** the section shows the 8 items, and no count text and no button `Show all`

#### Scenario: Nine assets

- **WHEN** the model of the panel holds 9 assets
- **THEN** the section shows the assets 2 to 9, the text `8 of 9 shown`, and the button `Show all 9`

#### Scenario: A new asset of a long model

- **WHEN** the section shows the last 8 of 23 assets, and a client of the link sends `store/add-asset` for a new asset
- **THEN** the section shows the new asset last, the first of the 8 earlier shown assets goes out of view, and the text is `8 of 24 shown`, with no reload

#### Scenario: A run-only asset in a long list

- **WHEN** the model holds 8 assets and the run adds `glow`
- **THEN** the section shows the assets 2 to 8 and `glow`, the text `8 of 9 shown`, and the button `Show all 9`

### Requirement: The assets section shows all assets on request

The button `Show all <count>` of the assets section SHALL show each asset of the model, the text `<count> of <count> shown`, and the button `Show the last 8`. The button `Show the last 8` SHALL show the last 8 assets again. The button SHALL change no value and send no input. It SHALL work when the panel has no input port.

#### Scenario: Show all and back

- **WHEN** the section shows the last 8 of 23 assets, and the designer activates `Show all 23`, and then `Show the last 8`
- **THEN** the section first shows the 23 items and `23 of 23 shown`, then the items 16 to 23 and `8 of 23 shown`, and the hub records no input

### Requirement: The assets section keeps its state while the assets change

The assets section SHALL keep the state "all shown" or "last 8 shown" while the assets of the model change and the model holds more than 8 assets. The section SHALL return to "last 8 shown" when the model holds 8 assets or fewer, and when the designer changes the select `Model`. The counts of the text and the button SHALL follow the model.

#### Scenario: A new asset while all assets show

- **WHEN** the section shows all 23 assets, and a client of the link sends `store/add-asset`
- **THEN** the section shows the 24 items, `24 of 24 shown`, and `Show the last 8`, with no reload

#### Scenario: A rewind to a short model

- **WHEN** the section shows all 24 assets, and a client of the link sends `hub/rewind` to the sequence number before the first `add-asset` that made the model long, and the earlier model has 3 assets
- **THEN** the section shows the 3 items, and no count text and no button `Show all`

#### Scenario: A change of the select Model

- **WHEN** the section shows all 23 assets of the workbench model, and the designer selects `Game` and then `Workbench (tools)` again
- **THEN** the section shows the last 8 assets and `Show all 23`

### Requirement: The focus when the button of the assets section goes away

When the button of the long list of the assets section goes away while it has the focus, the focus SHALL go to the first enabled button of the section. When the section has no enabled button, the focus SHALL go to the asset list.

#### Scenario: A rewind while the button has the focus

- **WHEN** the button `Show the last 8 assets` has the focus, the menu button `Add image` is enabled, and a client of the link sends `hub/rewind` to a state with 3 assets
- **THEN** the section shows the 3 items and no button of a long list, and the focus is on the menu button `Add image`

### Requirement: The inspector shows a waiting script on its component

While `waiting` of the part `update` of the stage link of `play` holds an item, and the select `Model` is `Game`, each group of a component of the type of that item SHALL show a callout of the variant `warning` with the title `Script waits` and the text of the wait. The callout SHALL come after the checkbox `Enabled` of the group, and after the callout `Script error` when the group has both. With no stage link, no group SHALL show it.

#### Scenario: The text of the wait

- **WHEN** the script `Color` waits for the field `fld_22222222-2222-4222-8222-222222222222` of the prop `phase`, and the designer selects the sample entity
- **THEN** the group of the `Color` component shows the callout `Script waits` with the text `The script Color waits for the field fld_22222222-2222-4222-8222-222222222222 of the prop "phase". The component type Color does not have it. The script runs again when the field comes back or when the script changes.`, and the group of the `Counter` component shows no callout

#### Scenario: Two missing fields

- **WHEN** the item of `Color` has the props `phase` and `speed` in `missing`
- **THEN** the text names both clauses, joined with `, `, and the second sentence is `The component type Color does not have them.`

#### Scenario: The wait ends

- **WHEN** the callout shows, and a reload gives a prop map with no missing field
- **THEN** the callout goes with no reload of the page

### Requirement: The list marks the entity of a waiting script

While `waiting` of the part `update` of the stage link of `play` holds an item, and the select `Model` is `Game`, the item of each entity with a component of the type of that item SHALL show the badge `Script waits` of the variant `warning`, after the name and after the badge `Script error` when the entity has both. The accessible name of the item SHALL hold the text of the badge.

#### Scenario: The sample entity

- **WHEN** the script `Color` waits
- **THEN** the item `Counter, Color` shows the badge `SCRIPT WAITS`, and the accessible name of the item holds `Script waits`

#### Scenario: The workbench model

- **WHEN** the script `Color` waits, and the select `Model` is `Workbench (tools)`
- **THEN** no item shows the badge `Script waits`

### Requirement: The name field of an entity and of an asset

The name field of an entity or of an asset SHALL be the first field, in the order of the components and then of the fields of each component type, that has the type `string`, the label `Name` (the case and the spaces at the ends of the label are ignored), and a value that is not empty after the spaces at its ends are removed. A disabled component SHALL count. The name SHALL be the value of the name field with no spaces at its ends.

#### Scenario: A name of only spaces

- **WHEN** the `Name` field of a `Room` component holds `   `
- **THEN** the entity has the name `Room`

#### Scenario: The label of the name field

- **WHEN** a component type has a `string` field with the label `name` and a value `Hall`, and a `number` field with the label `Name`
- **THEN** the name of the entity is `Hall`

### Requirement: The name of an entity and the text of an asset

The name of an entity SHALL be its name, or else the labels of the component types of its components, in the order of the components, with a comma and a space between them, or else `No components`. The text of an asset SHALL be its label, `·`, and its short ID, for example `iron-ring · a_5f0e1d2c`. A change of a field value or of the part of the asset files SHALL change the name and the text with no reload.

#### Scenario: No name and no file

- **WHEN** an entity has only a `Door` component with no name field, and an asset has only a `Palette` component with no `bytes` field
- **THEN** the list shows the entity as `Door`, and the assets section shows the asset as `Palette`

### Requirement: The label of an asset

The label of an asset SHALL be its name, or else the stem of its first path in the part of the asset files of its store (`asset-files` for `store`, `product-asset-files` for `product`), or else the labels of the component types of its components, in their order, with a comma and a space between them, or else `Asset`. The stem SHALL be the file name of the path with no folder and no last extension, for example `iron-ring` for `assets/iron-ring.png`.

#### Scenario: An imported picture

- **WHEN** the designer imports `Gold Ring.png`, the import type has no value of a name field, and the storage subsystem writes `assets/gold-ring.png`
- **THEN** the assets section shows the new asset with the label `gold-ring`, and the select of an `asset` field shows its option `gold-ring · <short ID>`

#### Scenario: A rename of the asset file

- **WHEN** the workbench stops, a person renames `assets/gold-ring.png` of the product to `assets/bridge.png` and changes its path in `asset-files.json`, and the workbench starts again
- **THEN** the assets section shows the asset with the label `bridge`

#### Scenario: A name wins over the file

- **WHEN** a hand edit of `state.json` sets the `Name` field of the `Image` component of the asset of `assets/ring.png` to `Bright ring`
- **THEN** the assets section shows `Bright ring` for the asset, and after a hand edit that removes the value, it shows `ring` again

### Requirement: The places that show the name of an entity

The panel SHALL use the name of an entity in the entity list, in the heading of the inspector, in the items and the options of a `reference-list` field, in the options of a `reference` field, and in the owner of an option of a `component` field.

#### Scenario: Two rooms with names

- **WHEN** the product has two entities with a `Room` component whose `Name` field holds `First room` and `Second room`
- **THEN** the list shows the items `First room` and `Second room`, each with its short ID, and the inspector of the second shows the heading `Second room` and the group `Room`

### Requirement: The places that show the label or the text of an asset

The panel SHALL use the label or the text of an asset in the assets section, in the options of an `asset` field, in the items and the options of an `asset-list` field, in the candidate of an item of an `image-list` field, and in the owner of an option of a `component` field.

#### Scenario: An asset as the owner of a component

- **WHEN** an option of a `component` field is the `Sprite` component `c_9d8c7b6a` of the asset `a_5f0e1d2c` with the asset file `assets/hero.png`
- **THEN** the option is `Sprite · c_9d8c7b6a in asset hero · a_5f0e1d2c`

#### Scenario: The model Workbench (tools)

- **WHEN** the designer selects `Workbench (tools)` in the select `Model`, and the workbench model has an asset with the asset file `assets/moon.png`
- **THEN** the assets section shows the asset with the label `moon`

### Requirement: The Remove buttons and the labels of component types

The accessible name of each button `Remove` SHALL hold the same name or text as its item. The label of a component type SHALL stay in the legend of each group of the inspector, in the accessible name of each check box `Enabled` of a component, and at the start of each option of a `component` field.

#### Scenario: The Remove button of a list of references

- **WHEN** a `reference-list` field holds the ID of the room `First room`
- **THEN** its button `Remove` has the accessible name `Remove First room · <short ID>`

### Requirement: The parts that the product panel reads

The product panel SHALL read only the parts `product`, `store`, `constructs`, `product-asset-files`, `asset-files`, `product-bytes`, and `bytes` of the page port and the part `store` of the stage link. The requirement "The use of each part of the product panel" limits the reads. It SHALL read the parts of the asset files only for the label of an asset. A part of the asset files that is missing or not valid SHALL give no path.

#### Scenario: A part of the asset files that is not valid

- **WHEN** the part `product-asset-files` is not valid, and an asset of the product has no name and only an `Image` component
- **THEN** the assets section shows the asset with the label `Image`

#### Scenario: A late entry of the byte index

- **WHEN** the selected asset of the product has an image hash with no entry in `product-bytes`, and a client of the link sends `product-bytes/add` for that hash with `image/png`, width 2, and height 2
- **THEN** the header shows `image/png` and `2 × 2 px` with no reload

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

### Requirement: A click on an asset selects it

A click on an item of the assets section, or Enter or Space while the item has the focus, SHALL select its asset, except an item of a run-only asset (see "A run-only asset cannot be selected"). The item of the selected asset SHALL be marked as selected. A second selection of the same asset SHALL keep it selected. A selection SHALL send no input.

#### Scenario: A click on the row

- **WHEN** the designer clicks the item `ring` of the assets section
- **THEN** the item `ring` is marked as selected, the inspector shows the asset `ring`, and the hub records no input

#### Scenario: Enter on the row

- **WHEN** the item `ring` has the focus, and the designer presses Enter
- **THEN** the item `ring` is marked as selected, and the focus stays on it

### Requirement: One selection in the product panel

The product panel SHALL hold at most one selection: one entity or one asset of the model of the panel. A selection of an asset SHALL clear the selection of the entity, and a selection of an entity SHALL clear the selection of the asset. A change of the select `Model` SHALL clear the selection of an asset. The selection of a wish SHALL hold no item while an asset is selected.

#### Scenario: From an entity to an asset

- **WHEN** the entity `First room` is selected, and the designer selects the asset `ring`
- **THEN** no item of the entity list has `aria-current`, the item `ring` is marked as selected, and the inspector shows `ring`

#### Scenario: From an asset to an entity

- **WHEN** the asset `ring` is selected, and the designer selects the entity `First room`
- **THEN** no item of the assets section is marked as selected, and the inspector shows `First room`

#### Scenario: A wish while an asset is selected

- **WHEN** the asset `ring` is selected, and the designer sends a wish from the wish box
- **THEN** the selection of the wish is empty

#### Scenario: A change of the select Model

- **WHEN** an asset of the product is selected, and the designer selects `Workbench (tools)`
- **THEN** no asset is selected, and the inspector shows the zero state

### Requirement: The selection of an asset follows the model

The selection SHALL stay on the same asset ID while that asset exists in the model of the panel, also when the asset is not in the shown items of a long list. When the selected asset is removed (by a different client, a hand edit, or a rewind), the panel SHALL clear the selection. When the focus was in the inspector at that time, the focus SHALL go to the asset list.

#### Scenario: A different client removes the selected asset

- **WHEN** the asset `ring` is selected, the focus is on a field row of the inspector, and a different client sends `product/remove-asset` for `ring`
- **THEN** the inspector shows the zero state, and the focus is in the assets section

#### Scenario: A long list

- **WHEN** the section shows the last 8 of 23 assets, the 23rd asset is selected, and a client of the link sends `store/add-asset` for 8 new assets
- **THEN** the 23rd asset is not a shown item, and the inspector still shows it

### Requirement: The inspector shows the selected asset

When an asset is selected, the inspector SHALL show the label of the asset as a heading, its full ID, the header of the asset, the check box `Enabled` of the asset, and one group for each component of the asset, with the same legend, check box `Enabled`, and field rows as a group of an entity. It SHALL show no callout `Script error` and no callout `Script waits`.

#### Scenario: The imported hero

- **WHEN** the designer imports `hero.png` into the product, and clicks the item `hero`
- **THEN** the inspector shows the heading `hero`, the full ID of the asset, the header, and the group of its image component with the row of its `bytes` field and the hash of `hero.png`

#### Scenario: The label of a type

- **WHEN** an asset is selected, and the designer presses the label of the component type of one of its groups
- **THEN** the component type panel opens for that type, as for a group of an entity

### Requirement: The header of the asset inspector

The header SHALL show the picture of the asset at 128 pixels, and the rows `Media type`, `Size`, and `Uses`. The picture SHALL be the image of the thumbnail of the asset (see "A thumbnail shows the image of an asset"). `Media type` SHALL be the media type of the entry of that hash in the byte index of the store of the panel, and `Size` SHALL be `<width> × <height> px` of that entry. `Uses` SHALL be the number of uses of the asset, as in the assets section.

#### Scenario: An imported PNG

- **WHEN** the selected asset has the image of `hero.png`, 2 by 2 pixels, and no use
- **THEN** the header shows `image/png`, `2 × 2 px`, and `0 uses`

#### Scenario: An asset of the workbench with one use

- **WHEN** the designer selects `Workbench (tools)` and then the asset `a_1fffffff`, which an `asset-list` item of one entity names
- **THEN** the header shows `image/png`, `2 × 2 px`, and `1 use`

#### Scenario: An asset with no image

- **WHEN** the selected asset has no `bytes` value in a field that accepts an image
- **THEN** the picture shows `no image`, and the rows `Media type` and `Size` show `none`

#### Scenario: A hash with no entry

- **WHEN** the byte index of the store has no entry for the hash of the picture, or the entry has no width
- **THEN** the row `Media type` shows the media type of the entry or `unknown`, and the row `Size` shows `unknown`

#### Scenario: A new picture

- **WHEN** the asset `hero` is selected, and a person saves an image of 3 by 1 pixels in its asset file
- **THEN** the picture, `Size` (`3 × 1 px`), and the hash in the field row change with no reload

### Requirement: The header reads one entry of the byte index

The panel SHALL read the parts `product-bytes` and `bytes` only for the header of the asset inspector, and only the entry of the hash of its picture. A change of a different entry SHALL NOT change the header.

#### Scenario: A different entry

- **WHEN** the header shows `image/png` and `2 × 2 px`, and a client of the link sends `product-bytes/add` for a different hash
- **THEN** the header shows the same values

### Requirement: A change in the inspector of an asset

A field row of a group of an asset SHALL send the same input as a row of an entity, to the store of the model of the panel (`product` or `store`). The check box `Enabled` of the asset SHALL have the accessible name `Asset enabled` and SHALL send one `<store>/set-asset-enabled` input with the ID of the asset and the new flag. Its states SHALL be the states of the check box `Enabled` of an entity.

#### Scenario: A change of the flag

- **WHEN** the asset `ring` of the product is selected, and the designer clears the check box `Asset enabled`
- **THEN** the hub records one `product/set-asset-enabled` input with the ID of `ring` and `enabled` `false`, and the item `ring` shows the badge `Disabled`

#### Scenario: A change of a field of the workbench

- **WHEN** the designer selects `Workbench (tools)`, selects an asset, types a new hash in its `bytes` field, and presses Enter
- **THEN** the hub records one `store/set-field` input with the ID of the component of that asset

#### Scenario: No input port

- **WHEN** the panel has no input port
- **THEN** the check box `Asset enabled` and each control of the groups of the asset are disabled

### Requirement: The list creates an entity

The entity list SHALL have the button `Create entity` at the end of its header. With no entity, the list SHALL show the text `No entities yet.` and the button `Create entity` below it. A press SHALL send one `<store>/add-entity` input with a new entity that has no component and an ID `e_<UUID>` that the page makes, and no `index`.

#### Scenario: A new project

- **WHEN** the product has no entity and the designer presses `Create entity`
- **THEN** the page sends one `product/add-entity` input whose entity has an ID that matches `^e_[0-9a-f-]{36}$` and `components` `[]`, and the list shows one item `No components`

#### Scenario: The keyboard

- **WHEN** the focus is on the select `Model` and the designer presses Tab
- **THEN** the focus is on `Create entity`, and Enter or Space presses it

### Requirement: The new entity is selected

When the outcome of `add-entity` is `ok` and the model of the panel holds the new entity, the panel SHALL select it and SHALL move the focus to the select `Component type` of the inspector. The outcome and the change of the part can arrive in either order. After a refusal, the selection SHALL NOT change.

#### Scenario: The outcome first

- **WHEN** the outcome `ok` arrives before the part `product` holds the new entity
- **THEN** the panel selects the new entity when the part holds it, and the focus is on the select `Component type`

#### Scenario: The part first

- **WHEN** the part `product` holds the new entity before the outcome `ok` arrives
- **THEN** the panel selects the new entity after the outcome, and the selection is not cleared in between

### Requirement: The inspector adds a component

The inspector of an entity SHALL end with the row `Add component`: the select `Component type` with the placeholder `Select a type`, and the button `Add component`. The button SHALL be disabled while the select has no value. A press SHALL send one `<store>/add-component` input with the entity, a new component of the selected type with an ID `c_<UUID>` that the page makes and no field value, and no `index`. The select SHALL keep its value, and the focus SHALL stay on the button.

#### Scenario: Add a Counter

- **WHEN** the designer selects `Counter` in `Component type` and presses `Add component`
- **THEN** the page sends one `product/add-component` input whose component has an ID that matches `^c_[0-9a-f-]{36}$`, the type of `Counter`, and `fields` `{}`, and the inspector shows the last group `Counter` with `no value` in `count`

#### Scenario: A second component of one type

- **WHEN** the entity has a `Color` component and the designer adds `Color` again
- **THEN** the store adds a second `Color` component, and the inspector shows two groups `Color`

### Requirement: The options of the select Component type

The select `Component type` SHALL have one option for each component type of the model of the panel, in the order of the definitions, with the label of the type. Two types with the same label SHALL show the label and the short ID of the type. With no component type in the model, the select and the button `Add component` SHALL be disabled, and the row SHALL show `The model has no component types.`.

#### Scenario: No component type

- **WHEN** the model of the panel has no component type
- **THEN** the select `Component type` and the button `Add component` are disabled, and the row shows `The model has no component types.`

### Requirement: The inspector removes an entity and a component

The inspector SHALL show the button `Remove entity` at the end of the heading line, with the accessible name `Remove entity <name> <short ID>`, and the button `Remove` at the end of the legend line of each group, with the accessible name `Remove the component <type label> <short ID>`. A press SHALL send one `<store>/remove-entity` or `<store>/remove-component` input at once when the removal has no impact, and SHALL show the check first when it has an impact.

#### Scenario: A component with no value

- **WHEN** the designer presses `Remove` of a component that has no field value and that no `component` value names
- **THEN** the page sends one `product/remove-component` input with that component, and shows no check

#### Scenario: A component with a value

- **WHEN** the designer presses `Remove` of a component that has one field value
- **THEN** the page shows the check, and sends no input

### Requirement: The impact of a removal

The impact of a removal SHALL be each field value that the removal drops, each `reference` value or `reference-list` item of a different owner of the model that names the removed entity, and each `component` value in the part `product` or the part `store` that names a removed component and that the removal keeps. A value in a component that the removal removes SHALL NOT name the thing as a reference.

#### Scenario: A reference of the entity to itself

- **WHEN** a `reference` field of the entity names the entity itself, and the designer presses `Remove entity`
- **THEN** the check counts the value in `It loses <n> values.`, and shows no field that names the entity

### Requirement: The check before a removal

The check SHALL show the question `Remove the entity <name> · <short ID>?` or `Remove the component <type label> · <short ID>?`, then `It loses 1 value.` or `It loses <n> values.` when the removal drops values. With no field that blocks the removal, it SHALL show `Cancel` and the danger button `Remove`, and `Remove` SHALL send the input of the removal. One check SHALL show at a time.

#### Scenario: Two values

- **WHEN** the designer presses `Remove entity` of `Counter, Color`, which has two values
- **THEN** the check shows `Remove the entity Counter, Color · <short ID>?`, `It loses 2 values.`, `Cancel`, and `Remove`

### Requirement: The check lists the fields that a removal breaks

For each `component` value that the removal leaves not valid, the check SHALL show the line `<field label> of <owner text>` below the text `These fields name a component that the removal removes. They show as not valid after it:`. The owner text SHALL be the name of the entity or `asset <short ID>`, then ` · <short ID>`, then ` (Workbench)` or ` (Product)` when the field is in the other model.

#### Scenario: A workbench value names the component

- **WHEN** the model is `Product`, the field `target` of a workbench component names a product component, and the designer presses `Remove` of that product component
- **THEN** the check shows the line `target of <owner name> · <short ID> (Workbench)`, and `Remove` sends one `product/remove-component` input

### Requirement: The check lists the fields that block a removal

For each `reference` value or `reference-list` item that names the entity, the check SHALL show one line below the text `These fields name the entity. Clear each one first:`, with the text `<field label> of <owner text>`. When the owner is an entity, the line SHALL be a button whose accessible name is its text, and a press SHALL close the check and select the entity. When the owner is an asset, the line SHALL be text. Then the check SHALL show `Cancel` and no `Remove`.

#### Scenario: A field names the entity

- **WHEN** the field `to` of a `Link` component of a different entity names the entity, and the designer presses `Remove entity`
- **THEN** the check shows `These fields name the entity. Clear each one first:`, the button `to of Link · <short ID>`, and `Cancel`, and no `Remove`

#### Scenario: Select the owner

- **WHEN** the designer presses the button `to of Link · <short ID>`
- **THEN** the check closes, and the entity `Link` is selected

#### Scenario: An asset names the entity

- **WHEN** a `reference` field of a component of an asset names the entity, and the designer presses `Remove entity`
- **THEN** the check shows the line `<field label> of <asset text>` with no button, `Cancel`, and no `Remove`

### Requirement: The focus of the check

When the check opens, the focus SHALL go to `Cancel`. `Cancel` and Escape SHALL close the check, send nothing, and put the focus on the remove button that opened it.

#### Scenario: Escape

- **WHEN** the check of a component is open and the designer presses Escape
- **THEN** the check closes, no input is sent, and the focus is on the button `Remove` of that component

### Requirement: The focus after a removal

After the removal of the selected entity, the focus SHALL go to the list. After the removal of a component, the focus SHALL go to the button `Remove` of the group that is now at the same place, else of the last group, else to the select `Component type`.

#### Scenario: The last component

- **WHEN** the entity has one component and the designer removes it
- **THEN** the inspector shows no group, and the focus is on the select `Component type`

#### Scenario: The first of two components

- **WHEN** the entity has the components `Counter` and `Color`, and the designer removes `Counter`
- **THEN** the focus is on the button `Remove` of `Color`

### Requirement: A structure control shows the state of its input

While the input of `Create entity`, `Add component`, a remove button, or `Remove` of the check waits, that button SHALL show its loading state and SHALL stay in the focus order, and a second press SHALL send nothing. After a refusal, an alert line in `danger-text` SHALL show `The entity is not created.`, `The component is not added.`, `The entity is not removed.`, or `The component is not removed.`, and the reason: below the button, or in the check. The next press SHALL clear the line.

#### Scenario: A refused removal

- **WHEN** the designer presses `Remove` of the check of an entity, and the store refuses the `remove-entity` input
- **THEN** the check stays open and shows the alert `The entity is not removed.` with the problem of the store

### Requirement: The structure controls with no input port

With no input port, `Create entity`, the select `Component type`, `Add component`, `Remove entity`, and each `Remove` SHALL be disabled.

#### Scenario: No input port

- **WHEN** the page has no input port
- **THEN** `Create entity`, the select `Component type`, `Add component`, `Remove entity`, and each `Remove` are disabled

### Requirement: The structure controls with each model

With the model `Workbench`, each structure control SHALL send `store/<operation>`, and the select `Component type` SHALL offer the component types of the workbench model. With the model `Product`, each structure control SHALL send `product/<operation>`.

#### Scenario: The workbench model

- **WHEN** the model is `Workbench` and the designer presses `Create entity`
- **THEN** the page sends one `store/add-entity` input, and the part `product` does not change

### Requirement: The structure controls while the product runs

While the product runs, the structure controls SHALL stay enabled and SHALL send the same inputs, and the running construct SHALL get the change.

#### Scenario: Add a component while the product runs

- **WHEN** `play` runs, the designer adds a `Counter` component to a new entity, and sets `count` to `5`
- **THEN** the stage shows a second line `Count <n>` that starts at `5` or more and grows

### Requirement: A rewind of the workbench is an undo of a structure change

Each add and each removal SHALL be one input, so a rewind of the workbench to the sequence number before it SHALL undo it.

#### Scenario: A rewind

- **WHEN** the designer creates an entity and adds a component, and a client sends `hub/rewind` to the sequence number before the creation
- **THEN** the list shows the entities of before, and `state.json` holds no new entity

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

### Requirement: The closed asset select shows the short ID of the value

When the closed select of an `asset` field shows the text of an asset option, it SHALL show the label and the short ID as two parts. The label SHALL be cut with an ellipsis when it does not fit, and the short ID SHALL stay fully visible inside the select when the select is 128 pixels wide or more. Nothing SHALL draw over the native arrow or outside the select. The open list, the value, the accessible name, and the accessible value of the select SHALL NOT change.

#### Scenario: A long label in a narrow panel

- **WHEN** the field holds the ID of an asset with the label `portrait-of-the-old-king-of-the-northern-ring`, and the select is 240 pixels wide
- **THEN** the closed select shows the start of the label, an ellipsis, and the full short ID of the asset inside the select

#### Scenario: A very narrow select

- **WHEN** the field holds the ID of an asset, and the select is 100 pixels wide
- **THEN** the short ID can be clipped at the edge of the text area, and nothing draws over the native arrow or outside the select

#### Scenario: A short label

- **WHEN** the field holds the ID of an asset with the label `ring`
- **THEN** the closed select shows `ring` and the short ID, with no ellipsis

#### Scenario: The open list keeps the full text

- **WHEN** the designer opens the select of that field
- **THEN** each option shows its full text `<label> · <short ID>`, and the accessible value of the select is the full text of the selected option

#### Scenario: A value that a wish sets

- **WHEN** an agent tool or a hand edit of `state.json` sets the field to the ID of a different asset
- **THEN** the closed select shows the label and the short ID of that asset, with no reload

#### Scenario: A value with no asset text

- **WHEN** the field holds a string that no asset has as its ID, and the row has no text for it
- **THEN** the closed select shows the short ID of the string as the text of the native select, in one part

### Requirement: The section Component types

The left column of the product panel SHALL have a section with the name `Component types`, below the entity list and above the assets section. Its order SHALL be: the title row with the label `Component types` and the count (see "The filter of the component types shows its count"), the button `New component type`, the box `Filter component types` when the model has one or more types, the rows of the types, then the group `No component type`. With no input port, the button SHALL be disabled.

#### Scenario: The section

- **WHEN** the product panel shows
- **THEN** the section `Component types` with `New component type` is between the entity list and the section `Assets`

#### Scenario: The order of the section

- **WHEN** the model has the types `Coin` and `Image`
- **THEN** the section shows, in this order, the title row `Component types 2`, `New component type`, the rows `Coin` and `Image`

### Requirement: New component type makes a type and opens its panel

`New component type` SHALL open a form with the field `Label` and the buttons `Create` and `Cancel`. `Create` SHALL send one `add-component-type` input to the store of the select `Model`, with a new ID `ct_<UUID>`, the trimmed label, and no field. On success, the component type panel of the new type SHALL open, and the model folder SHALL get `definitions/<ID>.json`. The checks of a label are the checks of the component type panel. Enter SHALL press `Create`.

#### Scenario: Make Player

- **WHEN** a new project shows, and the designer presses `New component type`, types `Player`, and presses `Create`
- **THEN** the component type panel of `Player` shows with `No fields` and `No entity`, and the model folder of the product has a definition file with the label `Player`

#### Scenario: The workbench model

- **WHEN** the select `Model` is `Workbench`, and the designer makes the type `Note`
- **THEN** the store `store` gets the input, and the panel of `Note` of the workbench shows

#### Scenario: A label that exists

- **WHEN** the model has the type `Color`, and the designer types `Color` and presses `Create`
- **THEN** the form shows `A component type has the label Color.`, and the store gets no input

#### Scenario: While the product runs

- **WHEN** the product runs, and the designer makes the type `Player` and adds the field `x`
- **THEN** the product runs on, and the running product has the type `Player` with the field `x`

### Requirement: The form of a new type closes

Escape and `Cancel` SHALL close the form with no input, and the focus SHALL go to `New component type`. A refusal of the store SHALL show its text in the form, which SHALL stay open. After `Back to the product panel` of a panel that `New component type` opened, the focus SHALL go to `New component type`.

#### Scenario: Back from a new type

- **WHEN** the panel of a type that `New component type` made is open, and the designer presses `Back to the product panel`
- **THEN** the product panel shows, and the focus is on `New component type`

### Requirement: The inspector of an asset shows a pixel view

The inspector of an asset SHALL show a pixel view directly below the header of the asset and above the check box `Asset enabled`, with no button to open it. The pixel view SHALL have the label `Pixel view` and the size text `<width> × <height> px`. It SHALL draw the image of the thumbnail of the asset: the same hash and the same rule as "A thumbnail shows the image of an asset". The width and the height SHALL come from the entry of that hash in the byte index, as for `Size` of the header.

#### Scenario: A 2 by 2 image

- **WHEN** the selected asset has the image of `hero.png`, 2 by 2 pixels
- **THEN** the inspector shows, below the header, the label `Pixel view`, the text `2 × 2 px`, and a grid of 2 columns and 2 rows with the column numbers `0` and `1` and the row numbers `0` and `1`

#### Scenario: One screenshot

- **WHEN** the designer selects an asset of 48 by 48 pixels
- **THEN** the pixel view shows the full grid with its numbers with no click, so one screenshot of the inspector shows it

#### Scenario: The inspector of an entity

- **WHEN** an entity is selected
- **THEN** the inspector shows no pixel view

### Requirement: The zoom of the pixel view

The pixel view SHALL draw each image pixel as a square of `z` by `z` screen pixels with no smoothing, with `z` an integer. `z` SHALL be the largest integer for which `z × width` fits in the room for the grid and `z × height` is 512 or less, and at most 32. `z` SHALL be at least 4. When `4 × width` does not fit in the room, the grid area SHALL scroll horizontally, and the page SHALL NOT.

#### Scenario: A small image

- **WHEN** the grid area is 400 pixels wide, and the image is 2 by 2 pixels
- **THEN** `z` is 32, and the grid is 64 by 64 pixels

#### Scenario: A 48 by 48 image

- **WHEN** the grid area is 400 pixels wide, and the image is 48 by 48 pixels
- **THEN** `z` is 8, and the grid is 384 by 384 pixels

#### Scenario: A tall image

- **WHEN** the grid area is 400 pixels wide, and the image is 4 by 64 pixels
- **THEN** `z` is 8, because 8 × 64 is 512

#### Scenario: A width of 390 pixels

- **WHEN** the page is 390 pixels wide, and the selected asset has an image of 48 by 48 pixels
- **THEN** `z` is 4 or more, the full grid is in the inspector, and the page needs no horizontal scroll

#### Scenario: A narrow grid area

- **WHEN** the grid area is 200 pixels wide, and the image is 64 by 8 pixels
- **THEN** `z` is 4, the grid is 256 pixels wide, the grid area scrolls horizontally, and the page needs no horizontal scroll

### Requirement: The room for the grid of the pixel view

The room for the grid SHALL be the width of the grid area less 14 pixels, for the border of the grid and the outer numbers.

#### Scenario: The room in a grid area

- **WHEN** the grid area is 400 pixels wide
- **THEN** the room for the grid is 386 pixels

### Requirement: The numbers and the lines of the pixel view

The pixel view SHALL draw a line between adjacent columns and between adjacent rows. It SHALL number columns above the grid and rows at its start edge, from 0, each number centered on its column or row. The step SHALL be 1 with `z` 20 or more, 4 with `z` 5 to 19, and 8 with `z` 4. The first and the last index SHALL have a number. A multiple of the step other than the first and the last index SHALL have no number when its distance to the last index, times `z`, is less than 20 pixels.

#### Scenario: A 48 by 48 image at zoom 8

- **WHEN** the pixel view shows an image of 48 by 48 pixels with `z` 8
- **THEN** the column numbers are `0 4 8 12 16 20 24 28 32 36 40 44 47`, and the row numbers are the same

#### Scenario: Each column has a number

- **WHEN** the pixel view shows an image of 3 by 1 pixels with `z` 32
- **THEN** the column numbers are `0 1 2`, the row number is `0`, and the grid has 2 lines between its columns and no line between rows

#### Scenario: A number near the last index

- **WHEN** the pixel view shows an image of 34 by 34 pixels with `z` 4
- **THEN** the column numbers are `0 8 16 24 33`, with no number for 32

#### Scenario: A number near the last index at zoom 5

- **WHEN** the pixel view shows an image 47 pixels wide with `z` 5
- **THEN** the column numbers end with `40 46`, with no number for 44

#### Scenario: The position of a pixel

- **WHEN** the pixel view shows an image of 8 by 8 pixels with `z` 32, and the image has one red pixel at `x` 5 and `y` 7
- **THEN** the center of the red square has the horizontal position of the center of the column number `5` and the vertical position of the center of the row number `7`

### Requirement: The states of the pixel view

In place of the grid, the pixel view SHALL show `no image` for an asset with no image, `not shown` when the load of the image fails, and `size unknown` when the byte index has no entry or no width for the hash. For an image wider or higher than 64 pixels, it SHALL show the size text and `The pixel view shows images up to 64 × 64 px.` A new link SHALL load a failed image again, as for the thumbnail.

#### Scenario: No image

- **WHEN** the selected asset has no `bytes` value in a field that accepts an image
- **THEN** the pixel view shows the label `Pixel view` and `no image`, and the page requests no bytes for it

#### Scenario: A large image

- **WHEN** the selected asset has an image of 128 by 64 pixels
- **THEN** the pixel view shows `128 × 64 px` and `The pixel view shows images up to 64 × 64 px.`, and no grid

#### Scenario: A hash with no entry

- **WHEN** the byte index of the store has no entry for the hash, or the entry has no width
- **THEN** the pixel view shows `size unknown`, and no grid

#### Scenario: Bytes that the workbench does not have

- **WHEN** the request for the bytes gets status 404
- **THEN** the pixel view shows `not shown`, and the rest of the inspector works

### Requirement: The pixel view follows the hash of the asset

A new hash of the picture of the asset SHALL change the grid, the numbers, and the size text of the pixel view with no reload. The pixel view SHALL use only the entry of the byte index that the header reads, and a change of a different entry SHALL NOT change it.

#### Scenario: A new hash

- **WHEN** the pixel view shows an image of 48 by 48 pixels, and a person saves an image of 2 by 2 pixels in the asset file
- **THEN** the pixel view shows `2 × 2 px` and the column numbers `0 1`, with no reload

#### Scenario: A different entry

- **WHEN** the pixel view shows `2 × 2 px`, and a client of the link sends `product-bytes/add` for a different hash
- **THEN** the pixel view shows the same grid and `2 × 2 px`

### Requirement: A list of components has a read-only list

A row of a `component-list` field SHALL show one line for each item of the value, in order, with the text that the select of a `component` field shows for that component. An item with no target SHALL show `Not found` in `fg-muted`. With no item, the row SHALL show `No components.` The row SHALL have no control that changes the value and no button `Clear`. It SHALL show its first 8 items and the button `Show all <count>`. With all items open, the button SHALL be `Show the first 8`. In the run mode, the row shows the text `Saved value` with no button `Keep live value`.

#### Scenario: Three items

- **WHEN** the selected entity has a `component-list` field that names two components of the model and one ID with no component
- **THEN** the row shows three lines, in the order of the value, and the third is `Not found`

#### Scenario: Twelve items

- **WHEN** the value holds twelve items
- **THEN** the row shows eight lines and `Show all 12`

#### Scenario: A live value in the run mode

- **WHEN** the run mode is on, and the live value of a `component-list` field is different from the saved value
- **THEN** the row shows `Saved value: <n> items` and no button `Keep live value`

#### Scenario: No control

- **WHEN** the designer moves through the inspector with the Tab key
- **THEN** the row of the `component-list` field takes no focus but for `Show all <count>`

### Requirement: The inspector of an image asset opens its image tab

When the selected asset is an image asset of the product, the inspector SHALL show the button `Edit image` below the header of the asset. The button SHALL open the image tab of the asset and SHALL select it (`wishem/workbench/page-layout`, "The tabs of the open image assets"). A double click on an image asset of the assets section SHALL do the same. For an asset of the workbench model, and for an asset that is not an image asset, the inspector SHALL show no such button.

#### Scenario: An image asset of the product

- **WHEN** the designer selects the image asset `hero` of the product and presses `Edit image`
- **THEN** the tab `hero` is in the tab list and is selected, and its panel shows the stages of `hero`

#### Scenario: An asset of the workbench

- **WHEN** the designer selects `Workbench (tools)` and an asset with an `Image` component
- **THEN** the inspector shows no button `Edit image`

### Requirement: The list marks an entity with problems

The item of an entity SHALL show the badge `Error` of the variant `danger` or `Warning` of the variant `warning` for the highest severity of the problems of the problems panel whose thing has its entity (see `wishem/workbench/problem-navigation`). The badge SHALL come after the name and before `Script error`. The name of the item SHALL hold the text of the badge.

#### Scenario: A warning only

- **WHEN** the problems panel holds one warning of a field of the entity `Counter, Color`
- **THEN** its item shows the badge `WARNING`, and its accessible name holds `Warning`

### Requirement: The inspector has the places of a go-to

Each component of the inspector SHALL have the attribute `data-component` with its ID, and each field row SHALL have the attribute `data-field` with `<component ID>:<field ID>`, so that a go-to finds them.

#### Scenario: A go-to to a field

- **WHEN** a go-to names the field `Count` of the component `c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73`
- **THEN** the element with `data-field` `c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73:fld_ef085a2e-22ef-4409-bac4-9cd5648d0705` is in view and marked

### Requirement: The assets section shows the run-only assets during a run

In the run mode (see "The inspector shows the live values during a run"), the assets section SHALL show each run-only asset after the assets of the saved model, in the order of the live model. A run-only asset SHALL be an asset of the live model whose ID the saved model does not have. Its item SHALL have the badge `Added in run`, the label, the short ID, a thumbnail, and the number of uses in the live model. The header count SHALL include it.

#### Scenario: A task adds an asset during a run

- **WHEN** the product runs, and a task result of a script adds the asset `glow` with an `Image` component to the live model
- **THEN** the assets section shows the item of `glow` after the saved assets, with the badge `Added in run`, and the header count is one more than the number of saved assets

#### Scenario: The uses of a run-only asset

- **WHEN** the same task result sets an `asset` field of one live entity to `glow`
- **THEN** the item of `glow` shows `1 use`

#### Scenario: Paused

- **WHEN** the designer presses `Pause` after the task adds `glow`
- **THEN** the item of `glow` stays, with the badge `Added in run`

#### Scenario: Stop

- **WHEN** the designer presses `Stop`
- **THEN** the item of `glow` goes away, and the section shows the assets of the saved model only

#### Scenario: An asset of the saved model

- **WHEN** the live model and the saved model both have the asset `ring`
- **THEN** the item of `ring` has no badge `Added in run`

### Requirement: No run-only asset with no run mode

With no run mode, and with the model `Workbench (tools)`, the assets section SHALL show no run-only asset.

#### Scenario: The workbench model

- **WHEN** the product runs, a task adds `glow`, and the designer selects `Workbench (tools)`
- **THEN** the section shows no item of `glow`

### Requirement: A run-only asset cannot be selected

An item of a run-only asset SHALL be an option of the list with `aria-disabled="true"`. The arrow keys, Home, and End SHALL move the focus to it. A click, Enter, or Space on it SHALL NOT select it, and the inspector SHALL NOT show it.

#### Scenario: A click on a run-only asset

- **WHEN** the designer clicks the item of `glow`
- **THEN** the selection does not change, and the focus goes to the item of `glow`

#### Scenario: The keyboard

- **WHEN** the focus is on the last saved asset, and the designer presses the down arrow and then Enter
- **THEN** the focus goes to the item of `glow`, and the selection does not change

### Requirement: The run mark tells that Stop removes a run-only asset

When the assets section shows one or more run-only assets, the run mark SHALL also have the text `An asset with the badge Added in run is in the running game only. Stop removes it.`. With no run-only asset, the run mark SHALL NOT have this text.

#### Scenario: The text with a run-only asset

- **WHEN** the product runs, and a task adds `glow`
- **THEN** the run mark has the text `An asset with the badge Added in run is in the running game only. Stop removes it.`

#### Scenario: No run-only asset

- **WHEN** the product runs, and the live model has no run-only asset
- **THEN** the run mark does not have that text

### Requirement: The code parts that the list of the component types reads

In addition to the parts of the requirement "The parts that the product panel reads", the product panel SHALL read the parts `product-code` and `code` of the page port. It SHALL read `product-code` for the list of the component types of the model `Game`, and `code` only for the list of the component types of the model `Workbench (tools)`.

#### Scenario: A code part that is missing

- **WHEN** the page port reads no part `product-code`
- **THEN** the list of the component types shows each type of the product with no mark, and no group `No component type`

#### Scenario: The code of the workbench

- **WHEN** the select `Model` is `Workbench (tools)`, and the part `code` has a script sidecar that names the workbench type `AppBar`
- **THEN** the row `AppBar` of the list shows the mark `Script`

#### Scenario: The code of the game

- **WHEN** the select `Model` is `Game`, and only the part `code` has a script sidecar that names the product type `Image`
- **THEN** the row `Image` shows no mark `Script`

### Requirement: The list shows each component type of the model

While the trimmed text of the box `Filter component types` is empty, the section `Component types` SHALL show one row for each component type of the model of the select `Model`, also for a type that no entity and no asset uses. While the trimmed text is not empty, the list SHALL show only the matched types (see "The list of the component types has a filter box"). The rows SHALL be in the order of the labels, with upper case and lower case equal, and then in the order of the IDs. The list SHALL send no input.

#### Scenario: A new project

- **WHEN** a new project shows, with the types `Image` and `Position` and no entity
- **THEN** the section shows the rows `Image` and `Position`, in this order, and the title row shows `2`

#### Scenario: The order of the labels

- **WHEN** the model has the types `item`, `Coin`, and `Image`, in this order in the definitions
- **THEN** the rows are `Coin`, `Image`, `item`

#### Scenario: A model with no type

- **WHEN** the model of the panel has no component type
- **THEN** the section shows `No component types yet.` below `New component type`, and the title row shows `0`

### Requirement: A row shows the uses of its type

A row SHALL show the label of the type and, below it, the number of the entities and the assets with a component of the type: `0 entities`, `1 entity`, `<n> entities`, `1 asset`, `<n> assets`, or both joined with `and`.

#### Scenario: A type that nothing uses

- **WHEN** a new project shows
- **THEN** the row `Image` shows `0 entities`

#### Scenario: Entities and an asset

- **WHEN** two entities and one asset have a component of the type `Image`
- **THEN** the row `Image` shows `2 entities and 1 asset`

### Requirement: A row marks the script and the view of its type

A row SHALL show the badge `Script` when a script sidecar of the code part of the model names the type in `componentType`, and the badge `View` when one or more view sidecars name it. A type with no such sidecar SHALL show no badge. The badges SHALL be after the label.

#### Scenario: A type with a script and a view

- **WHEN** the code part has `scripts/Coin.script.json` and `views/Coin.view.json`, and each names the type `Coin`
- **THEN** the row `Coin` shows the badges `Script` and `View`

#### Scenario: A type with no script and no view

- **WHEN** no sidecar names the type `Image`
- **THEN** the row `Image` shows no badge

#### Scenario: A type with only a view

- **WHEN** only `views/Sprite.view.json` names the type `Sprite`
- **THEN** the row `Sprite` shows the badge `View` and no badge `Script`

### Requirement: A row opens the component type panel of its type

A row SHALL be a button. A click on a row, Enter, or Space SHALL open the component type panel of its type, for the model of the select `Model`. After `Back to the product panel` of a panel that a row opened, the focus SHALL go to the row of that type, and when the row is gone, to `New component type`.

#### Scenario: Open Image

- **WHEN** a new project shows, and the person clicks the row `Image`
- **THEN** the component type panel of `Image` shows with `No entity`

#### Scenario: Back to the row

- **WHEN** the person opens the panel of `Image` from its row, and presses `Back to the product panel`
- **THEN** the product panel shows, and the focus is on the row `Image`

#### Scenario: A type of the workbench

- **WHEN** the select `Model` is `Workbench (tools)`, and the person presses Enter on the row `AppBar`
- **THEN** the component type panel of the workbench type `AppBar` shows

### Requirement: The list of the component types with a keyboard

The rows SHALL have one tab stop: the row that last had the focus, else the first row. Tab SHALL move from `New component type` to the box `Filter component types`, from the box to `Clear filter` when the box has text, then to that row, and from that row to the next control after the list. ArrowDown and ArrowUp SHALL move the focus to the next and the previous row, with no wrap. Home and End SHALL move the focus to the first and the last row. A row with the focus SHALL show the focus ring.

#### Scenario: The arrow keys

- **WHEN** the rows are `Coin`, `Image`, and `Position`, the box `Filter component types` is empty and has the focus, and the person presses Tab, ArrowDown, and ArrowDown
- **THEN** the focus is on the row `Position`

#### Scenario: One tab stop

- **WHEN** the focus is on the row `Coin`, and the person presses Tab
- **THEN** the focus leaves the list of the component types

#### Scenario: Enter opens the row with the focus

- **WHEN** the focus is on the row `Image`, and the person presses Enter
- **THEN** the component type panel of `Image` shows

### Requirement: The list stays usable with many types

The list SHALL show each row of a model with 50 component types, with no limit and no line of a long list. The 50 rows SHALL be one tab stop.

#### Scenario: Fifty types

- **WHEN** the model has 50 component types
- **THEN** the section shows 50 rows and the title row shows `50`, and one Tab from the row with the tab stop moves the focus out of the list

### Requirement: The group No component type

The section SHALL show the group `No component type` when the code part of the model has one or more script sidecars (`scripts/<name>.script.json`) or view sidecars (`views/<name>.view.json`) that name no component type of the model: the JSON is not an object, or `componentType` is not the ID of a type of the model. With no such sidecar, the section SHALL show no group.

#### Scenario: A script of a type that does not exist

- **WHEN** the code part has `scripts/Orphan.script.json` with a `componentType` that no type of the model has
- **THEN** the group `No component type` shows `Orphan.ts` with the badge `Script`, and no row of a type shows the script

#### Scenario: A view sidecar that is not valid JSON

- **WHEN** the code part has `views/Broken.view.json` with the text `{`
- **THEN** the group `No component type` shows `Broken.tsx` with the badge `View`

#### Scenario: No such sidecar

- **WHEN** each sidecar of the code part names a type of the model
- **THEN** the section shows no group `No component type`

### Requirement: The items of the group No component type

The group `No component type` SHALL list the file name of the code file of each such sidecar (`<name>.ts` or `<name>.tsx`) with the badge `Script` or `View`, in the order of the file names. An item SHALL NOT be a button and SHALL NOT be a tab stop.

#### Scenario: The items in order

- **WHEN** the loose sidecars are `views/Broken.view.json` and `scripts/Orphan.script.json`
- **THEN** the group shows `Broken.tsx` with the badge `View`, then `Orphan.ts` with the badge `Script`, and Tab does not stop on them

### Requirement: The list follows the model and the code

The list SHALL show each change of the model of the panel and of its code part with no reload. A definition file that a person adds to the model folder by hand SHALL show as a row in 5 seconds or less.

#### Scenario: A definition file by hand

- **WHEN** the workbench runs, and a person writes a new definition file with the label `Coin` in the `definitions` folder of the model
- **THEN** the row `Coin` shows in 5 seconds or less, with no reload

#### Scenario: The type of a script comes

- **WHEN** the group `No component type` shows `Coin.ts`, and a person adds the definition file of the type that its sidecar names
- **THEN** the row of that type shows the badge `Script`, and the group shows no `Coin.ts`

#### Scenario: The select Model

- **WHEN** the select `Model` changes from `Game` to `Workbench (tools)`
- **THEN** the list shows the types of the workbench model, and the marks and the group of the part `code`

### Requirement: A selection from the stage selects the entity in the product panel

A selection from the stage (`wishem/workbench/stage`, "Alt+click on the stage selects the entity of a view") SHALL set the select `Model` to `Game`, select the entity in the entity list, show it in the inspector, and select the tab `Game` of the left column. An open component type panel SHALL close first, through the check `Leave with text that is not saved?` when its code has such text. The focus SHALL NOT move. An ID that the product model does not hold SHALL change nothing.

#### Scenario: The select Model shows the workbench

- **WHEN** the select `Model` shows `Workbench (tools)`, and a person holds Alt and clicks the coin on the stage
- **THEN** the select `Model` shows `Game`, the entity list marks the coin, and the inspector shows the coin

#### Scenario: Another tab is selected

- **WHEN** the tab `Packages` is selected, and a person holds Alt and clicks the coin on the stage
- **THEN** the tab `Game` is selected, and the inspector shows the coin

#### Scenario: An open component type panel with a draft

- **WHEN** the tab `Code` of the component type panel of `Coin` has text that is not saved, and a person holds Alt and clicks the player on the stage
- **THEN** the check `Leave with text that is not saved?` shows; after `Leave` the inspector shows the player, and after `Cancel` the panel stays open with its text

#### Scenario: An entity that the product model does not hold

- **WHEN** the coin is selected, and the stage reports the selection of an ID that is not in the product model
- **THEN** the coin stays selected

#### Scenario: The row of the entity in a long list

- **WHEN** the entity list scrolls, the row of the coin is out of view, and a person holds Alt and clicks the coin on the stage
- **THEN** the row of the coin scrolls into view, and it has `aria-current`

### Requirement: The panel shows the message of a product model that is not correct

While the part `product-load` is `{ "loaded": false }` and the select `Model` is at `Game`, the product panel SHALL show, in place of the entity list, the section `Component types`, the assets section, and the inspector, a callout of the variant `danger` with the title `The model on the disk is not correct` and the text `The product is empty until its files are correct. The problems panel names each fault.`, and a button `Show problems`. The select `Model` SHALL stay.

#### Scenario: A start with a state.json that is not valid JSON

- **WHEN** the workbench started with a product whose `state.json` is not valid JSON, and a person opens the page
- **THEN** the product panel shows the select `Model` at `Game`, the callout, and the button `Show problems`, and no entity list and no assets section

#### Scenario: Show problems

- **WHEN** the product panel shows the callout, the dock is folded, and the person presses `Show problems`
- **THEN** the dock opens, the tab `Problems` is selected and has the focus, and its panel shows the row of `state.json`

#### Scenario: The repair

- **WHEN** the product panel shows the callout, and the person saves a correct `state.json`
- **THEN** in 5 seconds, with no reload, the panel shows the entity list with the entities of the file, and no callout

#### Scenario: The workbench model

- **WHEN** the product panel shows the callout, and the person selects `Workbench (tools)`
- **THEN** the panel shows the callout of the workbench model and the entities of the workbench, and not the callout of the product

### Requirement: The list of the component types has a filter box

When the model of the panel has one or more component types, the section `Component types` SHALL show a search box with the name `Filter component types`, below `New component type` and above the rows of the types. The box SHALL be the filter box of the entity list. A row of a type SHALL show when the trimmed text is empty, or is in the label of the type, with upper case and lower case equal. The rows SHALL stay in the order of the labels. The filter SHALL send no input.

#### Scenario: The parts of the box

- **WHEN** the box `Filter component types` has the text `co`
- **THEN** it has a `searchbox` with the name `Filter component types`, a button `Clear filter`, and one element with the role `status` that does not show

#### Scenario: One of three types matches

- **WHEN** the model has the types `Coin`, `Image`, and `Item`, and the person types `co` in `Filter component types`
- **THEN** the list shows only the row `Coin`

#### Scenario: Upper case and lower case are equal

- **WHEN** the model has the type `Health bar`, and the person types `HEALTH`
- **THEN** the list shows the row `Health bar`

#### Scenario: The ID does not match

- **WHEN** the person types the first 6 characters of the ID of a type, and no label holds them
- **THEN** the list shows no row of a type

#### Scenario: A model with no type

- **WHEN** the model of the panel has no component type
- **THEN** the section shows no filter box

### Requirement: The filter of the component types shows its count

While the trimmed text of `Filter component types` is not empty, the count of the title row of the section SHALL be `<shown> of <total>`, and the status region SHALL hold the text `<shown> of <total> component types shown`. With an empty text, the count SHALL be the total, and the status region SHALL be empty. The count SHALL count only the rows of the types, not the files of the group `No component type`.

#### Scenario: The count after a change of the text

- **WHEN** the model has 3 types, and the person types `co`, which only `Coin` matches
- **THEN** the count is `1 of 3`, and the status region has the text `1 of 3 component types shown`

#### Scenario: The count follows the model

- **WHEN** the filter `co` shows 1 of 3 types, and a client of the link adds the type `Coin stack`
- **THEN** the list shows the rows `Coin` and `Coin stack` and the count `2 of 4`, with no reload

### Requirement: The filter of the component types has a message when no row matches

While the trimmed text of `Filter component types` is not empty and no type matches, the section SHALL show the text `No component type matches the filter.` in place of the rows of the types.

#### Scenario: No match

- **WHEN** the person types `zzz` in `Filter component types`, and no label holds it
- **THEN** the section shows `No component type matches the filter.`, the count `0 of 3`, and no row of a type

### Requirement: The filter of the component types clears

While `Filter component types` has text, the button `Clear filter` SHALL show next to it. The button and the key Escape in the box SHALL clear the text and keep the focus in the box. Escape in an empty box SHALL do nothing. A change of the select `Model` SHALL clear the text.

#### Scenario: The button Clear filter

- **WHEN** the filter `co` shows 1 of 3 types, and the person activates `Clear filter`
- **THEN** the list shows the 3 rows, the count `3`, the box is empty and has the focus, and the button `Clear filter` does not show

#### Scenario: Escape in the box

- **WHEN** the box has the text `it`, and the person presses Escape in it
- **THEN** the box is empty, and the list shows each row of a type

### Requirement: The group No component type stays with a filter

The filter SHALL NOT hide the group `No component type` or its files. The group SHALL show below the rows of the types, or below the message for no match.

#### Scenario: A script with no type and a filter

- **WHEN** the group `No component type` has the file `Orphan.ts`, and the person types `zzz`
- **THEN** the section shows `No component type matches the filter.` and, below it, the group with `Orphan.ts`

### Requirement: The keys of the list of the component types with a filter

While the filter hides rows, the arrow keys of the list SHALL move only between the shown rows, and Enter SHALL open the component type panel of the row with the focus. When the filter hides the row that has the tab stop of the list, the first shown row SHALL get the tab stop.

#### Scenario: The arrow keys skip a hidden row

- **WHEN** the model has the types `Coin`, `Image`, and `Item`, the row `Coin` has the tab stop, the person types `m`, which `Image` and `Item` match, and presses Tab to the list
- **THEN** the focus is on the row `Image`, and ArrowDown moves it to the row `Item`

#### Scenario: Enter on a shown row

- **WHEN** the filter `co` shows the row `Coin`, the focus is on that row, and the person presses Enter
- **THEN** the component type panel of `Coin` opens

### Requirement: The filter of the component types keeps its text

The text of `Filter component types` SHALL stay while the component type panel shows, and after `Back to the product panel`.

#### Scenario: Back to the filtered list

- **WHEN** the filter `co` shows the row `Coin`, the person opens the panel of `Coin`, and presses `Back to the product panel`
- **THEN** the box has the text `co`, and the list shows only the row `Coin`
