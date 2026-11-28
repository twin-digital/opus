## MODIFIED Requirements

### Requirement: A PixiJS view is attached by a sidecar

A PixiJS view SHALL be a module whose default export makes one display object and sets that object from its props and the size of the viewport. The sidecar of the view file `<name>.ts` SHALL be `<name>.view.json`, with `kind` `pixi`, `componentType`, the ID of one component type, and `props`, the prop map, in the form that the requirement "A sidecar attaches a view to its component type" of `wishem/renderer-html/views` gives. The renderer SHALL ignore a sidecar of a different kind.

#### Scenario: The sidecar of the clear-color view

- **WHEN** the views of a page have `ClearColor.ts` and `ClearColor.view.json` with the kind `pixi`, the ID of the `Clear color` component type, and the prop map `{ "color": "<ID of the field>" }`
- **THEN** the table of views has the `ClearColor` view for that component type

#### Scenario: A sidecar of the kind react

- **WHEN** the views of a page have a sidecar with the kind `react`
- **THEN** the table of views does not use it, and no error occurs

### Requirement: A PixiJS sidecar that is not correct is an error

A sidecar that is not a JSON object with a `kind` and a `componentType` that are text, a sidecar whose entry `props` is not a correct prop map, a sidecar of the kind `pixi` with no prop map, a sidecar of the kind `pixi` with no view file, a view file whose default export is not a view, and two sidecars of the kind `pixi` for one component type SHALL each give one error that names the sidecar files. After such an error, the table of views SHALL NOT be made.

#### Scenario: A sidecar with no view file

- **WHEN** the views of a page have `Header.view.json` with the kind `pixi` and no `Header.ts`
- **THEN** the table of views is not made, and the error names `Header.view.json`

#### Scenario: Two sidecars for one component type

- **WHEN** two sidecars of the kind `pixi` name the same component type
- **THEN** the table of views is not made, and the error names the two sidecar files

#### Scenario: A sidecar with no prop map

- **WHEN** the views of a page have `ClearColor.view.json` with the kind `pixi`, a `componentType`, and no entry `props`
- **THEN** the table of views is not made, and the error names `ClearColor.view.json` and the generator

#### Scenario: A name that is not a name

- **WHEN** the prop map of `ClearColor.view.json` is `{ "2ndLine": "<ID of a field>" }`
- **THEN** the table of views is not made, and the error names `ClearColor.view.json`

### Requirement: A PixiJS view gets the fields of its component type by name

The renderer SHALL give a view one prop for each name of the prop map of its sidecar, with the value in the component of the field that the map gives for that name. A prop SHALL have no value when the component omits the field, or when the definition has no such field. The renderer SHALL NOT use the label of a field to name a prop, and a field that the map does not name SHALL give no prop.

#### Scenario: A component with a color

- **WHEN** an entity has a `Clear color` component whose field `Color` holds `#1d4ed8`, and the prop map maps `color` to that field
- **THEN** the view gets the prop `color` with the value `#1d4ed8`

#### Scenario: A component that omits the field

- **WHEN** an entity has a `Clear color` component with no value for the `Color` field
- **THEN** the view gets the prop `color` with no value

#### Scenario: A label that gives an empty name

- **WHEN** the label of the field of the prop `color` changes to `???`, and the component holds `#1d4ed8` in that field
- **THEN** the view gets the prop `color` with the value `#1d4ed8`

#### Scenario: A label that starts with a digit

- **WHEN** the label of the field of the prop `color` is `2nd line`
- **THEN** the view gets the prop `color`, and the renderer gives no warning for it

#### Scenario: A field that the map does not name

- **WHEN** a component type has the fields `Color` and `Alpha`, the component holds a value in each field, and the prop map names only the field `Color`
- **THEN** the view gets the prop `color`, and it gets no other prop

## ADDED Requirements

### Requirement: The PixiJS renderer warns about a name whose field does not exist

For each name of the prop map of a view in the table of views whose field the definition of its component type does not have, the renderer SHALL give one warning in the browser console, and SHALL continue to draw. The warning SHALL name the sidecar file, the name, the field ID, and the component type ID, with the same text as the warning of the React renderer. The renderer SHALL give the warnings again only when their text changes.

#### Scenario: A name whose field does not exist

- **WHEN** the prop map of `ClearColor.view.json` maps `alpha` to `fld_00000000-0000-4000-8000-000000000000`, which the definition of `Clear color` does not have
- **THEN** the browser console has one warning that names `ClearColor.view.json`, `alpha`, the field ID, and the component type ID, and the view draws with the prop `color`

#### Scenario: An input that leaves the definitions as they were

- **WHEN** the renderer gave the warning for the name `alpha`, and an input then changes the value of the field `Color`
- **THEN** the browser console gets no new warning

#### Scenario: The field is added

- **WHEN** the renderer gave the warning for the name `alpha`, and an input then adds the field `fld_00000000-0000-4000-8000-000000000000` to the definition
- **THEN** the browser console gets no new warning, and the view gets the prop `alpha`

#### Scenario: A component type with no component

- **WHEN** a prop map has a name whose field does not exist, and no entity has a component of its type
- **THEN** the browser console has one warning for that name

## REMOVED Requirements

### Requirement: The PixiJS renderer warns about a label that gives an empty name

**Reason**: A label no longer gives the name of a prop, so a label that gives an empty name does not change the props of a PixiJS view.
**Migration**: The generator of `wishem/renderer-html/view-types` refuses such a label when it writes a new prop map. A name of a prop map that is empty makes the sidecar not correct.

### Requirement: The PixiJS renderer warns about two labels that give the same name

**Reason**: A label no longer gives the name of a prop. Two labels that give one name do not change the props of a PixiJS view.
**Migration**: The generator of `wishem/renderer-html/view-types` refuses two such labels when it writes a new prop map.
