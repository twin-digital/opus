# wishem/flow/ui-gate Specification

## Purpose

The gate of a change and CI run only the UI specs that the change selects. A changed file of `src/` selects all specs of its package and of each package with `test:ui` that depends on it. The receipt check needs the same selection as the run.

## Requirements

### Requirement: The UI selection gives one result for each UI package

The function `selectUi` of `ui-select.mjs` SHALL give, for each workspace package with the script `test:ui`, one of three results: `none`, `all`, or a sorted list of spec files. A spec file is a file of `tests/` that ends with `.spec.ts`, `.ui.test.ts`, or `.guide.test.ts`, or the file `tests/local-registry.test.ts`. The result SHALL join the results of all changed files, with no spec two times.

#### Scenario: Two changed files join

- **WHEN** one changed file selects one spec of `workbench-app` and a second file selects two specs of `workbench-app`, one of them the same
- **THEN** the selection of `@thrashplay/wishem-workbench-app` is a sorted list of two specs

### Requirement: An added or changed spec file selects itself

A spec file that the change adds or edits SHALL select itself. A spec file that the change deletes SHALL select nothing.

#### Scenario: A changed spec file

- **WHEN** a change touches only `nodejs/wishem/pixi-page/tests/reconnect.spec.ts`
- **THEN** the selection of `@thrashplay/wishem-pixi-page` is `['tests/reconnect.spec.ts']`, and each other package has `none`

#### Scenario: A deleted spec file

- **WHEN** a change deletes `nodejs/wishem/pixi-page/tests/reconnect.spec.ts`
- **THEN** the selection of `@thrashplay/wishem-pixi-page` holds no `tests/reconnect.spec.ts`

### Requirement: A helper file selects the specs that import it

A changed file under `tests/` that is not a spec SHALL select each spec that imports it with a relative import, directly or through other files of `tests/`. When no spec imports it, it SHALL select nothing.

#### Scenario: A helper with importers

- **WHEN** a change touches `nodejs/wishem/workbench-app/tests/refs-support.ts`
- **THEN** the selection of `@thrashplay/wishem-workbench-app` is each spec of `tests/` that imports `refs-support.ts`, directly or through another file of `tests/`

#### Scenario: A helper with no importer

- **WHEN** a change touches only a file of `tests/` that no spec imports
- **THEN** the selection is `none` for each package

### Requirement: A change of src/ selects all specs of the dependents

A changed or deleted file of `src/` SHALL select all specs of its own package and of each package with `test:ui` that depends on it, also through other packages. A unit test file and a `.d.ts` file of `src/` SHALL select nothing.

#### Scenario: Source of a dependency

- **WHEN** a change touches only `nodejs/wishem/core/src/names.ts`
- **THEN** the selection is `all` for each package with `test:ui` that depends on `core`, directly or through other packages

### Requirement: No other file selects a spec

A file that is not under `src/` or `tests/` of a package SHALL select nothing. This includes configuration files. A file under `tests/` that ends with `.md`, or a file under `__screenshots__/`, SHALL select nothing.

#### Scenario: Configuration

- **WHEN** a change touches only `nodejs/wishem/workbench-app/playwright.config.ts`
- **THEN** the selection is `none` for each package

### Requirement: The gate makes UI parts only from the selection

`check-change.mjs run --ui` SHALL make UI parts only from the UI selection of the diff between the merge base and `HEAD`, also with `--packages`. A package with `none` gets no UI part. The run prints one line `CHECK ui: <package> <none|all|n specs>` for each package with `test:ui` in the scope.

#### Scenario: No changed spec gives no UI part

- **WHEN** the gate runner runs `check-change.mjs run --ui` on a change with the selection `none` for each package
- **THEN** the receipt has no part of the kind `ui`

#### Scenario: Given packages do not select all

- **WHEN** a run has `--ui --packages @thrashplay/wishem-pixi-page` and the diff changes one spec of `pixi-page`
- **THEN** the UI part runs only that spec

### Requirement: A list of specs runs in parts of at most 7 files

A package with a list SHALL get parts of at most 7 spec files each, in sorted order. A Playwright package gets the files after `--` of its `test:ui` task. A package whose `test:ui` runs `node --test` runs its files with `ui-run.mjs run <package> <spec file>...`. In `workbench-app`, a selected `tests/style-guide.spec.ts` SHALL run as the style guide shards of `UI_SPLITS`, and not in a list part. A list of `designer-driver` that holds `tests/driver.ui.test.ts` SHALL run one time for each of the 4 values of `WISHEM_DRIVER_UI_PART`.

