## ADDED Requirements

### Requirement: The generator can write only the prop maps

The generator SHALL take the option `types`, with the default `true`. With `types: false`, the generator SHALL write the prop map of each sidecar as it does with `types: true`, and SHALL write, change, and remove no `.view.gen.ts` file. With `types: false`, a React sidecar whose component type has no definition SHALL give the warning `<sidecar>: the component type <id> has no definition, so the prop map is not written` when it has no `props`, and no warning when it has `props`.

#### Scenario: A new sidecar with types false

- **WHEN** `Header.view.json` holds only `{ "kind": "react", "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34" }`, the definition of that component type has the field `title`, and the generator runs with `types: false`
- **THEN** `Header.view.json` has the prop map `{ "title": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }`, no `Header.view.gen.ts` exists, and the result names only `Header.view.json`, with the added prop `title`

#### Scenario: A generated file stays with types false

- **WHEN** the folder holds `AppBar.view.gen.ts` and `Old.view.gen.ts` with no sidecar `Old.view.json`, and the generator runs with `types: false`
- **THEN** both files have the same text as before, and the result names neither file

#### Scenario: No definition with types false

- **WHEN** `Ghost.view.json` holds the kind `react` and a component type with no definition, with no `props`, and the generator runs with `types: false`
- **THEN** the result has the warning `Ghost.view.json: the component type <id> has no definition, so the prop map is not written`, and no file changes

### Requirement: The start script writes the prop maps of the product views

While the `start` script of the workbench runs with `--product` and `--product-views`, each sidecar of the product views folder that has no prop map SHALL get its prop map from the definitions of the part `product`. The script SHALL run the generator with `types: false` when it starts, after each change to the product definitions that the hub accepts, and after each change to a sidecar of the product views folder.

#### Scenario: A product sidecar is added while the workbench runs

- **WHEN** the workbench runs with a copy of the sample product and `--product-views`, and a person adds `Hero.view.json` with the kind `react` and the component type `Counter`, with no prop map
- **THEN** `Hero.view.json` gets the prop map of the field `count`, the terminal has the line `wishem: product: changed Hero.view.json: added count`, and the product views folder has no `.view.gen.ts` file

#### Scenario: The definition arrives after the sidecar

- **WHEN** the workbench runs, a product sidecar names a component type that the product does not define, and then a person adds the definition file of that type
- **THEN** the terminal has the warning line with the prefix `wishem: product: `, and then the sidecar gets its prop map with no restart

#### Scenario: A sidecar with a prop map

- **WHEN** the workbench starts with the sample product, whose sidecars each have a prop map
- **THEN** no sidecar of the product views folder changes, and no line names a product sidecar as changed

### Requirement: The keeper of the product views has its own lines and no off option

Each line of the generator for the product views SHALL start with `wishem: product: `. An error of the generator SHALL NOT stop the script. The option that turns off the generated files of the workbench views SHALL NOT turn off the prop maps of the product views.

#### Scenario: An error of the generator for a product sidecar

- **WHEN** the workbench runs with `--product-views`, and a person adds a product sidecar that is not valid JSON
- **THEN** the terminal has a line that starts with `wishem: product: error: `, and the page is still served

#### Scenario: The generated files of the workbench views are off

- **WHEN** the workbench runs with `--no-view-types` and `--product-views`, and a person adds a product sidecar with no prop map for a component type of the product
- **THEN** the product sidecar gets its prop map, and no `.view.gen.ts` file of the workbench views is written
