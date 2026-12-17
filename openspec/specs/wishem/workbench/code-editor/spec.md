# wishem/workbench/code-editor Specification

## Purpose

TBD - created by archiving change 1662-code-tab-editor. Update Purpose after archive.

## Requirements

### Requirement: The files that the editor changes

The tab `Code` SHALL show an editor for a file of a component type of the product when the file is the code file of the script (`scripts/<name>.ts`) or a view file (`views/<name>.tsx`) with its sidecar in the code part. Each other file (a sidecar, a file of the workbench target) SHALL show read-only. The editor SHALL have TypeScript syntax for a script and TSX syntax for a view, the number of each line, and its own undo and redo of the text.

#### Scenario: The script of Count

- **WHEN** a person opens the tab `Code` of `Counter` in the product
- **THEN** the editor shows the text of `scripts/Count.ts` with line numbers, and the person can change the text

#### Scenario: A sidecar

- **WHEN** the person selects `scripts/Count.script.json` in `File`
- **THEN** the text shows read-only, with no `Save`

### Requirement: Each file keeps its text while the panel is open

Each file SHALL keep its text that is not saved, and its undo, while the panel is open, also when the person selects a different file or the tab `Wish`. When a file leaves the code part, the editor SHALL drop its text that is not saved: the path SHALL leave `File`, the mark `Not saved`, and the check before a close.

#### Scenario: Text kept across files

- **WHEN** the person changes `scripts/Count.ts`, selects `views/Count.tsx`, and selects `scripts/Count.ts` again
- **THEN** the editor shows the changed text and `Not saved`, and Ctrl+Z removes the change

#### Scenario: A file that leaves the code part

- **WHEN** the person changes `scripts/Count.ts` and a rewind removes the file
- **THEN** `File` does not name `scripts/Count.ts`, and `Back to the product panel` closes with no check

### Requirement: Save writes the file after the check

`Save` and Ctrl+S (Cmd+S on macOS) in the tab `Code` SHALL send the text of the editor to `POST /@wishem/code/save`. While the save runs, `Save` SHALL be disabled. Ctrl+S SHALL never open the save dialog of the browser while the focus is in the tab `Code`.

#### Scenario: A number in Count

- **WHEN** a person changes `1` to `2` in `scripts/Count.ts` and presses Ctrl+S
- **THEN** the status line is `Saved.`, the file on the disk holds `2`, and the running product adds 2 at each tick

### Requirement: The status line of a save

After a written save, the status line SHALL be `Saved.`, `Saved. The check found 1 problem.`, `Saved. The check found <n> problems.` (for 2 or more, with `more` added), or `Saved. The check did not run: <reason>`. After a refused save, it SHALL be `Not saved. <reason>`, and the text of the editor SHALL stay.

#### Scenario: A file that is too large

- **WHEN** the person saves a text of 300000 bytes
- **THEN** the status line is `Not saved. The code has 300000 bytes. The limit is 262144 bytes.`, and the file does not change

### Requirement: A save with problems is written

A save SHALL write the file also when the check finds problems or a syntax error. The editor SHALL mark the line of each problem of the last save, with the message on the mark, and SHALL show a list `Problems of the last save` below the editor with one item `Line <n>, column <c>: <code> <message>` for each problem, and `<n> more problems` when the check gave more. The marks and the list SHALL stay until the next save or a load of the file.

#### Scenario: A type error

- **WHEN** a person writes `const n: number = 'a'` on line 4 of `scripts/Count.ts` and saves
- **THEN** the file holds the text, line 4 has a mark, the list holds `Line 4, column 7: TS2322 Type 'string' is not assignable to type 'number'.`, and the status line is `Saved. The check found 1 problem.`

#### Scenario: A syntax error

- **WHEN** the person removes a closing brace and saves
- **THEN** the file holds the text, the line of the error has a mark, and the workbench stays usable

### Requirement: The mark of text that is not saved

While the text of the editor differs from the text of the file that it loaded or saved, the tab `Code` SHALL show the badge `Not saved` beside the file path, and the select `File` SHALL add ` (not saved)` to the name of each such file.

