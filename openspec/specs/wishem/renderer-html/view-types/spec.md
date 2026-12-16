# wishem/renderer-html/view-types Specification

## Purpose

Defines the generated types of the props of a React view: what the generator writes for each sidecar, how a prop gets its name from the label of a field, how a person runs the generator, and how the files stay current.

## Requirements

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

### Requirement: The name of a prop comes from the label of its field

The generator SHALL use one rule to get each name of a new prop map from the label of its field. The rule SHALL divide the label into words at each run of characters that are not ASCII letters or digits. The first character of the first word SHALL become lower case. The first character of each later word SHALL become upper case. The other characters SHALL NOT change. The name SHALL be the words with no separator.

#### Scenario: A label of one word

- **WHEN** the label of a field is `title`
- **THEN** the name of the prop is `title`

#### Scenario: A label of two words

- **WHEN** the label of a field is `Max health`
- **THEN** the name of the prop is `maxHealth`

#### Scenario: A label that has the form of a name

- **WHEN** the label of a field is `maxHealth`
- **THEN** the name of the prop is `maxHealth`

### Requirement: A label that gives no usable name is an error of the generator

When the generator writes a new prop map, it SHALL report an error, and SHALL write no prop map and no generated file for that sidecar, in each of these cases: the label of a field gives an empty name, a name that starts with a digit, or a reserved name (`wishem` or `key`), or two fields of one component type give the same name. The error SHALL name the sidecar file, the component type ID, and the field IDs. For a sidecar that has a prop map, the labels SHALL give no error.

#### Scenario: Two labels that give the same name

- **WHEN** a component type has the fields `Max health` and `max-health`, and a sidecar with no prop map names that component type
- **THEN** the generator reports one error that names the sidecar file and the two field IDs, and the sidecar has no prop map after the run

#### Scenario: A label that starts with a digit

- **WHEN** the label of a field is `2nd line`, and a sidecar with no prop map names its component type
- **THEN** the generator reports an error that names the field ID

#### Scenario: A label that gives a reserved name

- **WHEN** the label of a field is `Wishem`, and a sidecar with no prop map names its component type
- **THEN** the generator reports an error that names the sidecar file, the field ID, and the name `wishem`, and it writes no file for that sidecar

#### Scenario: A label that gives an empty name

- **WHEN** the label of a field is `???`, and a sidecar with no prop map names its component type
- **THEN** the generator reports one error that names the sidecar file, the component type ID, and the field ID, and it writes no file for that sidecar

#### Scenario: A label that gives an empty name after the map exists

- **WHEN** the prop map of `AppBar.view.json` maps `title` to a field, and the label of that field changes to `???`
- **THEN** the generator reports no error, and `AppBar.view.gen.ts` has the member `title`

### Requirement: A sidecar whose component type has no definition gets an empty type

When a sidecar names a component type that no definition has, and the option `types` is not `false`, the generator SHALL write a `Props` type whose only member is `wishem`, and a `Values` type with no member, and SHALL give a warning that names the sidecar file and the ID. When that sidecar has no prop map, the generator SHALL write no prop map, and SHALL give a warning that names the sidecar file and the ID. This SHALL NOT be an error.

#### Scenario: A sidecar before its definition

- **WHEN** a person adds `Header.view.json` for a component type that has no definition file, and runs the generator
- **THEN** `Header.view.gen.ts` exports a `Props` type with only the member `wishem`, the sidecar has no prop map, the command prints a warning, and the exit code is 0

#### Scenario: The definition is added later

- **WHEN** the generator gave the warning for `Header.view.json`, a person adds the definition file of its component type with the field `title`, and runs the generator again
- **THEN** `Header.view.json` has the prop map `{ "title": "<ID of the field>" }`, and `Header.view.gen.ts` has the member `title`

### Requirement: A command runs the generator

The package of the workbench page SHALL have a `generate` script. The script SHALL write the files for the model folder of the base workbench and the `views` folder of the package. The script SHALL print one line for each file that it wrote, changed, or removed, and SHALL print nothing for a file that did not change. When the model folder is not correct, or the generator reports an error, the script SHALL print each problem and SHALL stop with a non-zero exit code.

