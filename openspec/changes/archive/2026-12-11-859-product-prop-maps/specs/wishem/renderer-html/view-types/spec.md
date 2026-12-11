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

### Requirement: A check with types false changes no file

With `check: true` and `types: false`, the generator SHALL give each sidecar with no prop map as not current, SHALL give no `.view.gen.ts` file as not current, and SHALL change no file.

#### Scenario: A check with types false

- **WHEN** `Header.view.json` has no prop map, the definition of its component type has the field `title`, the folder holds `Old.view.gen.ts` with no sidecar `Old.view.json`, and the generator runs with `check: true` and `types: false`
- **THEN** the result gives `Header.view.json` as not current, the result names no `.view.gen.ts` file, and no file changes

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

## MODIFIED Requirements

### Requirement: The generator writes the types of the props of each view

When the option `types` is not `false`, for each sidecar of the kind `react` in a `views` folder, the generator SHALL write one TypeScript file beside the sidecar. The file of `<name>.view.json` SHALL be `<name>.view.gen.ts`. The file SHALL export the type `Props`, with one read-only member for each name of the prop map whose field the definition has, in the order of the prop map, and the member `wishem`. The `generate` script SHALL get the definitions from the model folder.

#### Scenario: The types of the app bar

- **WHEN** the generator runs for `AppBar.view.json`, its prop map maps `title` to a field, and that field of the definition is a `string` field
- **THEN** `AppBar.view.gen.ts` exports a type `Props` whose member `title` is a string or no value, and whose member `wishem` takes the values of the type `Values`

#### Scenario: A view that uses a prop that the definition does not have

- **WHEN** a view reads a prop that the generated `Props` type does not have
- **THEN** the type check of the package fails

#### Scenario: A sidecar is removed

- **WHEN** the generator runs and `Header.view.gen.ts` exists with no `Header.view.json`
- **THEN** the generator removes `Header.view.gen.ts`

#### Scenario: The label of a field changes

- **WHEN** the label of the field of the prop `title` changes to `Heading`, and the generator runs
- **THEN** `AppBar.view.gen.ts` has the member `title` and no member `heading`, and the comment of the member names the label `Heading`

#### Scenario: A sidecar of a different kind

- **WHEN** the generator runs for a sidecar of the kind `pixi`
- **THEN** it writes no `.view.gen.ts` file for that sidecar

### Requirement: A sidecar whose component type has no definition gets an empty type

When a sidecar names a component type that no definition has, and the option `types` is not `false`, the generator SHALL write a `Props` type whose only member is `wishem`, and a `Values` type with no member, and SHALL give a warning that names the sidecar file and the ID. When that sidecar has no prop map, the generator SHALL write no prop map, and SHALL give a warning that names the sidecar file and the ID. This SHALL NOT be an error.

#### Scenario: A sidecar before its definition

- **WHEN** a person adds `Header.view.json` for a component type that has no definition file, and runs the generator
- **THEN** `Header.view.gen.ts` exports a `Props` type with only the member `wishem`, the sidecar has no prop map, the command prints a warning, and the exit code is 0

#### Scenario: The definition is added later

- **WHEN** the generator gave the warning for `Header.view.json`, a person adds the definition file of its component type with the field `title`, and runs the generator again
- **THEN** `Header.view.json` has the prop map `{ "title": "<ID of the field>" }`, and `Header.view.gen.ts` has the member `title`
