## ADDED Requirements

### Requirement: The package inputs of a person are later changes

A live input of another source with the type `packages/add`, `packages/remove`, or `packages/set-files` SHALL also be a later change. Its items SHALL be `the packages of the <side>` for an add or a remove, and the name of each file of a set-files (`workbench/package.json`, `product/package.json`, `pnpm-lock.yaml`). `packages/lock`, `packages/report`, and `packages/install` SHALL NOT be later changes.

#### Scenario: The package changes

- **WHEN** a wish wrote `Count.ts`, and a person then adds `noise` to the product in the Packages panel, the install sends the lockfile and the report, and the person edits `workbench/package.json` by hand
- **THEN** the later changes are `the packages of the product` and `workbench/package.json`, and their `seq` numbers do not hold the lockfile or the report

#### Scenario: Undo all with a package change

- **WHEN** the undo of the wish was refused for the add of `noise`, and a client sends `agent/undo` with `includeLater` of its `seq`
- **THEN** the undo is `done`, and `product/package.json` and the lockfile of the part have their texts of the position before the wish

### Requirement: The refusal names the copies of the package files

When the list of a refusal holds a package file, the text SHALL have the note ` A copy of each package file stays in .wishem/replaced/.` after the note of the code files and before the note of the model changes. The items `the packages of the workbench` and `the packages of the product` SHALL add no note.

#### Scenario: A hand edit of a package file after the wish

- **WHEN** a wish wrote `Count.ts`, a person then edits `product/package.json` by hand, and a client sends `agent/undo`
- **THEN** the refusal names `product/package.json`, ends with `A copy of each package file stays in .wishem/replaced/.`, and has no note of the model changes

#### Scenario: An add in the panel after the wish

- **WHEN** a wish wrote `Count.ts`, a person then adds `noise` to the product in the Packages panel, and a client sends `agent/undo`
- **THEN** the refusal names `the packages of the product` and has no note
