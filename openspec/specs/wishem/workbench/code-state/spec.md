# wishem/workbench/code-state Specification

## Purpose

Defines the code of the workbench and of the product in the state of the workbench construct: where the code parts come from, and how a rewind of the workbench restores the files, the product constructs, and the page.

## Requirements

### Requirement: The workbench construct holds the code of the workbench and of the product

The `start` script SHALL keep the part `code` for the workbench scripts folder and the workbench views folder, and, with `--product` and a product scripts folder or a product views folder, the part `product-code` for these folders. With `--no-scripts`, `code` SHALL hold no script. `wishem workbench` SHALL keep the same parts. `wishem start` and a product build SHALL have no code part.

#### Scenario: A workbench with a product

- **WHEN** a person runs the `start` script with `--product`, `--product-scripts`, and `--product-views` for copies of the sample product
- **THEN** a client of the link gets the parts `code` and `product-code`, with `scripts/AppBar.ts` in the first and `scripts/Count.ts` and `views/Count.tsx` in the second

#### Scenario: No product

- **WHEN** a person runs the `start` script with no product
- **THEN** the welcome message has the part `code` and no part `product-code`

#### Scenario: The wishem command

- **WHEN** a person runs `wishem start` with `--product` and `--product-scripts`
- **THEN** the welcome message has no part `code` and no part `product-code`

### Requirement: A rewind of the workbench restores the code files

A `hub/rewind` of the workbench construct SHALL restore the files of the scripts, the views, and the sidecars of both targets, except a folder that is only read. A rewind to a later position SHALL give the later files again. A rewind SHALL restore each file, also a file that a person edited after the position and that no wish changed. The terminal SHALL name the hand edits that it replaced or removed, the folder with the replaced files, and the position that gives them again.

#### Scenario: Undo and redo of three files

- **WHEN** a person edits `AppBar.ts`, `Count.ts`, and `Count.tsx`, a client rewinds to the position before the edits, and then to the position after them
- **THEN** the three files have their first bytes after the first rewind, and the edited bytes after the second

#### Scenario: The line of the replaced hand edits

- **WHEN** a person edits `AppBar.ts`, `Count.ts`, and `Count.tsx`, and a client rewinds to the position before the edits
- **THEN** the terminal shows one line for the workbench with `scripts/AppBar.ts`, and one line after `wishem: product: ` with `scripts/Count.ts` and `views/Count.tsx`, each with its folder and the sequence number before the rewind, and a rewind to that number gives the edited bytes

#### Scenario: A hand edit of a different file after a change

- **WHEN** an input changes `Count.ts`, a person then edits `Count.tsx`, and a client rewinds to the position before the input
- **THEN** both files have their first bytes, and the line of the replaced hand edits names `views/Count.tsx` and does not name `scripts/Count.ts`

#### Scenario: The folders of the two targets

- **WHEN** a rewind takes an edit of `AppBar.ts` and an edit of `Count.ts` from the disk
- **THEN** `.wishem/replaced/<time>/scripts/` of the workbench model folder has the edited `AppBar.ts`, the one of the product model folder has the edited `Count.ts`, and `git status` of a project of `wishem new` shows neither

### Requirement: A rewind does not write the views of the installed workbench

With `writeViews: false`, the views folder of the workbench SHALL be only read (`wishem/host-nodejs/code-storage`). A rewind SHALL NOT restore a view of it: the state follows the disk, and one line says it.

#### Scenario: A view of the installed workbench

- **WHEN** the workbench starts with `writeViews: false` and a product, a person edits `AppBar.tsx` of the views folder of the workbench and `Count.tsx` of the product, and a client rewinds to the position before the edits
- **THEN** `Count.tsx` has its first bytes, `AppBar.tsx` and the part `code` have the edit, the terminal shows one line that the folder is only read, and after a restart the part `code` has the edit

### Requirement: A start repairs the code folders before a program reads them

The `start` script SHALL repair the code folders of both targets that it can write (`wishem/host-nodejs/code-storage`) before it checks the product scripts and before it starts the workbench script process.

#### Scenario: A start after a crash

- **WHEN** a kill cut a write of `AppBar.ts` after the move, and a person runs the `start` script
- **THEN** the terminal shows that `AppBar.ts` was put back before the line of the workbench script process, the workbench starts, and a rename of the title adds 1 to `renames`

### Requirement: A rewind loads the restored code in the product constructs and the page

After a rewind that changes product scripts, each running product construct SHALL load the restored scripts and SHALL keep its live state. After a rewind that changes a React view or a sidecar, the open page SHALL draw the restored view with no action of a person. A rewind that restores the definitions and the code SHALL end with both restored.

#### Scenario: The running product