#### Scenario: Nothing changed

- **WHEN** a person runs the `generate` script and each generated file is current
- **THEN** the command changes no file, prints that the files are current, and stops with exit code 0

#### Scenario: A field was added to a definition

- **WHEN** a person adds a field with the label `subtitle` to the definition of `AppBar` and runs the `generate` script
- **THEN** `AppBar.view.gen.ts` has the member `subtitle`, and the command prints the name of the file

#### Scenario: The model folder is not correct

- **WHEN** a definition file is not valid JSON and a person runs the `generate` script
- **THEN** the command prints the problem with the name of the file, changes no generated file, and stops with a non-zero exit code

### Requirement: The command can check that the files are current

With the option `--check`, the `generate` script SHALL change no file. It SHALL stop with exit code 0 when each generated file is current. In each other case it SHALL print each file that is not current and SHALL stop with a non-zero exit code. The generated files SHALL be in the repository, and the tests of the package SHALL fail when a generated file is not current.

#### Scenario: A definition changed and the generator did not run

- **WHEN** a person changes the label of a field in a definition file and runs the `generate` script with `--check`
- **THEN** the command names the generated file that is not current, changes no file, and stops with a non-zero exit code

#### Scenario: The tests find a file that is not current

- **WHEN** a generated file in the repository does not agree with the definitions and the sidecars
- **THEN** a test of the package fails and names the file

### Requirement: The start script keeps the generated files current

While the `start` script of the workbench runs, the generated files and the prop maps of the `views` folder of the package SHALL follow the model that the core holds. The script SHALL run the generator when it starts, after each change to the definitions that the core accepts, and after each change to a sidecar. A rewind that changes the definitions SHALL be such a change. The script SHALL have an option that turns this off.

#### Scenario: A label changes while the workbench runs

- **WHEN** the workbench runs and a person changes the label of the field `title` to `heading` in the definition file
- **THEN** `AppBar.view.gen.ts` has the member `title` and no member `heading`, and `AppBar.view.json` does not change

#### Scenario: A sidecar is added while the workbench runs

- **WHEN** the workbench runs and a person adds a sidecar with no prop map for a component type that has a definition
- **THEN** the sidecar gets its prop map from the current labels, the generated file of that sidecar exists, and the generator writes the sidecar one time only

#### Scenario: A change to the authored state

- **WHEN** the workbench runs and a person changes a title in `state.json`
- **THEN** no generated file changes and the terminal has no line about the generated files

#### Scenario: The option is off

- **WHEN** a person starts the workbench with the option that turns the generator off, and changes a label in a definition file
- **THEN** no generated file changes

#### Scenario: A rewind before a change of a label

- **WHEN** the workbench runs, a person changes the label of the field `title` to `heading`, and then an input subsystem sends `hub/rewind` with the sequence number before that change
- **THEN** `AppBar.view.gen.ts` has the member `title`, the comment of the member names the label `title`, and `AppBar.view.json` does not change

### Requirement: The start script reports what the generator did

For each prop name that is new or removed after a run of the generator, the `start` script SHALL print one line that names the file and the prop. The script SHALL print each warning and each error of the generator. An error of the generator SHALL NOT stop the script.

#### Scenario: A label changes

- **WHEN** the workbench runs and a person changes the label of the field `title` to `heading` in the definition file
- **THEN** the terminal has the line `wishem: changed AppBar.view.gen.ts`, and no line names the prop `heading`

#### Scenario: Two labels give the same name while the workbench runs

- **WHEN** the workbench runs, a person gives two fields of one component type labels that give the same name, and then adds a sidecar with no prop map for that component type
- **THEN** the terminal has the error of the generator, and the page is still served

#### Scenario: A new sidecar

- **WHEN** the workbench runs and a person adds `Header.view.json` with no prop map for the component type `AppBar`
- **THEN** the terminal has a line that names `Header.view.json` and the prop `title`, and a line that names `Header.view.gen.ts` and the prop `title`

