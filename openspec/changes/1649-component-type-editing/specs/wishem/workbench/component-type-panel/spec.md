# Spec Delta

## MODIFIED Requirements

### Requirement: The panel shows in place of the product panel

The component type panel SHALL show in the place of the product panel, in a region with the name `Component type <label>`. The product panel SHALL stay mounted and hidden, so its selection stays. The button `Back to the product panel` SHALL close the panel. When the panel of a type that `New component type` made closes, or when the panel closes after `Remove component type`, the focus SHALL go to the button `New component type`.

#### Scenario: Close the panel

- **WHEN** the designer opens the panel of `Color` from the selected sample entity, and presses `Back to the product panel`
- **THEN** the product panel shows with the sample entity selected, and the focus is on the button `Color` of the inspector

#### Scenario: The wish box keeps the selection

- **WHEN** the panel of `Color` is open and the designer sends a wish from the wish box
- **THEN** the selection of the wish is the entity that the product panel selects

#### Scenario: Close the panel of a new type

- **WHEN** the person makes the type `Player` with `New component type`, and presses `Back to the product panel`
- **THEN** the product panel shows, and the focus is on `New component type`

### Requirement: The panel shows the parts of the component type

The panel SHALL show the label as a heading with the badge `Component type`, and the rows `Fields` (each field as `<label> · <type>`, or `No fields`), `Script` (the file path and the status badge, or the status badge only), `Views` (each view sidecar of the code part of the target for the type, that is the React views that the workbench holds, as `<name> · <kind>`, or `No views`), and `Used by` (`No entity`, `1 entity`, or `<n> entities` of the model of the target).

#### Scenario: Color of the sample product

- **WHEN** the panel of `Color` of the sample product shows
- **THEN** it shows the heading `Color`, `color · string`, `scripts/Color.ts` with the badge `From wish`, `ClearColor · react`, and `1 entity`, and the tab `Wish` shows the stored wish of the sample

#### Scenario: Sprite with no script

- **WHEN** the panel of `Sprite` of the sample product shows
- **THEN** the row `Script` shows the badge `No script`, and the row `Views` shows `Sprite · react`

### Requirement: The panel with a keyboard

The focus order SHALL be: `Back to the product panel`, the controls of a definition, the field `Key of <name>` and the button `Save key of <name>` of each missing secret in the order of the row `Secrets`, the selected tab, the content of the tab (the prompt box and its button, or the code region), and `Remove component type`. Left and Right SHALL move between the tabs and select them; Home and End SHALL go to the first and the last tab. When the panel opens, the focus SHALL move to its heading.

#### Scenario: The arrow keys

- **WHEN** the tab `Wish` has the focus, and the designer presses Right
- **THEN** the tab `Code` has the focus and is selected, and Tab then moves the focus to the code region

#### Scenario: A missing key in the focus order

- **WHEN** the panel of `Generator` shows with the missing secret `fake-image`, and the focus is on `Add field`
- **THEN** Tab moves the focus to `Key of fake-image`, then to `Save key of fake-image`, then to the selected tab

### Requirement: The layout of the panel

At 1280 by 720 pixels, the panel SHALL take the width of the product panel beside the run area, and the code region SHALL scroll inside a maximum height. When the panel is less than 30rem wide, the rows SHALL show the name above the value, and no part SHALL need a horizontal scroll of the page; a long code line SHALL scroll inside the code region. Each field line SHALL wrap: the label and the type first, the buttons on the next line.

#### Scenario: A narrow viewport

- **WHEN** the panel of `Color` shows in a viewport 320 pixels wide
- **THEN** the page has no horizontal scroll, and the tabs, the box, and `Make a wish` are in the width

## ADDED Requirements

### Requirement: The panel shows the controls of a definition

The heading SHALL have the button `Rename`. Each field line of the row `Fields` SHALL have the buttons `Rename` and `Remove`. The row `Fields` SHALL end with the button `Add field`. The panel SHALL show the button `Remove component type` below the tabs.

#### Scenario: A new type

- **WHEN** the panel of a type with no field shows
- **THEN** the row `Fields` shows `No fields` and the button `Add field`

