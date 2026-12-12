# wishem/flow/ui-gate Specification

## Purpose

The gate of a change runs only the UI specs of the code that the change touches, so that the gate takes fewer heavy slots. The receipt check needs the same selection as the run.

## Requirements

### Requirement: The UI selection gives one result for each UI package

The function `selectUi` of `ui-select.mjs` SHALL give, for each workspace package with the script `test:ui`, one of three results: `none`, a sorted list of spec files, or `all`. It SHALL join the results of all changed files. `all` wins over a list, and a list wins over `none`.

#### Scenario: A change with no UI code selects no spec

- **WHEN** a change touches only `nodejs/wishem/docs/flow-scripts/heavy.mjs` and `nodejs/wishem/hub/src/link.ts`, and no UI map entry names `nodejs/wishem/hub/`
- **THEN** the selection is `none` for each package

#### Scenario: All wins over a list

- **WHEN** one changed file selects `all` for `workbench-app` and a second file selects one spec of `workbench-app`
- **THEN** the selection of `@thrashplay/wishem-workbench-app` is `all`

### Requirement: Text, unit test, and screenshot files select nothing

A changed file that ends with `.md`, a unit test file (`*.test.<ext>` under `src/`), or a file under `__screenshots__/` SHALL select nothing.

#### Scenario: A unit test of a UI package

- **WHEN** a change touches only `nodejs/wishem/workbench-app/src/hot.test.ts`
- **THEN** the selection is `none` for each package

### Requirement: A file of the UI map selects the specs of its entry

A changed file that matches a source of an entry of the UI map SHALL select the specs of that entry. A source can be in a package with no `test:ui`.

#### Scenario: A mapped source selects the specs of its entry

- **WHEN** a change touches a file that matches a source of one UI map entry of `workbench-app`
- **THEN** the selection of `@thrashplay/wishem-workbench-app` is the specs of that entry

### Requirement: A spec and its support files select the specs that they hold

In a spec-level package (`@thrashplay/wishem-workbench-app`, `@thrashplay/wishem-pixi-page`), a changed spec file SHALL select itself. A changed file under `tests/` that is not a spec SHALL select each spec that imports it, directly or through other files of `tests/`. When no spec imports it, it SHALL select `all` for the package. A spec file that the change deletes SHALL select nothing. A list SHALL hold only spec files that exist at the commit.

#### Scenario: A changed spec file selects itself

- **WHEN** a change touches only `nodejs/wishem/pixi-page/tests/reconnect.spec.ts`
- **THEN** the selection of `@thrashplay/wishem-pixi-page` is `['tests/reconnect.spec.ts']`, and each other package has `none`

#### Scenario: A deleted spec file selects nothing

- **WHEN** a change deletes `nodejs/wishem/pixi-page/tests/reconnect.spec.ts`
- **THEN** the selection of `@thrashplay/wishem-pixi-page` holds no `tests/reconnect.spec.ts`

#### Scenario: A support file selects the specs that import it

- **WHEN** a change touches `nodejs/wishem/workbench-app/tests/refs-support.ts`
- **THEN** the selection of `@thrashplay/wishem-workbench-app` is each spec of `tests/` that imports `refs-support.ts`, directly or through another file of `tests/`

### Requirement: Each other file of a UI package selects all its specs

Each other changed file of a package with `test:ui` SHALL select `all` for that package. Each other changed file of a package with no `test:ui` SHALL select nothing.

#### Scenario: A source with no map entry selects all specs

- **WHEN** a change touches `nodejs/wishem/workbench-app/playwright.config.ts`
- **THEN** the selection of `@thrashplay/wishem-workbench-app` is `all`

#### Scenario: A package-level UI package runs all or nothing

- **WHEN** a change touches `nodejs/wishem/three-renderers/src/index.ts`
- **THEN** the selection of `@thrashplay/wishem-three-renderers` is `all`

### Requirement: The UI map is complete and current

