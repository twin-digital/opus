## ADDED Requirements

### Requirement: The route of the picture versions

The workbench process SHALL answer `GET /@wishem/picture-versions?store=<product|store>&asset=<id>&component=<id>&field=<id>` with `200` and `{ "versions": [...] }`: the result of `versions` of that store, with `at` as an ISO 8601 time. It SHALL answer `400` with `{ "error": "<text>" }` for a missing or unknown argument, `404` when the store has no byte storage, and `403` for a request that is not from the page of the workbench. Each answer SHALL have `Cache-Control: no-store`.

#### Scenario: The versions of the hero

- **WHEN** the page requests `/@wishem/picture-versions?store=product&asset=a_1&component=c_1&field=fld_image`, and the list of that value holds `H2` and `H1`
- **THEN** the answer is `200` with two versions, `H2` first with `current` `true`

#### Scenario: A missing argument

- **WHEN** the page requests `/@wishem/picture-versions?store=product&asset=a_1`
- **THEN** the answer is `400` with an error that names `component`

#### Scenario: A request of a different site

- **WHEN** a request has the header `Origin: https://example.com`
- **THEN** the answer is `403`, and the result of `versions` is not in the body

### Requirement: The asset inspector shows the earlier versions of the picture

When the selected asset has a picture, the asset inspector SHALL show the section `Earlier versions` below the header. The section SHALL list each version of the value of the picture (the first `bytes` field that accepts an image, as in the header) except the current one, newest first. Each row SHALL show a thumbnail, the time of the version, `<width> × <height> px`, and the button `Restore`. With no picture, the inspector SHALL show no section.

#### Scenario: Two earlier versions

- **WHEN** the selected asset `hero` has the hash `H3`, and its list holds `H3`, `H2`, and `H1`
- **THEN** the section shows two rows, `H2` first, each with a thumbnail, a time, a size, and `Restore`

### Requirement: The section Earlier versions follows the picture

The section SHALL read the versions again when the hash of the picture changes, and when a different asset is selected.

#### Scenario: A new picture

- **WHEN** the section shows the rows of `H1`, and a person saves new bytes in `assets/hero.png`
- **THEN** the section shows a row for the hash that the value had before, with no reload

#### Scenario: An asset with no picture

- **WHEN** the selected asset has no `bytes` value in a field that accepts an image
- **THEN** the inspector shows no section `Earlier versions`

### Requirement: The states of the section Earlier versions

The section SHALL show a spinner while it reads the versions. With no earlier version, it SHALL show the text `No earlier versions. Each new picture of this asset adds one.`. When the read fails, it SHALL show an error callout with the text `The earlier versions could not be read.` and a button `Try again`. A version whose bytes are missing SHALL show the thumbnail `not shown`, the text `Bytes missing`, and a disabled `Restore`.

#### Scenario: No earlier version

- **WHEN** the list of the picture holds only the current hash
- **THEN** the section shows `No earlier versions. Each new picture of this asset adds one.`

#### Scenario: A failed read

- **WHEN** the route answers `500`
- **THEN** the section shows the error callout and `Try again`, and a press on `Try again` reads the versions again

#### Scenario: Missing bytes

- **WHEN** a version has `missing` `true`
- **THEN** its row shows `Bytes missing` and its `Restore` is disabled

### Requirement: Restore sends one set-field input

`Restore` SHALL send one `<store>/set-field` input with the asset, the component, the field of the picture, and the hash of the version, to the store of the model of the panel. The row SHALL show the state of its change as a field row does. The bar `Changes` SHALL undo the restore as each other change that no wish made. With no input port, each `Restore` SHALL be disabled.

#### Scenario: A restore of the product

- **WHEN** the selected asset `hero` has the hash `H2`, and the designer presses `Restore` on the row of `H1`
- **THEN** the hub records one `product/set-field` input with the hash `H1`, the header shows the picture of `H1`, and the section shows a row for `H2`

#### Scenario: An undo of a restore

- **WHEN** the designer restored `H1`, and presses `Undo last change` in the bar `Changes`
- **THEN** the value of the picture is `H2` again

#### Scenario: A restore in the workbench model

- **WHEN** the designer selects `Workbench (tools)`, selects an asset, and presses `Restore` on a row
- **THEN** the hub records one `store/set-field` input, and the route request of the section had `store=store`

### Requirement: The keyboard and the names of the section Earlier versions

The section SHALL be a list with the accessible name `Earlier versions`. Each `Restore` SHALL have the accessible name `Restore the version of <time>`. After a restore, the focus SHALL go to the first `Restore` of the section, or to the heading of the inspector when the section has no row.

#### Scenario: The name of a button

- **WHEN** a screen reader reads the `Restore` of a version of `13 Dec, 14:02`
- **THEN** it reads `Restore the version of 13 Dec, 14:02`