### Requirement: The focus order of the controls of a definition

The controls of a definition SHALL take the focus in this order: `Rename` of the heading, then `Rename` and `Remove` of each field in the order of the fields, then `Add field`.

#### Scenario: The field controls in the focus order

- **WHEN** the panel of `Color` shows, and the focus is on `Back to the product panel`
- **THEN** Tab moves the focus to `Rename`, then to `Rename` and `Remove` of the field `color`, then to `Add field`

### Requirement: Add field adds a field

`Add field` SHALL show a form with the text field `Label`, the select `Type` with the ten field types in the order of the model, and `Add` and `Cancel`. `Add` SHALL send one `add-field` input to the store of the target, with the ID `fld_` and a new UUID in lowercase, the label with no space at the start or the end, and the type. When the store accepts it, the form SHALL close and the focus SHALL go to `Add field`.

#### Scenario: A number field and a text field

- **WHEN** the panel of `Player` with no field shows, and the person adds the field `x` of the type `number`, and then the field `title` of the type `string`
- **THEN** the store gets two `add-field` inputs, the row `Fields` shows `x · number` and `title · string` in that order, and the inspector of an entity with a `Player` component shows the rows `x` and `title`

#### Scenario: Escape

- **WHEN** the form is open and the focus is in it, and the person presses Escape
- **THEN** the form closes with no input, and the focus is on `Add field`

### Requirement: Add field asks for the values that a field type needs

For the type `bytes`, the form SHALL show the text field `Media types` with the value `image/*`; the input SHALL hold `accept`, the list of the items of the text split at commas, with no space at the start or the end. For the types `asset` and `asset-list`, the form SHALL show the select `Required type` with `Any` and the label of each type of the model; a type other than `Any` SHALL give `requires` with its ID. Each other field type SHALL show no extra control.

#### Scenario: An asset field that requires a type

- **WHEN** the model has the type `Image`, and the person adds the field `sprite` of the type `asset` with the required type `Image`
- **THEN** the input holds `requires` with the ID of `Image`, and the inspector shows the field `sprite` with the select of the assets that have an `Image` component

#### Scenario: A reference field

- **WHEN** the person adds the field `target` of the type `reference`
- **THEN** the input holds no `accept` and no `requires`, and the inspector shows the field `target` with the select of the entities

#### Scenario: Two media types

- **WHEN** the person adds the field `sound` of the type `bytes` with the text `audio/wav, audio/ogg`
- **THEN** the input holds `accept: ["audio/wav", "audio/ogg"]`

### Requirement: The form of a field refuses a label

`Add` SHALL be disabled while the label is empty or only spaces. When a field of the type has the same label, the form SHALL send no input and SHALL show `The type has a field with the label "<label>".`. When the store refuses the input, the form SHALL stay open with its values and SHALL show the refusal text of the store.

#### Scenario: A label that the type has

- **WHEN** the type has the field `x`, and the person adds a field with the label `x`
- **THEN** no input is sent, and the form shows `The type has a field with the label "x".`

#### Scenario: A media type that is not correct

- **WHEN** the person adds a `bytes` field with the text `pictures`
- **THEN** the store refuses the input, and the form shows the refusal text and keeps `pictures`

### Requirement: Rename changes a label

`Rename` of the heading and `Rename` of a field SHALL show a form in place of the label, with the text field `Label` that holds the label, and `Save` and `Cancel`. `Save` SHALL send one `set-label` input to the store of the target. Enter SHALL save, and Escape SHALL cancel. After the save or the cancel, the focus SHALL go to `Rename`.

#### Scenario: The label of a type

- **WHEN** the person renames the type `Player` to `Hero`
- **THEN** the heading shows `Hero`, and the entity list and the inspector show `Hero` for each entity with that component

#### Scenario: The label of a field keeps the values

- **WHEN** an entity has the value `3` for the field `x`, and the person renames the field `x` to `left`
- **THEN** the inspector shows the row `left` with the value `3`

### Requirement: The label form refuses a label

The label form SHALL refuse a label that is empty, or that is the label of another type of the model (for a type) or of another field of the type (for a field), with the texts of the forms of a new type and of a new field. It SHALL show the refusal text of the store and keep its text.

