# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: The tab Code shows the read-only code`
- TO: `### Requirement: The tab Code shows and edits the code files`

## MODIFIED Requirements

### Requirement: The tab Code shows and edits the code files

The tab `Code` SHALL show the code files of the type from the code part, in the mono typeface: the script, its sidecar, then each view of the type and its sidecar, with no file that is not in the code part. The script and each view of a product type SHALL show in the editor of `wishem/workbench/code-editor`; each other file SHALL show read-only in a scrolling region that a keyboard can reach. With no file, the tab SHALL show `This type has no script. Make a wish in the tab Wish to make one.`

#### Scenario: The code of Color

- **WHEN** the designer opens the tab `Code` of `Color` in the product
- **THEN** it shows `scripts/Color.ts` and the text of `Color.ts` of the part `product-code` in the editor

#### Scenario: A type of the workbench

- **WHEN** the designer opens the tab `Code` of `AppBar` in the workbench
- **THEN** the text shows read-only, with no `Save`

#### Scenario: New code

- **WHEN** a wish writes new code for `Color` while the tab is open, and the editor has no text that is not saved
- **THEN** the tab shows the new code with no reload

### Requirement: The layout of the panel

At 1280 by 720 pixels, the panel SHALL take the width of the product panel beside the run area. The editor of the tab `Code` SHALL take the free height of the panel and show at least 15 lines; a read-only file SHALL scroll inside a maximum height. When the panel is less than 30rem wide, the rows SHALL show the name above the value, and no part SHALL need a horizontal scroll of the page; a long code line SHALL scroll inside the code region or the editor.

#### Scenario: A narrow viewport

- **WHEN** the panel of `Color` shows in a viewport 320 pixels wide
- **THEN** the page has no horizontal scroll, and the tabs, the box, and `Make a wish` are in the width

### Requirement: The content of a tab in the focus order

In the tab `Wish`, the focus order SHALL be the text of the prompt box, then its button. In the tab `Code`, it SHALL be the select `File` when it shows, then the code region or the editor, then `Save` when the file shows in the editor, then the buttons of the message of a change outside the editor when it shows.

#### Scenario: Two files

- **WHEN** the tab `Code` of `Counter` has the focus, and the designer presses Tab two times
- **THEN** the focus moves to `File`, then to the editor