#### Scenario: A key and a save

- **WHEN** a person types one character, and then saves
- **THEN** `Not saved` shows after the key, and leaves after the save

### Requirement: A change of the file outside the editor

When the text of the file in the code part changes, and the editor has no text that is not saved, the editor SHALL show the new text. When the editor has text that is not saved, it SHALL keep its text and show the message `<path> changed outside the editor.` with the buttons `Keep my text` and `Load the file`.

#### Scenario: A second program

- **WHEN** the editor has text that is not saved, and a text editor of the computer changes `scripts/Count.ts`
- **THEN** the message shows; `Load the file` shows the text of the text editor; `Keep my text` keeps the text, and the next save writes it

### Requirement: The choices of a change outside the editor

`Keep my text` SHALL take the new text as the base of the next save. `Load the file` SHALL show the new text and remove `Not saved`. A save whose base differs from the file SHALL write nothing and SHALL show the same message.

#### Scenario: A save on a changed file

- **WHEN** a wish changes `scripts/Count.ts` during a save of the editor
- **THEN** the file holds the text of the wish, and the message shows

#### Scenario: Undo last wish

- **WHEN** a wish changed `scripts/Count.ts`, the editor has no text that is not saved, and the person presses `Undo last wish`
- **THEN** the editor shows the text from before the wish

### Requirement: The check before a close

A close of the component type panel while a file has text that is not saved SHALL show the check `Leave with text that is not saved?`, which names each such file, with the buttons `Leave` and `Cancel`, and SHALL move the focus to `Cancel`. `Cancel` SHALL keep the panel and the text. `Leave` SHALL close the panel. A reload or a close of the page while a file has text that is not saved SHALL ask through the browser.

#### Scenario: Cancel

- **WHEN** `scripts/Count.ts` has text that is not saved, and the person presses `Back to the product panel`, then `Cancel`
- **THEN** the panel stays open with the text and `Not saved`

### Requirement: The editor with a keyboard

Tab SHALL move the focus into the editor. In the editor, Tab SHALL indent; Esc, then Tab, SHALL move the focus out of the editor. The line below the editor SHALL be `Ctrl+S saves. Esc, then Tab, leaves the editor.`. The text region SHALL have the name `Code of <path>`. The tab `Code` SHALL have no violation of axe.

#### Scenario: Only the keyboard

- **WHEN** a person moves to the editor with Tab, types, presses Ctrl+S, then Esc and Tab
- **THEN** the file is saved, and the focus is on `Save`

### Requirement: The height of the editor

The editor SHALL take the free height of the panel, and SHALL show at least 15 lines. A long line SHALL scroll inside the editor.

#### Scenario: 1440 by 900

- **WHEN** a person opens the tab `Code` of `Counter` at 1440 by 900 pixels
- **THEN** the box of the editor is in the viewport, and its height is at least 15 times the line height of the editor

### Requirement: The marked line of a go-to in the editor

When a go-to of the problems panel names a line of an editable file, the editor SHALL mark the line in the role of the severity and scroll it into view.

#### Scenario: Line 3 of Count.ts

- **WHEN** a go-to names line 3 of `scripts/Count.ts`
- **THEN** the editor shows `scripts/Count.ts` with line 3 marked and in view

### Requirement: The route of a save

`POST /@wishem/code/save` SHALL take the JSON body `{ "target", "path", "code", "base" }` from the origin of the page only, and SHALL answer with the outcome of `saveCode` as JSON and the status 200. A request from a different origin SHALL get 403, a different method 405, a body that is not of this shape 400, and a body above 2 MiB 413. A refusal SHALL write nothing.

#### Scenario: A save of Count.ts

- **WHEN** the page posts `{ "target": "product", "path": "scripts/Count.ts", "code": "<text>", "base": "<old text>" }`
- **THEN** the answer is 200 with `{ "status": "saved", "seq": <n>, "problems": [], "more": 0 }`
