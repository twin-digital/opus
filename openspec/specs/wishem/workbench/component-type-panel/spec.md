# wishem/workbench/component-type-panel Specification

## Purpose

Defines the component type panel of the workbench page: how it opens and closes, what it shows about one component type, the status of its script, the tabs Wish and Code, and the send of its stored wish.

## Requirements

### Requirement: The panel shows in place of the product panel

The component type panel SHALL show in the place of the product panel, in a region with the name `Component type <label>`. The product panel SHALL stay mounted and hidden, so its selection stays. The button `Back to the product panel` SHALL close the panel.

#### Scenario: Close the panel

- **WHEN** the designer opens the panel of `Color` from the selected sample entity, and presses `Back to the product panel`
- **THEN** the product panel shows with the sample entity selected, and the focus is on the button `Color` of the inspector

#### Scenario: The wish box keeps the selection

- **WHEN** the panel of `Color` is open and the designer sends a wish from the wish box
- **THEN** the selection of the wish is the entity that the product panel selects

### Requirement: The panel shows the parts of the component type

The panel SHALL show the label as a heading with the badge `Component type`, the buttons `Rename` and `Remove component type`, and the rows `Fields`, `Script` (the file path and the status badge, or the status badge only), `Views` (each view sidecar of the code part of the target for the type, that is the React views that the workbench holds, as `<name> · <kind>`, or `No views`), and `Used by` (`No entity`, `1 entity`, or `<n> entities` of the model of the target).

#### Scenario: Color of the sample product

- **WHEN** the panel of `Color` of the sample product shows
- **THEN** it shows the heading `Color`, `color · string`, `scripts/Color.ts` with the badge `From wish`, `ClearColor · react`, and `1 entity`, and the tab `Wish` shows the stored wish of the sample

#### Scenario: Sprite with no script

- **WHEN** the panel of `Sprite` of the sample product shows
- **THEN** the row `Script` shows the badge `No script`, and the row `Views` shows `Sprite · react`

### Requirement: The status of the script

The status SHALL be `No script` when no script sidecar of the code part of the target has the component type; else `Error` when the fault of the update part of the target names the script; else `From wish` when the `wishCode` of the sidecar is the code mark of its stored wish (empty with none) and the code text of the part; else `Hand-written`. The status SHALL follow the parts with no reload of the page.

#### Scenario: A hand edit after a wish

- **WHEN** a wish wrote `Color.ts`, the panel shows `From wish`, and a person edits `Color.ts` in a text editor
- **THEN** the panel shows `Hand-written` after the code storage takes the edit, and the product runs the new code

#### Scenario: A new wish after a hand edit

- **WHEN** the status is `Hand-written`, the designer presses `Make a wish`, and the agent writes the script
- **THEN** the status is `From wish`

#### Scenario: A stored wish with no write after it

- **WHEN** the status is `From wish`, the designer sends a changed stored wish, and the wish stops, fails, or ends with no `writeScript`
- **THEN** the panel shows `Hand-written` for the script, and shows `No script` for a type with no script

#### Scenario: A wish from the wish box changes a script with no stored wish

- **WHEN** a script has no stored wish, and a wish from the wish box writes new code for it with no stored wish
- **THEN** the panel shows `Hand-written`

#### Scenario: A wish from the wish box changes a script that has a stored wish of the designer

- **WHEN** the status is `From wish`, the stored wish has `by: "designer"`, and a wish from the wish box writes new code for the script with no new stored wish
- **THEN** the panel shows `Hand-written`, and the stored wish does not change

#### Scenario: A wish from the wish box changes a script that has a stored wish of the agent

- **WHEN** a wish from the wish box writes new code for a script that has a stored wish of the agent, with a new stored wish
- **THEN** the panel shows `From wish`, and the tab `Wish` shows the new stored wish

#### Scenario: An undo or a rewind keeps the status

- **WHEN** one undo or one rewind removes the write of such a wish
- **THEN** the panel shows the status and the stored wish from before that wish

#### Scenario: A restart keeps the status

- **WHEN** the status is `From wish`, and the workbench stops and starts again
- **THEN** the panel shows `From wish`

### Requirement: The status Error shows the error of the handler

When the status is `Error`, the panel SHALL show a danger callout with the title `Script error` and the text of the fault as the inspector shows it. The product target SHALL use the fault of the stage link of `play`, and the workbench target the fault of the part `update` of the page port.

#### Scenario: A handler that paused the construct

