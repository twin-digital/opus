## MODIFIED Requirements

### Requirement: The sidecar of a script holds its component type and its prop map

A script sidecar SHALL be a JSON object with the text `componentType` and the prop map `props`, in the form of the prop map of a view sidecar: each name matches `^[A-Za-z][A-Za-z0-9]*$`, and each value is the text of a field ID. A sidecar with no `props` SHALL be an error that tells the person to run the generator. Other keys, except `secrets`, SHALL be ignored. The names `through` and `newAssets` SHALL be reserved: a prop map that holds one of them SHALL be an error.

#### Scenario: A correct sidecar

- **WHEN** a sidecar holds `{ "componentType": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512", "props": { "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" } }`
- **THEN** the script has that component type and that prop map

#### Scenario: No prop map

- **WHEN** a sidecar `Color.script.json` holds a component type and no `props`
- **THEN** the load fails with the error `Color.script.json: the sidecar has no prop map. Run the generator to write it.`

#### Scenario: A name that is not correct

- **WHEN** the prop map of `Color.script.json` holds the name `max-health`
- **THEN** the load fails with the error `Color.script.json: the entry "props" is not a map from names to field IDs`

#### Scenario: The reserved name

- **WHEN** the prop map of `Color.script.json` holds the name `through`
- **THEN** the load fails with the error `Color.script.json: the prop map has the reserved name "through"`

#### Scenario: The reserved name of the new assets

- **WHEN** the prop map of `Color.script.json` holds the name `newAssets`
- **THEN** the load fails with the error `Color.script.json: the prop map has the reserved name "newAssets"`

### Requirement: The generator writes the prop map of a new script sidecar

When a script sidecar has no `props` and its component type has a definition, the generator SHALL write the prop map from the labels of the fields, with the rule of the view sidecars, and SHALL keep the other keys of the sidecar. It SHALL NOT change a prop map that exists. A label that gives no usable name SHALL be an error, and the generator SHALL write no map for that sidecar. A label that gives the reserved name `through` or `newAssets` SHALL be a label that gives no usable name.

#### Scenario: A new sidecar

- **WHEN** `Count.script.json` holds only the component type `Counter`, and the generator runs
- **THEN** the sidecar holds the prop map `{ "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" }`, and the result gives it with the status `changed` and the added prop `count`

#### Scenario: A new label

- **WHEN** the label of the field `count` changes to `Total`, and the generator runs
- **THEN** the prop map of `Count.script.json` does not change, and `Props` of `Count.script.gen.ts` still has the member `count`

#### Scenario: A label that gives the reserved name

- **WHEN** `Pipe.script.json` holds only its component type, and its definition has a field with the label `Through`
- **THEN** the generator writes no map for `Pipe.script.json`, and the result gives the error that the label of that field gives the reserved name `through`

#### Scenario: A label that gives the reserved name of the new assets

- **WHEN** `Pipe.script.json` holds only its component type, and its definition has a field with the label `New assets`
- **THEN** the generator writes no map for `Pipe.script.json`, and the result gives the error that the label of that field gives the reserved name `newAssets`

## ADDED Requirements

### Requirement: The types of a task result give new assets

The result of a task SHALL be able to hold `newAssets` beside its props and `through` (see `wishem/update/tasks`). The root entry of `@thrashplay/wishem-scripts` SHALL export the types `TaskResult`, `ResultAsset`, and `ResultAssetComponent`. A task SHALL return `TaskResult<P, R>`: `HandlerResult<P, R>` with the optional key `newAssets`. `HandlerResult` SHALL NOT have the key `newAssets`. `TaskContext` SHALL have `newId(kind: 'asset' | 'component'): string`, and `ScriptContext` SHALL NOT have it.

#### Scenario: A task with a new asset

- **WHEN** a script has `generate: task(async (props, { newId }) => ({ newAssets: [{ id: newId('asset'), components: [{ id: newId('component'), type: IMAGE, fields: { [F_IMAGE]: hash } }] }] }))` with `satisfies Handlers<'generate'>`
- **THEN** the type check passes

#### Scenario: A task of a script with untyped props

- **WHEN** a script of the type `Script` with no type parameter for its props has a task that returns `{ newAssets: [{ id: newId('asset'), components: [] }] }`
- **THEN** the type check passes

#### Scenario: A pure handler with a new asset

- **WHEN** a script has `const result: HandlerResult<Props> = { newAssets: [] }`
- **THEN** the type check fails

#### Scenario: A wrong form of a new asset

- **WHEN** a task returns a new asset with no `components`, or with `product: 'yes'`
- **THEN** the type check fails
