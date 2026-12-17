# Spec Delta

## ADDED Requirements

### Requirement: The zero state of the tab Code names the controls

With no file of a product type, the tab `Code` SHALL show `Select New script or New view to make one, or make a wish in the tab Wish.` below `This type has no script and no view.`, then the controls of `wishem/workbench/new-code`. No text of the tab SHALL say that a wish is the only way to make code.

#### Scenario: A product type with no file

- **WHEN** the designer opens the tab `Code` of the product type `Player`, which has no script and no view
- **THEN** the tab shows `This type has no script and no view.`, `Select New script or New view to make one, or make a wish in the tab Wish.`, `New script`, and `New view`

## MODIFIED Requirements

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

### Requirement: The content of a tab in the focus order

In the tab `Wish`, the focus order SHALL be the text of the prompt box, then its button. In the tab `Code`, it SHALL be `New script` and `New view` when they show, then the field `Name`, `Create`, and `Cancel` of the question for a name when it shows, then `Add to the prop map` when it shows, then the select `File` when it shows, then the code region or the editor, then `Save` when the file shows in the editor, then the buttons of the message of a change outside the editor when it shows.

#### Scenario: Two files

- **WHEN** the tab `Code` of `Counter` has the focus, and the designer presses Tab two times
- **THEN** the focus moves to `File`, then to the editor

#### Scenario: A script with no view

- **WHEN** the tab `Code` of `Player`, which has a script and no view, has the focus, and the designer presses Tab two times
- **THEN** the focus moves to `New view`, then to `File`