### Requirement: The generator is a part of the React renderer package

The generator SHALL be a part of the React renderer package, in the entry `@thrashplay/wishem-renderer-react/view-types`. The caller SHALL give the definitions, the `views` folder, and the command that writes the files again. The generator SHALL read no model folder. The header of each generated file SHALL name the command that the caller gives.

#### Scenario: The command of the workbench

- **WHEN** the `generate` script of the workbench page writes `AppBar.view.gen.ts`
- **THEN** the header of the file names `pnpm --filter @thrashplay/wishem-workbench-app generate`

#### Scenario: A product gives its own command

- **WHEN** a caller gives the command `pnpm --filter my-product generate`
- **THEN** the header of each file that the generator writes names `pnpm --filter my-product generate`

### Requirement: The type of a member follows the type of its field

The member of a `string`, `number`, or `boolean` field SHALL be a value of that TypeScript type or no value. The member of a `bytes` field and of an `asset` field SHALL be a string or no value. The member of a `reference` field SHALL be a React node. The member of a `reference-list` field SHALL be a read-only list of React nodes or no value. The file SHALL import a type only when a member uses it.

#### Scenario: A component type with each field type

- **WHEN** the definition has the fields `Title` (`string`), `Points` (`number`), `Done` (`boolean`), `Next` (`reference`), and `Steps` (`reference-list`)
- **THEN** `Props` has `title: string | undefined`, `points: number | undefined`, `done: boolean | undefined`, `next: ReactNode`, and `steps: readonly ReactNode[] | undefined`

#### Scenario: A view that uses a number as text

- **WHEN** a view gives the prop `points` of a number field to a function that takes only a string
- **THEN** the type check of the package fails

#### Scenario: A list of references with no other reference

- **WHEN** the only field of the definition that is not a `string` has the type `reference-list`
- **THEN** the file imports the type `ReactNode` from `react`

#### Scenario: A bytes field and an asset field

- **WHEN** the definition has the fields `Bytes` (`bytes`) and `Image` (`asset`)
- **THEN** `Props` has `bytes: string | undefined` and `image: string | undefined`, and the file does not import `ReactNode`

### Requirement: The type Values gives the values that setField takes

The generated file SHALL export the type `Values`, with one read-only member for each name of the prop map whose field the definition has. The member of a `string`, `number`, or `boolean` field SHALL have that type, the member of a `reference` field SHALL be a string, the ID of an entity, and the member of a `reference-list` field SHALL be a read-only list of strings, the IDs of entities. The member `wishem` of `Props` SHALL take only these names and these types in `setField`.

#### Scenario: A value of the wrong type

- **WHEN** a view calls `wishem.setField('done', 'yes')`, and `done` is a boolean field
- **THEN** the type check of the package fails

#### Scenario: A name that the definition does not have

- **WHEN** a view calls `wishem.setField('colour', 'red')`, and the prop map has no name `colour`
- **THEN** the type check of the package fails

#### Scenario: One ID for a list

- **WHEN** a view calls `wishem.setField('steps', 'e_00000000-0000-4000-8000-000000000000')`, and `steps` is a `reference-list` field
- **THEN** the type check of the package fails

### Requirement: The generator writes the prop map of a sidecar that has none

For each sidecar of each kind in the `views` folder that has no entry `props`, and whose component type has a definition, the generator SHALL add the prop map to the sidecar, with one name for each field of the definition, in the order of the fields. The generator SHALL keep the other entries of the sidecar, and SHALL write the file as JSON with an indent of two spaces and a newline at the end. The generator SHALL report the sidecar as a changed file, with the names of the new prop map.

#### Scenario: A new sidecar of the app bar

- **WHEN** `Header.view.json` holds only `{ "kind": "react", "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34" }`, the definition of that component type has the field `title`, and the generator runs
- **THEN** `Header.view.json` has the prop map `{ "title": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }`, `Header.view.gen.ts` has the member `title`, and the result names `Header.view.json` with the added prop `title`

