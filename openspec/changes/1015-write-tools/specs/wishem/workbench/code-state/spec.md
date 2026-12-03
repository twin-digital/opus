## ADDED Requirements

### Requirement: One undo of a wish restores the code that its tools wrote

A `hub/rewind` to the position before the first input of a wish SHALL restore each code file that the tools of the wish wrote, SHALL remove each file that a write added, and SHALL keep the hand edits after the wish in `.wishem/replaced/`. The running product and the page SHALL load the restored code. A rewind SHALL NOT remove a file that was on the disk and was not state at that position.

#### Scenario: A write, a hand edit, and an undo

- **WHEN** `play` runs, a wish writes `Count.ts` with `+ 10` and the new script `Hold` with its sidecar, a person then edits `Count.ts` to `+ 100`, and a client rewinds to the position before the wish
- **THEN** `Count.ts` has its first bytes, `Hold.ts` and `Hold.script.json` do not exist, the line of the replaced hand edits names `scripts/Count.ts`, `play` still runs, its count does not go back, and each next tick adds 1

#### Scenario: A redo

- **WHEN** a client then rewinds to the position after the hand edit
- **THEN** `Count.ts` has the hand edit, `Hold.ts` has the code of the wish, and each tick of `play` adds 100

#### Scenario: A view of a wish on the page

- **WHEN** a wish writes the view `Count` with the text `Total`, the page shows `Total`, and a client rewinds to the position before the wish
- **THEN** the page shows the first text of the view with no action of a person

#### Scenario: A restart after an undo

- **WHEN** a person stops the workbench after the undo and starts it again with the same folders
- **THEN** the files and the part `product-code` have the first bytes of `Count.ts`, no `Hold` script exists, and `readScript` for `Count` holds `changedBy: "start"`

#### Scenario: A path that was not state

- **WHEN** `Leak.ts` was a link at the position `P`, a person then made it a regular file, so the state took it, a wish then wrote the script `Leak`, and a client rewinds to `P`
- **THEN** the rewind does not remove the file, and the terminal shows the line `is not removed: it was not state at that position`