- **WHEN** the handler `time/advance` of `Color` throws `Error: boom`, and the construct pauses
- **THEN** the panel of `Color` shows `Error` and the text `The script Color failed at the event time/advance: Error: boom`

### Requirement: The panel has the tabs Wish and Code

Below the rows, the panel SHALL have a tab list with the name `Component type views` and the tabs `Wish` and `Code`. `Wish` SHALL be selected when the panel opens.

#### Scenario: Select Code

- **WHEN** the designer presses the tab `Code`
- **THEN** the tab `Code` is selected and its panel shows, and the panel of `Wish` does not show

### Requirement: The tab Code shows and edits the code files

The tab `Code` SHALL show the code files of the type from the code part, in the mono typeface: the script, its sidecar, then each view of the type and its sidecar, with no file that is not in the code part. The script and each view of a product type SHALL show in the editor of `wishem/workbench/code-editor`; each other file SHALL show read-only in a scrolling region that a keyboard can reach. With no file, the tab SHALL show `This type has no script and no view.`

#### Scenario: The code of Color

- **WHEN** the designer opens the tab `Code` of `Color` in the product
- **THEN** it shows `scripts/Color.ts` and the text of `Color.ts` of the part `product-code` in the editor

#### Scenario: A type of the workbench

- **WHEN** the designer opens the tab `Code` of `AppBar` in the workbench
- **THEN** the text shows read-only, with no `Save`

#### Scenario: New code

- **WHEN** a wish writes new code for `Color` while the tab is open, and the editor has no text that is not saved
- **THEN** the tab shows the new code with no reload

#### Scenario: A type of the workbench with no file

- **WHEN** the designer opens the tab `Code` of a workbench type with no script and no view
- **THEN** the tab shows `This type has no script and no view.`

### Requirement: The tab Wish shows the stored wish

The tab `Wish` SHALL show a prompt box with the name `Stored wish`, the placeholder `Describe what this component type does.`, and the text of the stored wish of the sidecar. A stored wish with `by: "agent"` SHALL show the line `The agent wrote this wish.` A stored wish that is not correct SHALL show its problem text. A change of the text SHALL send nothing.

#### Scenario: An edit does not start the agent

- **WHEN** the designer changes the text in the box and does not press Enter or `Make a wish`
- **THEN** the hub gets no input, and the sidecar does not change

### Requirement: Make a wish sends the stored wish

Enter or `Make a wish` SHALL send one `agent/wish` with a new wish ID, the text of the box, the place `{ "kind": "component-type", "target": <target>, "componentType": <ID> }`, the selection of the product panel, and the last turns of the part `agent`. For a type with no script, the agent makes the script.

#### Scenario: Make a wish for Color

- **WHEN** the designer types `Flicker between warm colors, two times a second.` in the panel of `Color` of the product and presses `Make a wish`
- **THEN** the hub gets `agent/wish` with that text and the place `{ "kind": "component-type", "target": "product", "componentType": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512" }`

#### Scenario: Make a wish for a type with no script

- **WHEN** the designer types `Hold still.` in the panel of `Sprite` and presses `Make a wish`, and the agent writes the script `Sprite`
- **THEN** the status is `From wish`, the tab `Code` shows `scripts/Sprite.ts`, and the box shows `Hold still.`

### Requirement: One wish runs at a time in the panel

While a wish of this panel runs, the prompt box SHALL be in the working state with `Stop`, and `Stop` SHALL send `agent/stop` for that wish. While a different wish runs, the box SHALL be disabled with the reason `A wish runs.` With no input port, it SHALL be disabled with the reason `Not connected`. A refused send SHALL show `Not sent. ` and the reason, and the box SHALL keep the text.

#### Scenario: A wish of the wish box runs

- **WHEN** a wish from the wish box runs, and the panel of `Color` is open
- **THEN** the box of the panel is disabled with the reason `A wish runs.`

### Requirement: The box shows the stored wish after a wish

When a wish of this panel ends, and when the stored wish changes while no wish of this panel runs, the box SHALL show the text of the stored wish; with no stored wish after an ended wish, the box SHALL show the sent text. When the focus was in the box, it SHALL stay on the text of the box.

#### Scenario: An undo of the wish

- **WHEN** a wish of the panel of `Color` changed the stored wish, and the designer selects `Undo last wish`
- **THEN** the box shows the earlier stored wish

### Requirement: Each text of the panel shows as plain text

