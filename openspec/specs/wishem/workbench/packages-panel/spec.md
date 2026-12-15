# wishem/workbench/packages-panel Specification

## Purpose

Defines the Packages panel of the workbench page: the install state, the package lists of each side, the form that adds a package, the remove check, and the keyboard use.

## Requirements

### Requirement: The Packages panel shows the packages of each side

When the page reads a part `packages`, the main area SHALL show the panel `Packages` with a list for `Workbench` and a list for `Product`. A row SHALL show the name, the range, the installed version or `Not installed`, and `dev` for a package of `devDependencies`. An empty side SHALL show `No packages.` A `package.json` that is not a JSON object SHALL show `<side>/package.json is not a JSON object. Correct the file.` in place of its list. With no part `packages`, the page SHALL show no panel.

#### Scenario: A file that is not valid

- **WHEN** `workbench/package.json` of the part is not a JSON object
- **THEN** the workbench list shows `workbench/package.json is not a JSON object. Correct the file.`, and the product list shows its rows

#### Scenario: Two sides

- **WHEN** the product has `noise` `^1.0.0` installed as 1.0.0 and the workbench has no package
- **THEN** the product list shows `noise`, `^1.0.0`, and `1.0.0`, and the workbench list shows `No packages.`

#### Scenario: No project

- **WHEN** the workbench runs with no project
- **THEN** the page shows no panel `Packages`

### Requirement: Add package sends packages/add

The panel SHALL have the fields `Name`, `Range` (first value `latest`), and `Side` (first value `Product`), and the button `Add package`. A problem of the name or the range (`wishem/core/packages`) SHALL show under its field, with no send. A correct form SHALL send `packages/add`, with the button loading until the outcome. The panel SHALL ask for no approval.

#### Scenario: An add

- **WHEN** a person types `noise` and `^1.0.0`, selects `Product`, and presses `Add package`
- **THEN** the page sends `packages/add` with `{ name: 'noise', range: '^1.0.0', side: 'product' }`, no dialog opens, and the row of `noise` shows `Not installed` and then `1.0.0`

#### Scenario: A name with a problem

- **WHEN** a person types `../x` and presses `Add package`
- **THEN** the field `Name` shows `The name "../x" is not the name of an npm package.`, and the page sends no input

### Requirement: The outcome of an add shows in the form

An ok outcome SHALL empty the name and set the range to `latest`. A refused outcome SHALL show `Not added. <problem>` with `role='alert'` and keep the values.

#### Scenario: An ok outcome

- **WHEN** the outcome of `packages/add` is ok
- **THEN** the panel empties the name and sets the range to `latest`

#### Scenario: A refused add

- **WHEN** the product has `noise` `^1.0.0`, and a person adds `noise` `^1.0.0` to `Product`
- **THEN** the panel shows `Not added. The product already has noise ^1.0.0.`, and the fields keep their values

### Requirement: The lists show optional and peer packages without Remove

The lists SHALL show the rows of `optionalDependencies` and `peerDependencies` with the badge `optional` or `peer` and no `Remove` button. A side that has only such rows SHALL NOT show `No packages.` A name in two fields SHALL have one row, with `dependencies` or `devDependencies` first.

#### Scenario: A side with only optional and peer packages

- **WHEN** the workbench has only `opt` in `optionalDependencies`, and the product has only `peer` in `peerDependencies`
- **THEN** each list shows its row with the badge `optional` or `peer`, no list shows `No packages.`, and no row has a `Remove` button

### Requirement: Remove first shows the scripts that import the package

`Remove` on a row SHALL open a check below the row. The check SHALL list each script of the side (the paths `scripts/<file>` of the part `code` for the workbench and of the part `product-code` for the product) whose code imports the package, or `No script imports <name>.` Only `Remove` of the check SHALL send `packages/remove`. `Cancel` SHALL close the check and send nothing.

#### Scenario: A script imports the package

- **WHEN** `scripts/Count.ts` of the product imports `noise`, and a person presses `Remove` on the row of `noise`
- **THEN** the check shows `scripts/Count.ts` and the text `These scripts import noise. They fail to load after Stop and Run, or after a restart of the workbench.`, and no input is sent

#### Scenario: Remove in the check

- **WHEN** the person presses `Remove` in the check
- **THEN** the page sends `packages/remove` with `{ name: 'noise', side: 'product' }`, and the row goes away after the outcome

### Requirement: The panel shows the install state

The header SHALL show the badge in an element with `role='status'`: `Installed`, `Installing` (`pending` and `running`), `Needs install`, or `Install failed`. With `needed`, the panel SHALL show `A package file changed on the disk.` and `Install`, which sends `packages/install`. With `failed`, it SHALL show the callout `The install failed` with the message and the lines in mono. With `restart`, it SHALL show the info callout of the design ("UI") until the next install report.

#### Scenario: A changed version

- **WHEN** the part has the status `installed` with `restart` `[{ side: 'product', name: 'noise' }]`
- **THEN** the panel shows the info callout with `noise`

#### Scenario: The callout after a Stop and Run

- **WHEN** the part has `restart` `[{ side: 'product', name: 'noise' }, { side: 'product', name: 'png' }]`
- **THEN** the callout names `noise (product)` and `png (product)`, says `Press Stop and Run to load them in the product.`, and has no sentence about the workbench scripts

#### Scenario: Needs install

- **WHEN** the part has the status `needed`, and a person presses `Install`
- **THEN** the page sends `packages/install` with `{}`, and the badge shows `Installing`

#### Scenario: A failed install

- **WHEN** the part has the status `failed` with a message and two lines
- **THEN** the panel shows the callout with the message and the two lines

### Requirement: Reinstall all installs each package again