- **WHEN** `play` runs with the edit `+ 10` of `Count.ts` and the edited text of `Count.tsx`, and a client rewinds to the position after the start of `play` and before the edits
- **THEN** `play` still runs, its count does not go back, each next tick adds 1, and the page shows the first text of the view

#### Scenario: A definition and code

- **WHEN** one input adds a field to `Count`, a later hand edit uses it in `Count.ts` and its sidecar, and a client rewinds to the position before both
- **THEN** at the end, the definition file has no such field, the files have their first bytes, and `play` runs the first code with no fault

#### Scenario: A rewind that starts a product construct

- **WHEN** the start of `play` failed with the edited code, and a client rewinds to a position where `play` ran
- **THEN** `play` can start before the files are written and fail with the edited code, the files are restored, and a person then presses Run (`constructs/stop`, then `constructs/start`, as for each failed construct) and `play` runs the restored code

#### Scenario: A view that a rewind removes

- **WHEN** a person adds a view and its sidecar for a component type with no view, and a client rewinds to the position before
- **THEN** the two files do not exist, and the page draws no such view

### Requirement: A rewind restores the code while the script process is down

When the workbench script process failed, a rewind SHALL restore the code files in the same way. The workbench SHALL NOT start a script process. The next start of the workbench SHALL run the restored code.

#### Scenario: A killed script process

- **WHEN** a person edits `AppBar.ts`, the script process is killed, a client rewinds to the position before the edit, and the person stops and starts the workbench
- **THEN** the file has its first bytes after the rewind, no script process runs before the stop, and after the start a rename of the title adds 1 to `renames`

### Requirement: A different process can replay a record with code

A function of `construct-manager` SHALL make a library of scripts for the replay of a record: for each version of the record, it SHALL find the code of that digest in the code part of a record of the workbench, and SHALL load it. The record of a product construct SHALL be replayed with the code of `product-code` of the workbench. A version whose code is not in the record or does not load SHALL give the error of a version that is not loaded.

#### Scenario: A workbench record in a new process

- **WHEN** a hub records a rename with the version 1, a `set-files` and a reload to the version 2, a second rename, and a rewind, the record goes as JSON to a new process that has no scripts folder, and that process replays it
- **THEN** the parts `store`, `update`, and `code` are equal to the parts of the first hub

#### Scenario: A product record in a new process

- **WHEN** the record of `play` with ticks before and after a reload and the record of the workbench go to a new process
- **THEN** the replay gives the count of `play`

#### Scenario: A version that the record does not hold

- **WHEN** the record has a reload to the version 2 whose digest no code of the record has
- **THEN** the replay fails with `The version 2 of the scripts is not loaded in this process.`, and no script of a different version runs

#### Scenario: A version whose code does not load

- **WHEN** the code of the version 2 imports `./lib/x.ts` of a sub-folder, which no part holds
- **THEN** the function gives a library with no set for the version 2 and with the set of each other version, and a replay of an input of the version 2 gives the error of a version that is not loaded

### Requirement: No client of a page can change code

A client of the link of the workbench SHALL NOT be able to send `code/set-files` or `product-code/set-files`, with any ID of its subsystem, at the address of the page and at the address of the hub. A workbench script and a product script SHALL have no way to send such an input. A `hub/rewind` through the link SHALL stay permitted.

#### Scenario: A link client sends set-files

- **WHEN** a client attaches with the ID `page-input`, or with a new ID of the form of a wish, and sends `product-code/set-files` with `scripts/Evil.ts`
- **THEN** the result is a rejection with the reason `not-permitted`, the record holds no such input, and no file `Evil.ts` exists

#### Scenario: A link client takes the ID of the storage

- **WHEN** a client attaches with the ID of the input subsystem of the code storage
- **THEN** the hub refuses the link with `id-in-use`

#### Scenario: The link of a product construct

- **WHEN** a client of `/constructs/play/link` sends `product-code/set-files`
- **THEN** the input is rejected, and no file changes

### Requirement: One undo of a wish restores the code that its tools wrote

A `hub/rewind` to the position before the first input of a wish SHALL restore each code file that the tools of the wish wrote, SHALL remove each file that a write added, and SHALL keep the hand edits after the wish in `.wishem/replaced/`. The running product and the page SHALL load the restored code. A rewind SHALL NOT remove a file that was on the disk and was not state at that position, so a tool SHALL NOT write such a path.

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

- **WHEN** `Leak.ts` of the scripts folder of the product is a link at the position `P`, the storage synced and did not take it, and a wish calls `writeScript` for `Leak`
- **THEN** the write is refused with the text of a foreign path, the record holds no input of the wish, a rewind to `P` changes no file, and the link does not change
