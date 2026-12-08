## MODIFIED Requirements

### Requirement: The panel shows the parts of the component type

The panel SHALL show the label as a heading with the badge `Component type`, the buttons `Rename` and `Remove component type`, and the rows `Fields`, `Script` (the file path and the status badge, or the status badge only), `Views` (each view sidecar of the code part of the target for the type, that is the React views that the workbench holds, as `<name> · <kind>`, or `No views`), and `Used by` (`No entity`, `1 entity`, or `<n> entities` of the model of the target).

#### Scenario: Color of the sample product

- **WHEN** the panel of `Color` of the sample product shows
- **THEN** it shows the heading `Color`, `color · string`, `scripts/Color.ts` with the badge `From wish`, `ClearColor · react`, and `1 entity`, and the tab `Wish` shows the stored wish of the sample

#### Scenario: Sprite with no script

- **WHEN** the panel of `Sprite` of the sample product shows
- **THEN** the row `Script` shows the badge `No script`, and the row `Views` shows `Sprite · react`

### Requirement: The panel with a keyboard

The focus order SHALL be: `Back to the product panel`, the edit controls of the type and of its fields (see "The edit controls in the focus order"), the field `Key of <name>` and the button `Save key of <name>` of each missing secret in the order of the row `Secrets`, the selected tab, then the content of the tab (the text of the prompt box and its button, or the code region). Left and Right SHALL move between the tabs and select them, and Home and End SHALL go to the first and the last tab. When the panel opens, the focus SHALL move to its heading.

#### Scenario: The arrow keys

- **WHEN** the tab `Wish` has the focus, and the designer presses Right
- **THEN** the tab `Code` has the focus and is selected, and Tab then moves the focus to the code region

#### Scenario: A missing key in the focus order

- **WHEN** the panel of `Generator` shows with the missing secret `fake-image`, and the focus is on `Add field`
- **THEN** Tab moves the focus to `Key of fake-image`, then to `Save key of fake-image`, then to the selected tab

## ADDED Requirements

### Requirement: The row Fields

The row `Fields` SHALL show each field as `<label> · <type>` with the buttons `Rename` and `Remove`, then the button `Add field`. With no field, it SHALL show `No fields` and the button `Add field`.

#### Scenario: A type with no field

- **WHEN** the panel of a new type `Player` with no field shows
- **THEN** the row `Fields` shows `No fields` and the button `Add field`

### Requirement: The edit controls in the focus order

The edit controls SHALL be in this focus order: `Rename` and `Remove component type` of the type, `Rename` and `Remove` of each field in the order of the fields, then `Add field`. An open form or check SHALL take the place of the button that opened it. The buttons SHALL show `Rename` and `Remove`, with the accessible names `Rename component type <label>`, `Remove component type <label>`, `Rename field <label>`, and `Remove field <label>`.

#### Scenario: The order for Color

- **WHEN** the panel of `Color` shows, and the focus is on `Back to the product panel`
- **THEN** Tab moves the focus to `Rename component type Color`, `Remove component type Color`, `Rename field color`, `Remove field color`, and `Add field`, in that order

### Requirement: The form of Add field

`Add field` SHALL open a form with the field `Label`, the select `Type` (each field type, default `string`), and the buttons `Add` and `Cancel`, with the focus on `Label`. For `bytes`, the form SHALL also show `Accepted media types` (default `image/*`, a list with commas). For `asset` and `asset-list`, it SHALL also show the select `Asset type` with `Any asset` (default) and each component type of the model.

#### Scenario: The extra control of bytes

- **WHEN** the designer opens the form and selects the type `bytes`
- **THEN** the form shows `Accepted media types` with `image/*`

### Requirement: Add field adds a field to the type

`Add` SHALL send one `add-field` input to the store of the target, with a new ID `fld_<UUID>`, the trimmed label, the type, `accept` for `bytes`, and `requires` (the ID of the selected type) for `asset` and `asset-list` when a type is selected. On success, the form SHALL close, the field SHALL show as the last row, and the focus SHALL go to `Add field`. Enter in a text input SHALL press `Add`. Escape and `Cancel` SHALL close the form with no input.

#### Scenario: A number field

- **WHEN** the panel of `Player` with no field shows, and the designer presses `Add field`, types `x`, selects `number`, and presses `Add`
- **THEN** the store gets one `add-field` input with a field of the label `x` and the type `number`, the row `Fields` shows `x · number`, and the definition file of `Player` holds the field

#### Scenario: A bytes field

- **WHEN** the designer adds the field `picture` of the type `bytes` with `Accepted media types` `image/png, image/webp`
- **THEN** the input holds `accept: ["image/png", "image/webp"]`