The label, the field labels, the file path, the code, the stored wish, the view names, the secret names, the problem text of a `secrets` entry, and the text of a fault SHALL show as plain text: no markup, link, or image comes from them.

#### Scenario: A stored wish with HTML

- **WHEN** the stored wish is `<img src=x onerror="window.injected=1"><script>window.injected=2</script> **bold** <a href="https://example.com">link</a>`
- **THEN** the box shows each character of that text, the panel has no `img`, `script`, `a`, `strong`, or `em` element from it, and `window.injected` is not set

#### Scenario: A secrets problem with HTML

- **WHEN** the sidecar of `Generator` holds `"secrets": ["<img src=x onerror=\"window.injected=3\">"]`
- **THEN** the row `Secrets` shows the problem text with each character of that name, the panel has no `img` or `script` element from it, and `window.injected` is not set

### Requirement: A type that is gone

When the model of the target no longer has the type (for example after an undo), the panel SHALL show the zero state with the text `This component type is not in the <target>.` and the button `Back to the product panel`.

#### Scenario: An undo removes a new type

- **WHEN** the panel of a type that a wish added is open, and the designer undoes that wish
- **THEN** the panel shows `This component type is not in the product.`

### Requirement: The panel with a keyboard

The focus order SHALL be: `Back to the product panel`, the edit controls in their order, the field `Key of <name>` and the button `Save key of <name>` of each missing secret in the order of the row `Secrets`, the selected tab, then the content of the tab. Left and Right SHALL move between the tabs and select them, and Home and End SHALL go to the first and the last tab. When the panel opens, the focus SHALL move to its heading, except when a go-to of the problems panel opens it.

#### Scenario: The arrow keys

- **WHEN** the tab `Wish` has the focus, and the designer presses Right
- **THEN** the tab `Code` has the focus and is selected, and Tab then moves the focus to `File` when it shows, else to the code region

#### Scenario: A missing key in the focus order

- **WHEN** the panel of `Generator` shows with the missing secret `fake-image`, and the focus is on `Add field`
- **THEN** Tab moves the focus to `Key of fake-image`, then to `Save key of fake-image`, then to the selected tab

#### Scenario: A go-to keeps the focus

- **WHEN** a person presses Enter on a row of line 3 of `scripts/Count.ts`
- **THEN** the panel of `Counter` opens, and the focus stays on the row

### Requirement: The layout of the panel

At 1280 by 720 pixels, the panel SHALL take the width of the product panel beside the run area. The editor of the tab `Code` SHALL take the free height of the panel and show at least 15 lines; a read-only file SHALL scroll inside a maximum height. When the panel is less than 30rem wide, the rows SHALL show the name above the value, and no part SHALL need a horizontal scroll of the page; a long code line SHALL scroll inside the code region or the editor.

#### Scenario: A narrow viewport

- **WHEN** the panel of `Color` shows in a viewport 320 pixels wide
- **THEN** the page has no horizontal scroll, and the tabs, the box, and `Make a wish` are in the width

### Requirement: The panel shows the declared secrets of the script

The panel SHALL show the row `Secrets` after the row `Script`. The row SHALL show each secret that the sidecar of the script declares, in the order of the sidecar, with the success badge `Stored` when the secret store holds it, else the warning badge `Needs a key`. With no declared secret, the row SHALL show `None`. A `secrets` entry that is not correct SHALL show its problem text as plain text.

#### Scenario: A missing key

- **WHEN** the script `Generator` declares `fake-image`, and the secret store does not hold it
- **THEN** the row `Secrets` shows `fake-image` with the badge `Needs a key`

#### Scenario: No declared secret

- **WHEN** the panel of `Color` of the sample product shows
- **THEN** the row `Secrets` shows `None`

### Requirement: The panel shows Needs a key in its header

When one or more declared secrets are missing, the header of the panel SHALL show the warning badge `Needs a key` next to the badge `Component type`. When the store holds each declared secret, the header SHALL show no such badge. The badge SHALL follow the names of the store with no reload of the page.

#### Scenario: Before and after the key

- **WHEN** the panel of `Generator` shows `Needs a key`, and a person adds the key `fake-image` in the panel
- **THEN** the header shows no badge `Needs a key`, and the row shows `Stored`

### Requirement: The panel waits for the secret store

While the page reads the secret store for the first time, the row `Secrets` SHALL show each declared name with a `Spinner` and `Reading the secret store`, and the header SHALL show no `Needs a key`. When the store gives an error, the row SHALL show each declared name and the error text as plain text in a danger callout, and the header SHALL show no `Needs a key`. In both states the panel SHALL show no form and no badge `Stored` or `Needs a key`.

