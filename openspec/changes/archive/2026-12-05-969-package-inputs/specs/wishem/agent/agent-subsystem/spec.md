## MODIFIED Requirements

### Requirement: A later change is a live input of a person with a target

A later change is a live input after the first live input of the wish, with another source, whose type starts with `store/`, `product/`, `code/`, `product-code/`, `bytes/`, or `packages/`, or is `constructs/start`. Each item SHALL name its target: `workbench: <path>` for `code/`, `product: <path>` for `product-code/`, `the model of the workbench`, `the model of the product`, `the asset bytes`, and `the product constructs`. An item that is not a path shows once.

#### Scenario: The targets

- **WHEN** a wish wrote `Count.ts`, and a person then edits the product script `Count.ts`, changes the model of the product, and adds an asset
- **THEN** the later changes are `product: scripts/Count.ts`, `the model of the product`, and `the asset bytes`

### Requirement: The refusal says what keeps a copy

When the list holds a code file, the text of the refusal SHALL have ` A copy of each code file stays in .wishem/replaced/.` When the list holds a package file, the text SHALL then have ` A copy of each package file stays in .wishem/replaced/.` When the list holds a model or the asset bytes, it SHALL end with ` The model changes get no copy.` The items `the packages of the <side>` add no note.

#### Scenario: A model change after the wish

- **WHEN** a wish wrote `Count.ts`, a person then changes the model of the product, and a client sends `agent/undo`
- **THEN** the refusal names `the model of the product` and ends with `The model changes get no copy.`

#### Scenario: A hand edit of a package file after the wish

- **WHEN** a wish wrote `Count.ts`, a person then edits `product/package.json` by hand, and a client sends `agent/undo`
- **THEN** the refusal names `product/package.json`, ends with `A copy of each package file stays in .wishem/replaced/.`, and has no note of the model changes

#### Scenario: An add in the panel after the wish

- **WHEN** a wish wrote `Count.ts`, a person then adds `noise` to the product in the Packages panel, and a client sends `agent/undo`
- **THEN** the refusal names `the packages of the product` and has no note

## ADDED Requirements

### Requirement: The package inputs name their target

A live input of another source with the type `packages/add` or `packages/remove` SHALL be a later change with the item `the packages of the <side>`. A `packages/set-files` SHALL be a later change with one item for each file that it sets (`workbench/package.json`, `product/package.json`, or `pnpm-lock.yaml`), and a package file is a path item. `packages/lock`, `packages/report`, and `packages/install` SHALL NOT be later changes.

#### Scenario: The package changes

- **WHEN** a wish wrote `Count.ts`, and a person then adds `noise` to the product in the Packages panel, the install sends the lockfile and the report, and the person edits `workbench/package.json` by hand
- **THEN** the later changes are `the packages of the product` and `workbench/package.json`, and their `seq` numbers do not hold the lockfile or the report

#### Scenario: Undo all with a package change

- **WHEN** the undo of the wish was refused for the add of `noise`, and a client sends `agent/undo` with `includeLater` of its `seq`
- **THEN** the undo is `done`, and `product/package.json` and the lockfile of the part have their texts of the position before the wish
