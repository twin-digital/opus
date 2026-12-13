## MODIFIED Requirements

### Requirement: A later change is a live input of a person with a target

A later change is a live input after the first live input of the wish, with another source, whose type starts with `store/`, `product/`, `code/`, `product-code/`, or `packages/`, or is `constructs/start`. An input of the source `reconciler` SHALL NOT be a later change. An input whose type starts with `bytes/` SHALL NOT be a later change. Each item SHALL name its target: `workbench: <path>` for `code/`, `product: <path>` for `product-code/`, `the model of the workbench`, `the model of the product`, and `the product constructs`. An item that is not a path shows once.

#### Scenario: The targets

- **WHEN** a wish wrote `Count.ts`, and a person then edits the product script `Count.ts`, changes the model of the product, and adds an asset
- **THEN** the later changes are `product: scripts/Count.ts` and `the model of the product`

#### Scenario: A put of bytes after the wish

- **WHEN** a wish added the stage `Flip`, a task of the stage then put a picture with `bytes/add`, and a client sends `agent/undo`
- **THEN** the undo is `done` with no `later`

#### Scenario: An input of the reconciler

- **WHEN** a wish set `file` of a `File` stage, and the reconciler then sent `store/write-fields` for the input of the result stage, and a client sends `agent/undo`
- **THEN** the undo is `done` with no `later`, and the rewind goes to the input before the first input of the wish
