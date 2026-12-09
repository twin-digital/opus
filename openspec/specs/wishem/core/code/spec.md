# wishem/core/code Specification

## Purpose

Defines the code part: the model subsystem that holds the text of the code files of a project, the paths and limits of these files, and the input that changes them.

## Requirements

### Requirement: A code part holds the text of code files

The package `core` SHALL give a model subsystem whose part is a map from the path of a code file to its text. A path SHALL be `scripts/<file>` or `views/<file>`, with no sub-folder. Its first part SHALL be the files that the program gives. The subsystem SHALL use no Node.js API.

#### Scenario: The first files

- **WHEN** a test makes a hub with the code part `code` and the first files `scripts/Color.ts` and `scripts/Color.script.json`
- **THEN** the part `code` of the joined state holds the two paths with their texts, and the record is empty

#### Scenario: A first file that is not correct

- **WHEN** a test makes a code part with the first file `scripts/../x.ts`
- **THEN** a `ModelError` names the path

### Requirement: The name of a code file follows one rule

A code file name SHALL have at most 128 characters, SHALL start with no dot and no white space, and SHALL hold no path separator, no control character, and none of `: * ? " < > |`. In `scripts`, its extension SHALL be `.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs`, or `.json`. In `views`, its extension SHALL be `.ts`, `.tsx`, `.mts`, `.js`, `.jsx`, `.mjs`, `.json`, `.css`, or `.svg`. A name that ends with `.script.gen.ts`, `.view.gen.ts`, `.test.ts`, or `.test.tsx` SHALL NOT be a code file name.

#### Scenario: Names of code files

- **WHEN** a test checks `Color.ts`, `Color.script.json`, `colors.mjs`, `colors.gen.ts`, and `My script.ts` for `scripts`, and `Count.tsx`, `Count.view.json`, and `count.css` for `views`
- **THEN** each name is a code file name

#### Scenario: Names that are not code files

- **WHEN** a test checks `Color.script.gen.ts`, `Color.test.ts`, `.Color.ts`, `Color.ts~`, `#Color.ts#`, `.Color.ts.swp`, `4913`, `notes.md`, `sub/Color.ts`, `..`, and `a:b.ts` for `scripts`, and `Count.view.gen.ts` and `ring.png` for `views`
- **THEN** no name is a code file name

### Requirement: One input changes one or more code files

The input `<id>/set-files` of a code part SHALL hold a map from paths to a text, or to `null` for a removal. The subsystem SHALL apply all entries of the map as one change. An input that changes no file SHALL keep the same part.

#### Scenario: The code and the sidecar of a script

- **WHEN** a hub with an empty part `code` applies `code/set-files` with `scripts/Color.ts` and `scripts/Color.script.json`, and then `code/set-files` with `null` for both
- **THEN** the part holds both files after the first input and no file after the second, and the record holds two inputs

#### Scenario: No change

- **WHEN** a hub applies `code/set-files` with the text that the part has, and with `null` for a path that the part does not have
- **THEN** the input is accepted, and the part is the same object

### Requirement: The code part refuses files that are not correct

The subsystem SHALL refuse an input with no file, with a path that is not the path of a code file, with a value that is not a text or `null`, or with a text that is not well-formed Unicode or holds the character U+0000. It SHALL refuse a file of more than 262144 bytes (UTF-8), and a result of more than 4194304 bytes or more than 1000 files. A refused input SHALL change no file.

#### Scenario: One wrong path

- **WHEN** a hub applies `code/set-files` with `scripts/Color.ts` and `scripts/lib/x.ts`
- **THEN** the result is `invalid` with a problem that names the second path, and the part does not change

#### Scenario: The limits

- **WHEN** a hub applies a text of 262144 bytes, and then a text of 262145 bytes
- **THEN** the first input is accepted, and the second one is `invalid` with a problem that names the path and the limit

#### Scenario: A text that a file cannot hold

- **WHEN** a hub applies a text with a lone surrogate, and a text with U+0000
- **THEN** each input is `invalid` with a problem that names the path

### Requirement: A rewind restores the code part

A rewind and a replay SHALL give the code part of the position.

#### Scenario: A rewind across two versions

- **WHEN** a hub applies a first and a second text of `scripts/Color.ts`, then a removal, and then rewinds to each position
- **THEN** the part holds the text of each position, and each restored text differs from the text before the rewind

### Requirement: The code part has the role tests

The code part SHALL have a third role, `tests`, with paths `tests/<file>`. In `tests`, a code file name SHALL be `<name>.playtest.json`, where `<name>` is 1 to 64 characters of lower-case letters, digits, and single hyphens, with no hyphen at the start or at the end. The other rules of a code file name and the limits of the code part SHALL apply to `tests`.

#### Scenario: Names of kept play-tests

- **WHEN** a test checks `count-adds-one.playtest.json`, `a1.playtest.json`, `Count.playtest.json`, `-a.playtest.json`, `a--b.playtest.json`, `a.json`, and `count.ts` for `tests`
- **THEN** only `count-adds-one.playtest.json` and `a1.playtest.json` are code file names

#### Scenario: An input that sets a kept play-test

- **WHEN** an input `set-files` of the code part sets `tests/count-adds-one.playtest.json`
- **THEN** the code part holds the path with its text