#### Scenario: The first read

- **WHEN** the page has not yet got the answer of `GET /@wishem/secrets`, and the panel of `Generator` shows
- **THEN** the row `Secrets` shows `fake-image` with `Reading the secret store`, and the panel has no field `Key of fake-image`

#### Scenario: A store that is not correct

- **WHEN** the secret store gives the error `The secret store /tmp/w950/secrets.json is not correct: the text is not valid JSON.`
- **THEN** the row shows that text in a danger callout, with no form and no badge

### Requirement: The panel asks for a missing key

For each missing secret, the row SHALL show a form with the password field `Key of <name>` and the button `Save key` (its accessible name is `Save key of <name>`). `Save key` SHALL send `PUT /@wishem/secrets/<name>`. After a success, the field SHALL clear, the line `The key of <name> is saved.` SHALL show, and the focus SHALL move to the name of the secret in the row. A refusal SHALL show its text under the field, and the field SHALL keep its text.

#### Scenario: Save a key

- **WHEN** a person types `fake-key-5f2c` in `Key of fake-image`, and presses `Save key`
- **THEN** the store holds the key, the row shows `Stored`, and no element of the page holds `fake-key-5f2c`

#### Scenario: A short key

- **WHEN** a person types `abc`, and presses `Save key`
- **THEN** the field shows `A secret value has 8 to 4096 characters and no line break or control character.`, and the store does not change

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

`Remove` of a field row SHALL count the entities and the assets of the target model with a value for the field. With none, it SHALL send one `remove-field` input at once. Else it SHALL show a warning check with the title `Remove the field <label>?`, the text `<count> has a value for <label>. The values are removed with the field.` (`have` for more than one), and `Cancel` and `Remove`. After a removal, the focus SHALL go to `Rename` of the next row, else to `Add field`.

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

### Requirement: The select File and the line numbers

With two or more files, the tab `Code` SHALL show a select `File` that selects the file that shows; the first file SHALL show when the panel opens. The tab SHALL show the path of the file, and the number of each line in a column that is not a part of the text.

#### Scenario: A view of the type

- **WHEN** the designer opens the tab `Code` of `Counter`, and selects `views/Count.tsx` in `File`
- **THEN** the tab shows the text of `views/Count.tsx` of the part `product-code`

### Requirement: The tab Code marks a line

When a go-to of the problems panel names a line of a file of the type, the tab `Code` SHALL show that file, mark that line in the role of the severity, scroll it into view, and show `Line <n>: <message>` below the code. A line after the end of the text SHALL give no mark and the text `Line <n> is not in the file now.`

#### Scenario: Line 3 of Count.ts

- **WHEN** a go-to names line 3 of `scripts/Count.ts` with an error
- **THEN** the tab `Code` of `Counter` shows `scripts/Count.ts`, line 3 is a marked line in view, and the text below the code is `Line 3: <message>`

### Requirement: The content of a tab in the focus order

In the tab `Wish`, the focus order SHALL be the text of the prompt box, then its button. In the tab `Code`, it SHALL be `New script` and `New view` when they show, then the field `Name`, `Create`, and `Cancel` of the question for a name when it shows, then `Add to the prop map` when it shows, then the select `File` when it shows, then the code region or the editor, then `Save` when the file shows in the editor, then the buttons of the message of a change outside the editor when it shows.

#### Scenario: Two files

- **WHEN** the tab `Code` of `Counter` has the focus, and the designer presses Tab two times
- **THEN** the focus moves to `File`, then to the editor

#### Scenario: A script with no view

- **WHEN** the tab `Code` of `Player`, which has a script and no view, has the focus, and the designer presses Tab two times
- **THEN** the focus moves to `New view`, then to `File`

### Requirement: The zero state of the tab Code names the controls

With no file of a product type, the tab `Code` SHALL show `Select New script or New view to make one, or make a wish in the tab Wish.` below `This type has no script and no view.`, then the controls of `wishem/workbench/new-code`. No text of the tab SHALL say that a wish is the only way to make code.

#### Scenario: A product type with no file

- **WHEN** the designer opens the tab `Code` of the product type `Player`, which has no script and no view
- **THEN** the tab shows `This type has no script and no view.`, `Select New script or New view to make one, or make a wish in the tab Wish.`, `New script`, and `New view`