#### Scenario: A list of specs gives list parts

- **WHEN** the selection of `workbench-app` is 9 spec files, not `tests/style-guide.spec.ts`
- **THEN** the run has 2 UI parts for `workbench-app`, with 7 and 2 spec files after `--`

#### Scenario: The driver test keeps its 4 parts

- **WHEN** the selection of `designer-driver` is `['tests/driver.ui.test.ts']`
- **THEN** the run has 4 UI parts, each with its own value of `WISHEM_DRIVER_UI_PART`

### Requirement: A node --test package runs only its selected files

`ui-run.mjs run` SHALL first build the package and each package that its turbo task `test:ui` builds. It SHALL then run the steps of the `test:ui` script with the selected files in place of the paths. A `node --test` step runs the selected files that its paths name. The Playwright step runs each other selected file. A step with no selected file SHALL NOT run.

#### Scenario: One Godot test file

- **WHEN** `ui-run.mjs run` gets `@thrashplay/wishem-renderer-godot` and `tests/pack.ui.test.ts`
- **THEN** only `node --test` with that file runs, and `test:godot` does not run

### Requirement: The option --ui-all selects all specs

`check-change.mjs run --ui --ui-all` SHALL select `all` for each changed package and each dependent that has `test:ui`. Only `ui-sweep.mjs run` SHALL give this option. The option `--ui-only` SHALL plan only the build group and the UI parts.

#### Scenario: The sweep runs the full UI

- **WHEN** `ui-sweep.mjs run` runs `check-change.mjs run --ui-only --ui-all`
- **THEN** each given package gets the parts of its full `test:ui`

### Requirement: The receipt records the UI selection

The receipt SHALL record the UI selection of the run in the field `ui`: package name to a list of spec files, or `all` with `--ui-all`. A package with `none` SHALL NOT be in the field. `check-change.mjs verify --need ui` SHALL compute the selection again, with the same rule, from the diff between the merge base and the commit of the receipt.

#### Scenario: The receipt holds the selection

- **WHEN** a run selects `['tests/reconnect.spec.ts']` for `pixi-page`
- **THEN** the field `ui` of the receipt maps `@thrashplay/wishem-pixi-page` to `['tests/reconnect.spec.ts']`

### Requirement: The receipt check needs the parts of the selection

For each package with a list, `verify --need ui` SHALL need passed UI parts that hold exactly the specs of the list with the expected commands, or the passed parts of the full `test:ui`. A package with `none` needs no UI part. `review-gate.mjs` SHALL keep `--need build,typecheck,lint,test,ui`.

#### Scenario: A receipt of the selected specs is valid

- **WHEN** a receipt holds passed list parts with exactly the selected specs of each package, and passed parts of each other need
- **THEN** `verify --need build,typecheck,lint,test,ui` prints `RECEIPT valid` and `review-gate.mjs` prints `PASS receipt`

#### Scenario: A receipt that misses a selected spec is not valid

- **WHEN** the selection of `pixi-page` is `['tests/reconnect.spec.ts']` and the receipt has no passed UI part of `pixi-page`
- **THEN** `verify --need ui` prints `RECEIPT not valid` with `@thrashplay/wishem-pixi-page: part ui missing or not passed`

#### Scenario: Full parts satisfy a list

- **WHEN** the selection of `pixi-page` is a list and the receipt has a passed full `test:ui` part of `pixi-page`
- **THEN** `verify --need ui` accepts the UI need of `pixi-page`

### Requirement: CI runs the UI specs of the selection

The job `ui-select` of `ci.yaml` SHALL compute the same selection with `ui-run.mjs matrix`. On a pull request, the diff starts at the base of the pull request. On a push to `main`, it starts at the newest earlier commit whose test jobs passed. Each job `ui-part` runs at most 7 spec files of one package. No job of `ci.yaml` SHALL run the full UI suite. When the base has no merge base with `HEAD`, the selection SHALL fail.

#### Scenario: A pull request with one changed spec

- **WHEN** a pull request changes only one spec of `pixi-page` in the UI folders
- **THEN** one job `ui-part` runs that spec

### Requirement: The check ui-tests passes for an empty selection

The check `ui-tests` SHALL pass when the selection succeeded and each UI part passed, or no spec is selected. It SHALL fail when the selection did not succeed, or a UI part failed or was cancelled.

#### Scenario: No selected spec

- **WHEN** the selection holds no spec
- **THEN** the job `ui-part` is skipped, and `ui-tests` passes

#### Scenario: A failed part

- **WHEN** one job `ui-part` fails
- **THEN** `ui-tests` fails
