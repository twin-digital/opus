## ADDED Requirements

### Requirement: removeScript and removeView remove a code file as one input of the wish

`removeScript` and `removeView` SHALL take `target` and `name`, and SHALL send one `set-files` input of the code part of the target, with the source of the wish session, that sets to `null` the code file and the sidecar of the name that the state has. They SHALL send no input for each refusal of a write, a name that the state does not have, a code file that a file of its folder imports, and a hand edit before the input.

#### Scenario: Remove a test view of the workbench

- **WHEN** a wish writes the view `TryCompare` of the target `workbench` with `writeView`, and then calls `removeView` for the target `workbench` with the name `TryCompare`
- **THEN** the result holds `ok: true`, the `seq` of the input, and `files: ["views/TryCompare.tsx", "views/TryCompare.view.json"]`, the record holds one `code/set-files` input with the source of the wish whose `files` sets both paths to `null`, and the part `code` has neither file

#### Scenario: The change list shows a removal

- **WHEN** a wish makes one successful `removeScript` call and no other change
- **THEN** the entry of the wish in the wish list has the tool `removeScript` and `changes: 1`

#### Scenario: Undo of the wish

- **WHEN** the product has the script `Count`, a wish removes it with `removeScript`, and the designer undoes the wish
- **THEN** `scripts/Count.ts` and `scripts/Count.script.json` hold the texts that they had before the wish

#### Scenario: A file that another file imports

- **WHEN** the views folder of the product has the view `Badge` and the view `Panel`, `Panel.tsx` imports `./Badge.tsx`, and a client calls `removeView` for the target `product` with the name `Badge`
- **THEN** the result is the error result `The view Badge was not removed, because these files import it: Panel.tsx.`, and the record holds no new input

#### Scenario: A name that is not state

- **WHEN** the state has no `scripts/Nope.ts` and no `scripts/Nope.script.json`, the disk has no entry with these names, and a client calls `removeScript` for the target `product` with the name `Nope`
- **THEN** the result is the error result `The product has no script Nope.`, and the record holds no new input

#### Scenario: A view of the installed workbench

- **WHEN** the views folder of the workbench is only read, and a client calls `removeView` for the target `workbench` with the name `AppBar`
- **THEN** the result is the error result `The views folder of the workbench is only read (the views of the installed workbench), so the view AppBar was not removed.`, and no file changes

#### Scenario: A name that differs only in case

- **WHEN** the state has `scripts/Count.ts`, and a client calls `removeScript` with the name `count`
- **THEN** the result is the error result `The name count differs only in case from the script Count. Use the name Count.`, and the record holds no new input

#### Scenario: A file on the disk that is not state

- **WHEN** `Leak.ts` of the scripts folder of the product is a link, the code storage synced and did not take it, and a client calls `removeScript` for the target `product` with the name `Leak`
- **THEN** the result is the error result `The file scripts/Leak.ts of the product is not in the state (for example a link, or a file that is not text or is too large), so the script Leak was not removed. Ask the designer to remove or rename the file.`, the record holds no new input, and the link does not change

#### Scenario: A helper file

- **WHEN** the state has `scripts/Util.ts` and no `scripts/Util.script.json`, and a client calls `removeScript` with the name `Util`
- **THEN** the result is the error result `The file Util.ts is a helper file (it has no sidecar), so the script Util was not removed.`, and the record holds no new input

#### Scenario: A hand edit before the input

- **WHEN** a call of `removeScript` for `Count` is held before its input, the storage takes a hand edit of `Count.ts` as an input, and the call continues
- **THEN** the result is the error result `The script Count changed while the removal ran, so it was not removed. Read it again.`, the record holds no input of the wish, and the part holds the hand edit
