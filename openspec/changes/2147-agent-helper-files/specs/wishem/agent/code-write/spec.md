# Spec Delta

## ADDED Requirements

### Requirement: The name of a helper file of a tool

A tool of a helper file SHALL take `target`, `folder` (`scripts` or `views`), and `file`. For `writeHelper` and `removeHelper`, `file` SHALL be `<name>.ts` in the scripts folder, or `<name>.ts` or `<name>.tsx` in the views folder, with `<name>` that matches `^[A-Za-z][A-Za-z0-9]*$`. A file whose name is the code file of a script or a view of the folder (it has a sidecar) SHALL NOT be a helper file.

#### Scenario: A file name with a path

- **WHEN** a client calls `writeHelper` with the file `../rules.ts`, or with the file `rules.js`
- **THEN** the result is an error result that names the form of a helper file name, and the record holds no new input

#### Scenario: The code file of a script

- **WHEN** a client calls `writeHelper` for the scripts folder of the product with the file `Color.ts`, and `Color.script.json` exists
- **THEN** the result is the error result `The file Color.ts is the code file of the script Color, so the helper file was not written. Use writeScript.`, and the record holds no new input

### Requirement: writeHelper writes a checked helper file as one input of the wish

`writeHelper` SHALL take `target`, `folder`, `file`, and `code`, and no sidecar and no stored wish. After a check with no problem, it SHALL send one `set-files` input of the code part of the target, with the source of the wish session, that holds only `<folder>/<file>`. Code that is equal to the state SHALL give `ok: true` and `unchanged: true`, and no input.

#### Scenario: A new helper file of the product

- **WHEN** a client of a wish session calls `writeHelper` for the target `product`, the folder `scripts`, the file `rules.ts`, and code with no problem
- **THEN** the result holds `ok: true`, the `seq` of the input, and `files: ["scripts/rules.ts"]`, and the part `product-code` and the scripts folder of the product hold `rules.ts`

#### Scenario: A change of a helper file that exists

- **WHEN** the views folder of the product holds `picture.tsx`, and a client calls `writeHelper` for it with changed code with no problem
- **THEN** one input holds only `views/picture.tsx` with the new code

### Requirement: writeHelper checks each file that imports the helper file

Before it writes, `writeHelper` SHALL check the helper file, and then each script and each view of the folder that imports the helper file directly or through other helper files, with the new text in place of the state text. With a problem in any check, it SHALL send no input, and the result SHALL say that the helper file was not written and give one line for each problem, with its file.

#### Scenario: A change that breaks an importing script

- **WHEN** `Move.ts` and `Hit.ts` import `overlaps` from `./rules.ts`, and a client calls `writeHelper` for `rules.ts` with code that renames `overlaps` to `touches`
- **THEN** the result is an error result that starts with `The check found problems, so the helper file rules.ts was not written.`, holds a line for `Move.ts` and a line for `Hit.ts` with the code `TS2305` or `TS2724`, and the record holds no new input

#### Scenario: A problem in the helper file

- **WHEN** a client calls `writeHelper` for `rules.ts` with code that uses the global `fetch`
- **THEN** the result holds a line for `rules.ts` with the problem of the global `fetch`, and the record holds no new input

#### Scenario: A helper file that a view imports

- **WHEN** the view `Count.tsx` imports `./picture.tsx`, and a client calls `writeHelper` for `picture.tsx` with code that removes the export that `Count.tsx` uses
- **THEN** the result holds a line for `Count.tsx`, and the record holds no new input

### Requirement: writeHelper refuses a write that the storage cannot do

`writeHelper` SHALL send no input, and SHALL give an error result, when the target has no such folder or no product, when the folder is only read, when the file name differs only in case from a file of the folder, and when the file is on the disk and is not in the state. The texts SHALL be the texts of `writeScript` for the same faults, with `the helper file <file>` in place of `the script <name>`.

#### Scenario: The views folder of the installed workbench

- **WHEN** a client calls `writeHelper` for the target `workbench` and the folder `views`
- **THEN** the result is an error result that says that the views folder of the workbench is only read, and the record holds no new input

#### Scenario: A name that differs only in case

- **WHEN** the scripts folder holds `rules.ts`, and a client calls `writeHelper` with the file `Rules.ts`
- **THEN** the result is an error result that names `rules.ts`, and the record holds no new input

### Requirement: A hand edit during the check of a helper file stops the write

When the text of the helper file in the code part changes between the start of the check and the input, `writeHelper` SHALL send no input and SHALL give the error result `The helper file <file> changed while the check ran, so it was not written. Read it again, and keep each hand edit.`

#### Scenario: A person saves the file during the check

- **WHEN** a client calls `writeHelper` for `rules.ts`, and a person saves `rules.ts` in a text editor before the check ends
- **THEN** the result is that error result, `rules.ts` keeps the text of the person, and the record holds no input of the wish

### Requirement: removeHelper removes a helper file that no file imports

`removeHelper` SHALL take `target`, `folder`, and `file`. When no file of the folder imports the helper file, it SHALL send one `set-files` input with the source of the wish session that removes `<folder>/<file>`. When a file imports it, it SHALL send no input, and the result SHALL name each script and each view that imports it directly or through other helper files, and each helper file that imports it directly.

#### Scenario: A helper file that a script imports

- **WHEN** `Move.ts` imports `./rules.ts`, and a client calls `removeHelper` for `rules.ts`
- **THEN** the result is the error result `The helper file rules.ts was not removed, because these files import it: Move.ts.`, and the record holds no new input

#### Scenario: A helper file that no file imports

- **WHEN** no file of the scripts folder imports `old.ts`, and a client calls `removeHelper` for `old.ts`
- **THEN** the result holds `ok: true` and `files: ["scripts/old.ts"]`, and the scripts folder of the product has no `old.ts`

#### Scenario: A file that does not exist

- **WHEN** a client calls `removeHelper` for a file that the folder does not hold
- **THEN** the result is an error result that names the file, and the record holds no new input

### Requirement: The undo and the change list of a wish cover a helper file

The change list of a wish SHALL name each helper file that the wish wrote or removed, as `<target>: <folder>/<file>`. One undo of the wish SHALL restore each such file, and SHALL remove each helper file that the wish added.

#### Scenario: A wish that moves a function into a helper file

- **WHEN** a wish writes `scripts/rules.ts` and changes `Move.ts` and `Hit.ts` to import it, and the designer undoes the wish
- **THEN** before the undo the change list holds `product: scripts/rules.ts`, `product: scripts/Move.ts`, and `product: scripts/Hit.ts`, and after the undo `rules.ts` does not exist and `Move.ts` and `Hit.ts` have their first bytes

### Requirement: A running game loads a written helper file with no restart

After an input changes a helper file of the product scripts folder, each running product construct SHALL load the scripts again and keep its live state, as for a changed script. After an input changes a helper file of the product views folder, the page server SHALL send an `update` message for each loaded view that imports it, and no full reload.

#### Scenario: A helper file of the scripts folder

- **WHEN** `play` runs, `Count.ts` adds `STEP` from `./rules.ts` at each tick, `STEP` is 1, and a wish writes `rules.ts` with `STEP` 10
- **THEN** `play` still runs, its count does not go back, and each next tick adds 10

#### Scenario: A helper file of the views folder

- **WHEN** the page server loaded the view `Count.tsx`, which shows the string `LABEL` that `./picture.tsx` exports, and a wish writes `picture.tsx` with a new `LABEL`
- **THEN** the page server sends an `update` message for `Count.tsx` and no full reload
