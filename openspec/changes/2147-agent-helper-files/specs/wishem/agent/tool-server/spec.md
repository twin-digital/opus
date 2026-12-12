# Spec Delta

## ADDED Requirements

### Requirement: readHelper gives the text of a helper file

`readHelper` SHALL take `target`, `folder` (`scripts` or `views`), and `file`, and SHALL give the text of `<folder>/<file>` of the code part of the target. `file` SHALL be a helper file of the folder: a code file name of the folder that is not the code file or the sidecar of a script or a view, not a generated file, and not a test file. The tool SHALL read no file of the disk and SHALL send no input.

#### Scenario: A helper file of the scripts folder

- **WHEN** the product scripts folder holds `rules.ts`, and a client calls `readHelper` for the target `product`, the folder `scripts`, and the file `rules.ts`
- **THEN** the result holds the file name and the text of `rules.ts`

#### Scenario: A helper file of the views folder

- **WHEN** the product views folder holds `picture.tsx`, and a client calls `readHelper` for the folder `views` and the file `picture.tsx`
- **THEN** the result holds the text of `picture.tsx`

#### Scenario: The code file of a script

- **WHEN** a client calls `readHelper` with the file `Color.ts`, and `Color.script.json` exists
- **THEN** the result is an error result that says that `Color.ts` is the code file of the script `Color` and names `readScript`

#### Scenario: A file that does not exist

- **WHEN** a client calls `readHelper` with a file that the folder does not hold
- **THEN** the result is an error result that names the file and lists the helper files of the folder

#### Scenario: A file name with a path

- **WHEN** a client calls `readHelper` with the file `../secret.ts`
- **THEN** the result is an error result that names the form of a file name, and the tool reads no file

### Requirement: readHelper says when the last change was a hand edit

The result of `readHelper` SHALL hold `changedBy` with the rule of `readScript` for the one path `<folder>/<file>`. With `person`, `warnings` SHALL hold `The helper file <file> has a hand edit (input <seq>). Keep each hand edit that the wish does not change.`

#### Scenario: A hand edit after a write

- **WHEN** a wish writes `rules.ts`, a person then edits `rules.ts` in a text editor, the storage takes the edit as the input 21, and a client calls `readHelper` for `rules.ts`
- **THEN** the result holds the hand edit, `changedBy: "person"`, and the warning `The helper file rules.ts has a hand edit (input 21). Keep each hand edit that the wish does not change.`

#### Scenario: A helper file from the start

- **WHEN** the workbench starts, and no input changes `rules.ts`
- **THEN** `readHelper` for `rules.ts` holds `changedBy: "start"` and no warning

### Requirement: query lists the helper files of the target

The result of `query` SHALL hold `helpers` with the keys `scripts` and `views`. Each SHALL list the helper files of that folder of the code part in code-point order, each as `{ file, importedBy }`. `importedBy` SHALL list, in code-point order, each file of the folder that imports the helper file directly.

#### Scenario: Two scripts import one helper file

- **WHEN** the product scripts folder holds `rules.ts`, and `Move.ts` and `Hit.ts` import it
- **THEN** `helpers.scripts` of `query` for the target `product` holds `{ "file": "rules.ts", "importedBy": ["Hit.ts", "Move.ts"] }`

#### Scenario: No helper file

- **WHEN** the views folder of the target holds only views and sidecars
- **THEN** `helpers.views` is an empty list

### Requirement: The system prompt names the tools of a helper file

The system prompt SHALL name `readHelper`, `writeHelper`, and `removeHelper` in its list of tools, each with one line, and SHALL say that `writeHelper` checks each file that imports the helper file.

#### Scenario: The list of tools

- **WHEN** a test reads the system prompt
- **THEN** it holds one line for each of `readHelper`, `writeHelper`, and `removeHelper`