#### Scenario: A sidecar of the kind pixi

- **WHEN** `ClearColor.view.json` holds the kind `pixi` and the component type `Color` of the sample product, with no prop map, and the generator runs with the model of the sample product
- **THEN** `ClearColor.view.json` has the prop map `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`, and the generator writes no `ClearColor.view.gen.ts`

#### Scenario: A second run

- **WHEN** the generator wrote the prop map of `Header.view.json`, and it runs again with the same definitions
- **THEN** it changes no file, and the result gives `Header.view.json` as current

#### Scenario: The file changed during the run

- **WHEN** the text of a sidecar on the disk is different from the text that the generator read before it writes the prop map
- **THEN** the generator does not write that sidecar, and it reports an error that names the sidecar file

### Requirement: The generator does not change a prop map that exists

The generator SHALL NOT add, remove, or change a name or a field ID of a prop map that exists, also when a label changes, a field is added, or a field is removed. With `--check`, a sidecar that has a prop map SHALL be current.

#### Scenario: A new label

- **WHEN** the prop map of `AppBar.view.json` maps `title` to a field, the label of that field changes to `Heading`, and the generator runs
- **THEN** `AppBar.view.json` does not change

#### Scenario: A new field

- **WHEN** a person adds a field with the label `subtitle` to the definition of `AppBar`, and the generator runs
- **THEN** `AppBar.view.json` does not change, `AppBar.view.gen.ts` has no member `subtitle`, and the generator gives the warning of a field that the prop map does not name

### Requirement: The generator reports a prop map that it cannot use

For a sidecar whose entry `props` is not a JSON object, has a name that does not have the form of a name, or has a value that is not text, the generator SHALL report an error that names the sidecar file, and SHALL write no file for that sidecar. For a sidecar of the kind `react` whose prop map has a reserved name, the generator SHALL report an error that names the sidecar file and the name, and SHALL write no generated file for that sidecar.

#### Scenario: A name that starts with a digit

- **WHEN** the prop map of `AppBar.view.json` is `{ "2ndLine": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }`, and the generator runs
- **THEN** the generator reports an error that names `AppBar.view.json`, changes no file of that sidecar, and the `generate` script stops with a non-zero exit code

#### Scenario: A reserved name

- **WHEN** the prop map of `AppBar.view.json` maps `key` to a field, and the generator runs
- **THEN** the generator reports an error that names `AppBar.view.json` and the name `key`, and it writes no generated file for that sidecar

### Requirement: The generator warns about a name whose field does not exist

For each name of a prop map whose field the definition of the component type does not have, the generator SHALL give a warning that names the sidecar file, the name, the field ID, and the component type ID. The generated types SHALL have no member for that name. This SHALL NOT be an error.

#### Scenario: A removed field

- **WHEN** the prop map of `AppBar.view.json` maps `subtitle` to `fld_00000000-0000-4000-8000-000000000000`, which the definition of `AppBar` does not have, and the generator runs
- **THEN** the command prints a warning that names `AppBar.view.json`, `subtitle`, and the field ID, `AppBar.view.gen.ts` has no member `subtitle`, and the exit code is 0

### Requirement: The generator warns about a field that the prop map does not name

For each field of the definition that no name of the prop map of a sidecar names, the generator SHALL give a warning that names the sidecar file, the field ID, the label of the field, and the component type ID, and that tells the person to add a name to the prop map. This SHALL NOT be an error.

#### Scenario: A new field

- **WHEN** the definition of `AppBar` has the fields `title` and `subtitle`, and the prop map of `AppBar.view.json` names only `title`
- **THEN** the command prints one warning that names `AppBar.view.json`, the field ID of `subtitle`, and the label `subtitle`, and the exit code is 0

### Requirement: The check finds a sidecar with no prop map

With the option `--check`, the `generate` script SHALL report a sidecar that has no prop map, and whose component type has a definition, as a file that is not current. It SHALL NOT change that sidecar, and it SHALL stop with a non-zero exit code.

#### Scenario: A sidecar with no prop map

