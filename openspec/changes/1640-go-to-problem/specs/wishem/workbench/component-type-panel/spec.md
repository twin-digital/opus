# Spec Delta

## MODIFIED Requirements

### Requirement: The tab Code shows the read-only code

The tab `Code` SHALL show the code files of the type from the code part, read-only, in the mono typeface, in a scrolling region that a keyboard can reach: the code file of the script, the sidecar of the script, then for each view sidecar of the type the view file and the view sidecar. A file that is not in the code part SHALL be left out. With two or more files, a select `File` SHALL select the file that shows; the first file SHALL show when the panel opens. The tab SHALL show the path of the file, and the number of each line in a column that is not a part of the text. With no file, it SHALL show `This type has no script. Make a wish in the tab Wish to make one.`

#### Scenario: The code of Color

- **WHEN** the designer opens the tab `Code` of `Color`
- **THEN** it shows `scripts/Color.ts` and the text of `Color.ts` of the part `product-code`, and no control can change the text

#### Scenario: New code

- **WHEN** a wish writes new code for `Color` while the tab is open
- **THEN** the tab shows the new code with no reload

#### Scenario: A view of the type

- **WHEN** the designer opens the tab `Code` of `Counter`, and selects `views/Count.tsx` in `File`
- **THEN** the tab shows the text of `views/Count.tsx` of the part `product-code`

## ADDED Requirements

### Requirement: The tab Code marks a line

When a go-to of the problems panel names a line of a file of the type, the tab `Code` SHALL show that file, mark that line in the role of the severity, scroll it into view, and show `Line <n>: <message>` below the code. A line after the end of the text SHALL give no mark and the text `Line <n> is not in the file now.` A panel that a go-to opens SHALL NOT move the focus.

#### Scenario: Line 3 of Count.ts

- **WHEN** a go-to names line 3 of `scripts/Count.ts` with an error
- **THEN** the tab `Code` of `Counter` shows `scripts/Count.ts`, line 3 is a marked line in view, and the text below the code is `Line 3: <message>`

### Requirement: The tab Code with a keyboard

In the tab `Code`, the focus order SHALL be the selected tab, the select `File` when it shows, then the code region.

#### Scenario: Two files

- **WHEN** the tab `Code` of `Counter` has the focus, and the designer presses Tab two times
- **THEN** the focus moves to `File`, then to the code region
