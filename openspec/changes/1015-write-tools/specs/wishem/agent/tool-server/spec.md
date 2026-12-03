## MODIFIED Requirements

### Requirement: The tool server is an MCP endpoint on the loopback address

The workbench process SHALL serve the tool server with the MCP transport Streamable HTTP at the path `/mcp`. The tool server SHALL listen only on `127.0.0.1`, on a port that the system selects. It SHALL accept a client of the MCP revision 2026-07-28 and a client of a 2025 revision.

#### Scenario: The address

- **WHEN** the workbench starts
- **THEN** the tool server listens on `127.0.0.1` and on no other address, and its address has the form `http://127.0.0.1:<port>/mcp`

#### Scenario: A connection from a different computer

- **WHEN** the tool server runs, and a program connects to its port on a network address of the computer that is not the loopback address
- **THEN** the connection is refused

#### Scenario: The list of the tools

- **WHEN** a client with the token of an open wish session sends `tools/list`
- **THEN** the result names `guide`, `query`, `readScript`, `readView`, `checkScript`, `checkView`, `writeScript`, `writeView`, `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addComponent`, `removeComponent`, `setField`, `clearField`, `setEnabled`, `putImage`, `addAsset`, and `removeAsset` in that order, and no other tool

#### Scenario: A client of a 2025 revision

- **WHEN** a client starts with the `initialize` request of the revision 2025-06-18, with the token of an open wish session, and then calls `guide`
- **THEN** the tool server gives the result of `initialize` and the result of `guide`

### Requirement: The tools readScript and readView give the code and the sidecar

The tool `readScript` SHALL give the text of `scripts/<name>.ts` and of `scripts/<name>.script.json` of the code part of its target. The tool `readView` SHALL give the text of `views/<name>.tsx` and of `views/<name>.view.json`. A name SHALL match `^[A-Za-z][A-Za-z0-9]*$`. The tools SHALL read no file of the disk. A target with no such folder SHALL give an error result.

#### Scenario: A script of the product

- **WHEN** the workbench runs with the scripts of the sample product, and a client calls `readScript` for the target `product` with the name `Color`
- **THEN** the result holds the name, the text of `Color.ts`, and the text of `Color.script.json`

#### Scenario: A view of the workbench

- **WHEN** a client calls `readView` for the target `workbench` with the name `AppBar`
- **THEN** the result holds the text of `AppBar.tsx` and of `AppBar.view.json` of the views folder of the workbench

#### Scenario: A name with a path

- **WHEN** a client calls `readScript` with the name `../secret`
- **THEN** the result is an error result that names the form of a name, and the tool reads no file

#### Scenario: A name that does not exist

- **WHEN** a client calls `readView` with a name that has no view file in the folder
- **THEN** the result is an error result that names the view

#### Scenario: A script of the workbench

- **WHEN** the workbench runs with the scripts of the base workbench, and a client calls `readScript` for the target `workbench` with the name `AppBar`
- **THEN** the result holds the text of `AppBar.ts` and of `AppBar.script.json` of the scripts folder of the workbench

#### Scenario: A target with no scripts folder

- **WHEN** the workbench runs with no scripts folder, and a client calls `readScript` for the target `workbench`
- **THEN** the result is an error result with the text `The workbench has no scripts folder.`

#### Scenario: The state and not the disk

- **WHEN** a write of a wish changed `Count.ts` in the part `product-code`, and the file on the disk still has the text before it
- **THEN** `readScript` for `Count` gives the text of the part

## ADDED Requirements

### Requirement: readScript and readView say when the last change was a hand edit

The result of `readScript` and `readView` SHALL hold `changedBy`: `wish` when the last input that changed one of the two files at the position of the hub came from a wish session, `person` when it came from an other source, and `start` when no input in the record changed them (also when the record lost its first inputs). With `person`, `warnings` SHALL hold `The <script|view> <name> has a hand edit (input <seq>). Keep each hand edit that the wish does not change.`

#### Scenario: A hand edit after a write

- **WHEN** a wish writes `Count.ts`, a person then edits `Count.ts` in a text editor, the storage takes the edit as the input 14, and a client calls `readScript` for `Count`
- **THEN** the result holds the hand edit, `changedBy: "person"`, and the warning `The script Count has a hand edit (input 14). Keep each hand edit that the wish does not change.`

#### Scenario: A rewind past the hand edit

- **WHEN** a client then rewinds to the position after the write and before the hand edit, and calls `readScript` for `Count`
- **THEN** the result holds the code of the write, `changedBy: "wish"`, and no warning

#### Scenario: Code from the start

- **WHEN** the workbench starts, and no input changes `Color.ts`
- **THEN** `readScript` for `Color` holds `changedBy: "start"` and no warning

### Requirement: query and the removal warnings use the scripts and the views of the state

The tool `query` SHALL find the scripts and the views of each component type in the sidecars of the code part of its target, not in the files. The warnings of `removeComponentType` and `removeField` SHALL use the same sidecars. A sidecar of the part that does not parse SHALL give the warning `The sidecar <file> is skipped: <reason>`.

#### Scenario: A new script of a wish

- **WHEN** a wish writes the script `Hold` for the component type `Sprite`, and a client calls `query` for the target `product` before the storage writes the files
- **THEN** the component type `Sprite` in the result holds the script `Hold` with its props

#### Scenario: A sidecar that does not parse

- **WHEN** a person saves `Count.script.json` with the text `{`, the state takes it, and a client calls `query`
- **THEN** `warnings` holds a line that starts with `The sidecar Count.script.json is skipped:`, and `Counter` has no script

#### Scenario: A removal warning for a view of a wish

- **WHEN** a wish writes the view `Pulse` for `Counter` with a sidecar that maps the prop `count` to the field `count`, and before the storage writes the files a client removes the field `count` of `Counter`
- **THEN** the result holds the warning `The view Pulse maps the prop count to the removed field.`