#### Scenario: The label of another type

- **WHEN** the model has the types `Player` and `Enemy`, and the person renames `Enemy` to `Player`
- **THEN** no input is sent, and the form shows `A component type has the label "Player".`

### Requirement: The count of the owners in a check

The count in the text of a check SHALL be `1 entity has`, `<n> entities have`, `1 asset has`, `<n> assets have`, or `<entities> and <assets> have`, from the model of the target.

#### Scenario: Entities and an asset

- **WHEN** two entities and one asset have a component of the type
- **THEN** the count is `2 entities and 1 asset have`

### Requirement: Remove asks before it loses values

`Remove` of a field SHALL send one `remove-field` input at once when no component of the type has a value for the field. Otherwise it SHALL show a check with the text `Remove the field <label>? <count> a value. The values are lost.`, `Cancel`, and the danger button `Remove`. The count SHALL follow the requirement "The count of the owners in a check". Escape SHALL do the same as `Cancel`.

#### Scenario: Two entities have a value

- **WHEN** two entities have a value for the field `x` of `Player`, and the person presses `Remove` of `x`
- **THEN** the check shows `Remove the field x? 2 entities have a value. The values are lost.`, and no input is sent

#### Scenario: Confirm

- **WHEN** the check of `x` shows, and the person presses the danger button `Remove`
- **THEN** the store gets one `remove-field` input, and the field `x` is gone from the panel, from the inspector, and from the definition file

#### Scenario: No value

- **WHEN** no component has a value for the field `title`, and the person presses `Remove` of `title`
- **THEN** the store gets one `remove-field` input with no check

### Requirement: Remove component type is refused while a component has the type

While a component of an entity or of an asset of the model of the target has the type, a press of `Remove component type` SHALL show a warning callout with the text `<label> cannot be removed. <count> a component of this type. Remove the components first.`, with the count of the requirement "The count of the owners in a check", and SHALL send no input.

#### Scenario: An entity has the type

- **WHEN** one entity has a `Player` component, and the person presses `Remove component type`
- **THEN** the panel shows `Player cannot be removed. 1 entity has a component of this type. Remove the components first.`, and no input is sent

### Requirement: Remove component type removes a type with no component

While no component has the type, `Remove component type` SHALL show a check with the text `Remove the component type <label>? Its definition file is removed.`, `Cancel`, and the danger button `Remove`. The danger button SHALL send one `remove-component-type` input. When the store accepts it, the panel SHALL close. When the store refuses it, the check SHALL show the refusal text.

#### Scenario: Remove Player

- **WHEN** no component has the type `Player`, and the person presses `Remove component type` and then `Remove`
- **THEN** the product panel shows, the model has no type `Player`, and the model folder has no definition file of `Player`

### Requirement: The controls of the panel need the input port

While the page has no input port, `Rename`, `Remove`, `Add field`, and `Remove component type` SHALL be disabled. While an input of a control is in flight, the button that sent it SHALL show its loading state, and the other controls of the panel SHALL stay enabled. A refused input SHALL show the refusal text next to its control, and SHALL keep the text of its form.

#### Scenario: Not connected

- **WHEN** the panel of `Color` shows and the page has no input port
- **THEN** `Rename`, each `Remove`, `Add field`, and `Remove component type` are disabled

### Requirement: The controls work while the product runs

Each control of the panel SHALL work while the product runs. The construct `play` SHALL get each change of the definitions, and a script that names a removed field in its prop map SHALL show as a script that waits. The page SHALL not fail.

#### Scenario: Remove a field that a script reads

- **WHEN** the product runs, the script of `Player` names the field `x` in its prop map, and the person removes the field `x`
- **THEN** the entity list marks each entity with a `Player` component as waiting, the run continues, and the panel shows no error of the page

#### Scenario: Add and rename while the product runs

- **WHEN** the product runs, and the person adds the field `speed` of the type `number` to `Counter`, and renames `Counter` to `Ticker`
- **THEN** the run continues, the inspector shows `Ticker` with the rows `count` and `speed`, and the page shows no error