The header of the panel SHALL have the button `Reinstall all`. It SHALL send `packages/install` with `{ force: true }`. It SHALL be disabled while the state is `pending` or `running`.

#### Scenario: Reinstall all

- **WHEN** the status is `installed` and a person presses `Reinstall all`
- **THEN** the page sends `packages/install` with `{ force: true }`

### Requirement: The panel is in the main area

The panel SHALL be the panel of the tab `Packages` of the tab list `Workbench` (see `wishem/workbench/page-layout`, "The tabs of the left column"). From 1200 pixels of width it SHALL be in the left column. Below 1200 pixels it SHALL be in the left column of the single column, below the run area. The panel SHALL NOT be fixed to the bottom of the page and SHALL NOT cover a part of the page that is outside the main area.

#### Scenario: A narrow page

- **WHEN** the page is 800 pixels wide, and the person selects the tab `Packages`
- **THEN** the panel is as wide as the column, and each row wraps with no horizontal scroll

### Requirement: The panel with a keyboard

Each control SHALL be reachable with Tab in this order: `Reinstall all`, `Install`, the `<pre>` of a failed install, each row of the two lists (`Remove`, and for an open check `Cancel` and `Remove`), `Name`, `Range`, `Side`, `Add package`. Enter in `Name` or `Range` SHALL send the form. When a check opens, the focus SHALL move to its `Cancel`. When it closes, the focus SHALL go back to the `Remove` of its row, or, when the row is gone, to the heading of its list.

#### Scenario: Install with a keyboard

- **WHEN** a person presses `Install`, and the button leaves because the state is no longer `needed`
- **THEN** the focus moves to the element of the badge

#### Scenario: Remove with a keyboard

- **WHEN** a person moves the focus to `Remove` of `noise` with Tab, presses Enter, and then presses Enter on `Cancel`
- **THEN** the check opens with the focus on `Cancel`, closes, and the focus is on `Remove` of `noise`

#### Scenario: A failed message with markup

- **WHEN** the part has the status `failed` with a message and lines that hold `<img src=x onerror=alert(1)>` and `<script>`
- **THEN** the panel shows that text as text, and the page has no `img` and no `script` element from it

#### Scenario: Axe

- **WHEN** the axe check runs on the workbench page with the panel and an open check
- **THEN** it finds no violation

### Requirement: The workbench entries of the callout New versions

The line of the workbench entries of the callout `New versions` SHALL be `Save a workbench script to load <it|them> in the workbench scripts.` A restart of the workbench script process SHALL remove the entries of the workbench from `restart` of the install status. When an install runs at the restart, the workbench SHALL also remove them from the report of that install, when the new process has the installed version of each package of the workbench. A load of the workbench scripts with no restart SHALL also remove them when no task of the task process runs, the part `update` holds no fault, and the process has the installed version of each package of the workbench. The callout then shows only the line of the product, or no callout when no entry stays.

#### Scenario: A changed version of the workbench

- **WHEN** the part has the status `installed` with `restart` `[{ side: 'workbench', name: 'png' }]`
- **THEN** the callout names `png (workbench)`, says `Save a workbench script to load it in the workbench scripts.`, and has no text `Restart the workbench`

#### Scenario: The callout after a restart of the workbench scripts

- **WHEN** the part has `restart` `[{ side: 'product', name: 'noise' }, { side: 'workbench', name: 'png' }]`, and the workbench script process starts again
- **THEN** the install status has `restart` `[{ side: 'product', name: 'noise' }]`, and the callout names only `noise (product)` and says `Press Stop and Run to load it in the product.`

#### Scenario: No callout after a restart of the workbench scripts

- **WHEN** the part has `restart` `[{ side: 'workbench', name: 'png' }]`, and the workbench script process starts again
- **THEN** the install status is `installed` with no `restart`, and the panel shows no callout `New versions`

#### Scenario: A restart while an install runs

- **WHEN** an install runs, the workbench script process starts again with the new version of `png`, and the install then reports `restart` `[{ side: 'workbench', name: 'png' }]`
- **THEN** the install status is `installed` with no `restart`

#### Scenario: An install that returns a package to the version of the process

- **WHEN** the workbench script process started with `png` 1.0.0, an install changes `png` to 2.0.0, a second install changes `png` back to 1.0.0, and a person then saves `AppBar.ts`
- **THEN** the process id does not change, and the install status has no `restart`

### Requirement: The callout New versions after a restart of play

A restart of `play` (see `wishem/workbench/construct-manager`) SHALL remove the entries of the product from `restart` of the install status. A load of the product scripts that succeeds with no restart SHALL also remove them when no task of `play` runs, the part `update` holds no fault, and `play` has the installed version of each package of the product. The callout `New versions` then shows only the line of the workbench, or no callout when no entry stays.

#### Scenario: The callout after a restart of play

- **WHEN** the part has `restart` `[{ side: 'product', name: 'noise' }, { side: 'workbench', name: 'png' }]`, and `play` starts again
- **THEN** the install status has `restart` `[{ side: 'workbench', name: 'png' }]`, and the callout names only `png (workbench)` and says `Save a workbench script to load it in the workbench scripts.`

#### Scenario: No callout after a restart of play

- **WHEN** the part has `restart` `[{ side: 'product', name: 'noise' }]`, and `play` starts again
- **THEN** the install status is `installed` with no `restart`, and the panel shows no callout `New versions`

#### Scenario: An install that returns a product package to the version of play

- **WHEN** `play` started with `noise` 1.0.0, an install changes `noise` to 2.0.0, a second install changes `noise` back to 1.0.0, and a person then changes `Count.ts`
- **THEN** the process id of `play` does not change, and the install status has no `restart` entry of the product