- **WHEN** a person adds `Footer.view.json` with no prop map for a component type that has a definition, and runs the `generate` script with `--check`
- **THEN** the command names `Footer.view.json`, does not change it, and stops with a non-zero exit code

#### Scenario: A sidecar with a prop map after a new label

- **WHEN** the prop map of `AppBar.view.json` exists, a person changes the label of its field, runs the `generate` script, and then runs it with `--check`
- **THEN** the second command reports each file as current and stops with exit code 0

### Requirement: The type Values gives a string for a bytes field and for an asset field

The member of `Values` for a `bytes` field SHALL be a string, the content hash. The member for an `asset` field SHALL be a string, the ID of an asset. The member `wishem` of `Props` SHALL take these strings in `setField`.

#### Scenario: A hash for a bytes field

- **WHEN** a view calls `wishem.setField('bytes', 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')`, and `bytes` is a `bytes` field
- **THEN** the type check of the package passes

#### Scenario: A number for an asset field

- **WHEN** a view calls `wishem.setField('image', 7)`, and `image` is an `asset` field
- **THEN** the type check of the package fails

### Requirement: The type of a component field in a view is a string

The generated type `Props` SHALL give a member of a `component` field the type `string | undefined`, and the type `Values` SHALL give it the type `string`. The React renderer SHALL give a view the value of the field as it is: the ID of the component. A `component` field SHALL hold no entity.

#### Scenario: A view of a component type with a component field

- **WHEN** the generator runs for a sidecar whose prop map names a field of the type `component`
- **THEN** the member of that name in `Props` is `string | undefined`, and in `Values` it is `string`

#### Scenario: The value in a view

- **WHEN** the renderer draws a view whose component has the value `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a` for a `component` field
- **THEN** the view gets the string `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a` for its prop, and the renderer holds no entity for the field

### Requirement: The member of an asset-list field is a list of strings

The member of an `asset-list` field in `Props` SHALL be a read-only list of strings, the IDs of the assets, or no value. The member of an `asset-list` field in `Values` SHALL be a read-only list of strings. The prop of the field SHALL be the value as it is, and the file SHALL NOT import `ReactNode` for it.

#### Scenario: A view with a list of assets

- **WHEN** the definition has the fields `Title` (`string`) and `Frames` (`asset-list`)
- **THEN** `Props` has `frames: readonly string[] | undefined`, `Values` has `frames: readonly string[]`, and the file does not import `ReactNode`

#### Scenario: One ID for a list of assets

- **WHEN** a view calls `wishem.setField('frames', 'a_00000000-0000-4000-8000-000000000000')`, and `frames` is an `asset-list` field
- **THEN** the type check of the package fails

### Requirement: The member of an image-list field is a list of items

The member of an `image-list` field in `Props` SHALL be a read-only list of items with the item type of a script (`image`, optional `candidate`, and `notes`), or no value. The member in `Values` SHALL be the same list type with no `undefined`. The prop of the field SHALL be the value as it is. The file SHALL NOT import `ReactNode` or a new module for it.

#### Scenario: A view with a list of images

- **WHEN** the definition has the fields `Title` (`string`) and `Images` (`image-list`)
- **THEN** `Props` has `images` with the list type of the items or `undefined`, `Values` has `images` with the list type, and the file does not import `ReactNode`

#### Scenario: A hash for a list of images

- **WHEN** a view calls `wishem.setField('images', 'sha256-…')`, and `images` is an `image-list` field
- **THEN** the type check of the package fails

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

### Requirement: The member of a component-list field is a list of strings

The generated type `Props` SHALL give a member of a `component-list` field the type `readonly string[] | undefined`, and the type `Values` SHALL give it the type `readonly string[]`. The React renderer SHALL give a view the value of the field as it is: the list of the IDs.

#### Scenario: A view of a type with a list of components

- **WHEN** the generator runs for a sidecar whose prop map names the field `stages` of the type `component-list`
- **THEN** the member `stages` in `Props` is `readonly string[] | undefined`, and in `Values` it is `readonly string[]`