The UI map SHALL name each spec file of each spec-level package in at least one entry. Each source and each spec of an entry SHALL exist in the repository. The test of `ui-select.mjs` SHALL check this against the files of the repository.

#### Scenario: A new spec with no entry fails the test

- **WHEN** a change adds `nodejs/wishem/workbench-app/tests/new.guide.spec.ts` and no UI map entry names it
- **THEN** the test of `ui-select.mjs` fails and names `tests/new.guide.spec.ts`

### Requirement: The gate makes UI parts only from the selection

`check-change.mjs run --ui` SHALL make UI parts only from the UI selection of the diff between the merge base and `HEAD`. A package with `none` gets no UI part. A package with `all` gets the parts of its full `test:ui`. The run prints one line `CHECK ui: <package> <none|all|n specs>` for each package with `test:ui` in the scope.

#### Scenario: No UI code gives no UI part

- **WHEN** the gate runner runs `check-change.mjs run --ui` on a change with the selection `none` for each package
- **THEN** the receipt has no part of the kind `ui`

### Requirement: A list of specs runs in parts of at most 7 files

A package with a list SHALL get parts of at most 7 spec files each, in sorted order, with the files after `--`. In `workbench-app`, a selected `tests/style-guide.spec.ts` SHALL run as the style guide shards of `UI_SPLITS`, and not in a list part.

#### Scenario: A list of specs gives list parts

- **WHEN** the selection of `workbench-app` is 9 spec files, not `tests/style-guide.spec.ts`
- **THEN** the run has 2 UI parts for `workbench-app`, with 7 and 2 spec files after `--`

### Requirement: The option --ui-all selects all specs

`check-change.mjs run --ui --ui-all` SHALL select `all` for each changed package and each dependent that has `test:ui`. The option `--ui-only` SHALL plan only the build group and the UI parts.

#### Scenario: --ui-all runs the full UI of a changed package

- **WHEN** a change touches only `nodejs/wishem/pixi-page/tests/reconnect.spec.ts` and the gate runner gives `--ui --ui-all`
- **THEN** the run has the full `test:ui` part of `pixi-page`

### Requirement: The receipt records the UI selection

The receipt SHALL record the UI selection of the run in the field `ui`: package name to `all` or a list of spec files. `check-change.mjs verify --need ui` SHALL compute the selection again from the diff between the merge base and the commit of the receipt.

#### Scenario: The receipt holds the selection

- **WHEN** a run selects `['tests/reconnect.spec.ts']` for `pixi-page`
- **THEN** the field `ui` of the receipt maps `@thrashplay/wishem-pixi-page` to `['tests/reconnect.spec.ts']`

### Requirement: The receipt check needs the parts of the selection

For each package with a list, `verify --need ui` SHALL need passed UI parts that hold exactly the specs of the list with the expected commands, or the passed parts of `all`. For a package with `all`, it SHALL need the parts of `all`. A package with `none` needs no UI part. `review-gate.mjs` SHALL keep `--need build,typecheck,lint,test,ui`.

#### Scenario: A receipt of the selected specs is valid

- **WHEN** a receipt holds passed list parts with exactly the selected specs of each package, and passed parts of each other need
- **THEN** `verify --need build,typecheck,lint,test,ui` prints `RECEIPT valid` and `review-gate.mjs` prints `PASS receipt`

#### Scenario: A receipt that misses a selected spec is not valid

- **WHEN** the selection of `pixi-page` is `['tests/reconnect.spec.ts']` and the receipt has no passed UI part of `pixi-page`
- **THEN** `verify --need ui` prints `RECEIPT not valid` with `@thrashplay/wishem-pixi-page: part ui missing or not passed`

#### Scenario: Full parts satisfy a list

- **WHEN** the selection of `pixi-page` is a list and the receipt has a passed full `test:ui` part of `pixi-page`
- **THEN** `verify --need ui` accepts the UI need of `pixi-page`