#### Scenario: An asset field with a type

- **WHEN** the model has the component type `Image`, and the designer adds the field `sprite` of the type `asset` with the asset type `Image`
- **THEN** the input holds `requires` with the ID of `Image`, and in the inspector the field of an entity offers only the assets that have an `Image` component

### Requirement: The page checks a label before the send

The page SHALL trim each label. For an empty label it SHALL show `Type a label.`, for a field label that another field of the type has `The type <type> has a field with the label <label>.`, and for a type label that another type of the model has `A component type has the label <label>.`, on the field `Label`, and SHALL send no input.

#### Scenario: A label that the type has

- **WHEN** the type `Player` has a field `x`, and the designer adds a field with the label `x`
- **THEN** the form shows `The type Player has a field with the label x.`, and the store gets no input

### Requirement: Rename changes the label of a field

`Rename` of a field row SHALL replace the label with the field `Label` (the current label) and the buttons `Save` and `Cancel`. `Save` SHALL send one `set-field-label` input with the trimmed label, and nothing when the label does not change. On success, the row SHALL show the new label, and the focus SHALL go to `Rename` of the row. Enter SHALL press `Save`, and Escape SHALL press `Cancel`.

#### Scenario: Rename x

- **WHEN** the designer presses `Rename field x` of `Player`, types `posX`, and presses Enter
- **THEN** the store gets one `set-field-label` input, the row shows `posX · number`, and each value of the field stays

### Requirement: Remove removes a field after a check of its values

`Remove` of a field row SHALL count the entities and the assets of the target model with a value for the field. With none, it SHALL send one `remove-field` input at once. Else it SHALL show a warning check with the title `Remove the field <label>?`, the text `<count> have a value for <label>. The values are removed with the field.`, and `Cancel` and `Remove`. After a removal, the focus SHALL go to `Rename` of the next row, else to `Add field`.

#### Scenario: Two entities have a value

- **WHEN** two entities have a `Player` component with a value for `x`, and the designer presses `Remove field x`
- **THEN** the check says `2 entities have a value for x. The values are removed with the field.`, and the store gets no input until the designer presses `Remove`

#### Scenario: After the removal

- **WHEN** the designer presses `Remove` of the check
- **THEN** the panel, the inspector of each entity, the definition file, and `state.json` no longer have the field `x`

#### Scenario: A script uses the removed field

- **WHEN** the product runs, the prop map of the script of `Color` names the field `color`, and the designer removes the field `color`
- **THEN** the script of `Color` shows as a script that waits, the product runs on, and the page stays usable

### Requirement: Rename changes the label of the type

`Rename` below the heading SHALL replace the heading with the field `Label` and the buttons `Save` and `Cancel`, with the behavior of the rename of a field. `Save` SHALL send one `set-component-type-label` input.

#### Scenario: Rename Player

- **WHEN** the designer renames `Player` to `Hero`
- **THEN** the heading is `Hero`, and the entity list and the inspector show `Hero` in place of `Player`

### Requirement: Remove component type refuses a type in use

When entities or assets of the target model have a component of the type, `Remove component type` SHALL send no input and SHALL show the danger callout `<label> cannot be removed. <count> <has or have> a <label> component. Remove these components first.`

#### Scenario: A type in use

- **WHEN** one entity has a `Player` component, and the designer presses `Remove component type`
- **THEN** the panel shows `Player cannot be removed. 1 entity has a Player component. Remove these components first.`, and the store gets no input

### Requirement: Remove component type removes a type that nothing uses

When no owner uses the type, `Remove component type` SHALL show a warning check with the title `Remove the component type <label>?`, the text `Its definition file is removed.`, the text `The script <path> stays, and runs on no entity.` when the type has a script, and `Cancel` and `Remove`. `Remove` SHALL send one `remove-component-type` input. On success, the product panel SHALL show again.

#### Scenario: A type that nothing uses

- **WHEN** no entity and no asset has a `Player` component, and the designer presses `Remove component type` and then `Remove`
- **THEN** the store gets one `remove-component-type` input, the definition file of `Player` is gone, and the product panel shows

### Requirement: The edit controls and the link

Each edit control SHALL be disabled while the page has no input port. While an input is sent, its button SHALL show the loading state, and the other edit controls SHALL be disabled. A refusal of the store SHALL show its text in the form or the check that sent the input, which SHALL stay open with its values.

#### Scenario: No connection

- **WHEN** the page has no input port
- **THEN** `Rename`, `Remove component type`, `Add field`, and each `Rename` and `Remove` of a field row are disabled

#### Scenario: A refused input

- **WHEN** the store refuses the `add-field` input for the media type `png`
- **THEN** the form stays open with its values and shows the text of the refusal
