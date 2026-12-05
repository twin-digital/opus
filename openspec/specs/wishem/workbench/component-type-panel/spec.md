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

The panel SHALL show the label as a heading with the badge `Component type`, and the rows `Fields` (each field as `<label> · <type>`, read-only, or `No fields`), `Script` (the file path and the status badge, or the status badge only), `Views` (each view sidecar of the code part of the target for the type, that is the React views that the workbench holds, as `<name> · <kind>`, or `No views`), and `Used by` (`No entity`, `1 entity`, or `<n> entities` of the model of the target).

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

### Requirement: The tab Code shows the read-only code

The tab `Code` SHALL show the file path of the script and the code text of the code part, read-only, in the mono typeface, in a scrolling region that a keyboard can reach. With no script, it SHALL show `This type has no script. Make a wish in the tab Wish to make one.`

#### Scenario: The code of Color

- **WHEN** the designer opens the tab `Code` of `Color`
- **THEN** it shows `scripts/Color.ts` and the text of `Color.ts` of the part `product-code`, and no control can change the text

#### Scenario: New code

- **WHEN** a wish writes new code for `Color` while the tab is open
- **THEN** the tab shows the new code with no reload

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

The label, the field labels, the file path, the code, the stored wish, the view names, and the text of a fault SHALL show as plain text: no markup, link, or image comes from them.

#### Scenario: A stored wish with HTML

- **WHEN** the stored wish is `<img src=x onerror="window.injected=1"><script>window.injected=2</script> **bold** <a href="https://example.com">link</a>`
- **THEN** the box shows each character of that text, the panel has no `img`, `script`, `a`, `strong`, or `em` element from it, and `window.injected` is not set

### Requirement: A type that is gone

When the model of the target no longer has the type (for example after an undo), the panel SHALL show the zero state with the text `This component type is not in the <target>.` and the button `Back to the product panel`.

#### Scenario: An undo removes a new type

- **WHEN** the panel of a type that a wish added is open, and the designer undoes that wish
- **THEN** the panel shows `This component type is not in the product.`

### Requirement: The panel with a keyboard

The focus order SHALL be: `Back to the product panel`, the selected tab, then the content of the tab (the text of the prompt box and its button, or the code region). Left and Right SHALL move between the tabs and select them, and Home and End SHALL go to the first and the last tab. When the panel opens, the focus SHALL move to its heading.

#### Scenario: The arrow keys

- **WHEN** the tab `Wish` has the focus, and the designer presses Right
- **THEN** the tab `Code` has the focus and is selected, and Tab then moves the focus to the code region

### Requirement: The layout of the panel

At 1280 by 720 pixels, the panel SHALL take the width of the product panel beside the run area, and the code region SHALL scroll inside a maximum height. When the panel is less than 30rem wide, the rows SHALL show the name above the value, and no part SHALL need a horizontal scroll of the page; a long code line SHALL scroll inside the code region.

#### Scenario: A narrow viewport

- **WHEN** the panel of `Color` shows in a viewport 320 pixels wide
- **THEN** the page has no horizontal scroll, and the tabs, the box, and `Make a wish` are in the width
