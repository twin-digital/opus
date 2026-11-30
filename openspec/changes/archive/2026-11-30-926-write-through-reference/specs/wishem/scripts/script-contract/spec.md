# Spec Delta

## MODIFIED Requirements

### Requirement: The sidecar of a script holds its component type and its prop map

A script sidecar SHALL be a JSON object with the text `componentType` and the prop map `props`, in the form of the prop map of a view sidecar: each name matches `^[A-Za-z][A-Za-z0-9]*$`, and each value is the text of a field ID. A sidecar with no `props` SHALL be an error that tells the person to run the generator. Other keys SHALL be ignored. The name `through` SHALL be reserved: a prop map that holds it SHALL be an error.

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

### Requirement: A handler gets the props of its component and a read-only context

A handler SHALL get two arguments. The first SHALL be the props of its component: one key for each name of the prop map, with the value of the field of that name, or `undefined` when the field has no value. The second SHALL be the context: `event`, `self`, `random`, `ref`, and the lookups. The props and the context SHALL be frozen.

#### Scenario: The props

- **WHEN** the handler of `Color` runs for a component whose field `fld_694d6cb2-97e8-444e-961e-aa76744837fb` holds `#1d4ed8`
- **THEN** the first argument is `{ color: '#1d4ed8' }`

#### Scenario: The event of a tick

- **WHEN** the handler of `time/advance` runs for the third tick of 50 milliseconds
- **THEN** `event` is `{ type: 'time/advance', ms: 50, ticks: 3, now: 150 }`

#### Scenario: Self

- **WHEN** a handler runs for the component `c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94` of the entity `e_99969ed3-f499-4dbb-bf6d-958db4542884`
- **THEN** `self` is `{ component: 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94', entity: 'e_99969ed3-f499-4dbb-bf6d-958db4542884', componentType: 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512' }`

#### Scenario: A write to the props

- **WHEN** a handler assigns a value to a key of its first argument
- **THEN** the assignment throws a `TypeError`, and the handler fails

#### Scenario: The read of a reference

- **WHEN** a handler of `Generator` calls `ref('target')`, and the field `target` refers to a valid target
- **THEN** the result is a frozen object with one key for each name of the requirement of `target`

### Requirement: A handler returns the props that it changes

A handler SHALL return an object of props or `undefined`. Each name SHALL be a name of the prop map, or `through`. A value SHALL become a `set-field` input of the store for the component of the handler, and `undefined` SHALL become a `clear-field` input. A name with the current value SHALL give no input. A name that the prop map does not hold, or a result that is not an object, SHALL fail the handler. The value of `through` SHALL follow "A handler writes through a reference".

#### Scenario: A new color

- **WHEN** the handler of `Color` returns `{ color: '#b91c1c' }` and the color is `#1d4ed8`
- **THEN** the store gets `set-field` with the ID of the component, the field `fld_694d6cb2-97e8-444e-961e-aa76744837fb`, and `#b91c1c`

#### Scenario: Nothing

- **WHEN** a handler returns `undefined`
- **THEN** the store gets no input from that handler

#### Scenario: A clear

- **WHEN** a handler returns `{ color: undefined }` and the color has a value
- **THEN** the store gets `clear-field` for that field of the component

#### Scenario: A name that is not in the map

- **WHEN** the handler of `Color` returns `{ colour: '#b91c1c' }`
- **THEN** the handler fails with the message `The handler returned the prop "colour", which the prop map of Color.script.json does not hold.`

#### Scenario: The own props and a write through a reference

- **WHEN** the handler of `Generator` returns `{ prompt: 'a', through: { target: { image: 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' } } }`
- **THEN** the store gets the `set-field` of `prompt` for the component of the handler, and then the `set-field` of the field `image` of the target

### Requirement: The generator writes a type of the props of each script

`generateScriptTypes` of the entry `script-types` SHALL write `<Name>.script.gen.ts` for each script sidecar of a folder whose component type has a definition. The file SHALL export the interface `Props` (one member for each name of the prop map whose field the definition has, in the order of the map), the type `Refs`, and the generic type `Handlers<Custom extends string = never>` (`Script<Props, Custom, Refs>`). The header SHALL name the command of the caller.

#### Scenario: The type of the color

- **WHEN** the generator runs for `Color.script.json` of the sample product
- **THEN** `Color.script.gen.ts` exports `Props` with the member `readonly color: string | undefined`, an empty `Refs`, and `Handlers`

#### Scenario: A reference field

- **WHEN** the prop map names a field of the type `reference`, and a field of the type `reference-list`
- **THEN** their members have the types `string | undefined` and `readonly string[] | undefined`

#### Scenario: A generated file with no sidecar

- **WHEN** the folder holds `Old.script.gen.ts` and no `Old.script.json`
- **THEN** the generator removes `Old.script.gen.ts`

#### Scenario: The check

- **WHEN** the caller gives `check: true`, and `Color.script.gen.ts` is not current
- **THEN** the generator changes no file, and the result gives `Color.script.gen.ts` with the status `not-current`

#### Scenario: A custom handler in a typed script

- **WHEN** a script has the default export `{ 'reset-title': () => ({ title: 'Wishem' }) } satisfies Handlers<'reset-title'>`
- **THEN** the type check accepts the file, and the handler gets the props of the component type and the event `{ type: 'reset-title' }`

#### Scenario: A custom name that the type does not list

- **WHEN** a script has the default export `{ 'reset-title': handler } satisfies Handlers`
- **THEN** the type check fails for the key `reset-title`

#### Scenario: The type of a reference

- **WHEN** the prop map names the field `target` of the type `component` with `requires: [{ "name": "image", "type": "bytes", "accept": "image/*" }]`
- **THEN** `Refs` has one member for each `component` prop, and the member of `target` is `readonly target: { readonly image: string | undefined }`

### Requirement: The generator writes the prop map of a new script sidecar

When a script sidecar has no `props` and its component type has a definition, the generator SHALL write the prop map from the labels of the fields, with the rule of the view sidecars, and SHALL keep the other keys of the sidecar. It SHALL NOT change a prop map that exists. A label that gives no usable name SHALL be an error, and the generator SHALL write no map for that sidecar. A label that gives the reserved name `through` SHALL be a label that gives no usable name.

#### Scenario: A new sidecar

- **WHEN** `Count.script.json` holds only the component type `Counter`, and the generator runs
- **THEN** the sidecar holds the prop map `{ "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" }`, and the result gives it with the status `changed` and the added prop `count`

#### Scenario: A new label

- **WHEN** the label of the field `count` changes to `Total`, and the generator runs
- **THEN** the prop map of `Count.script.json` does not change, and `Props` of `Count.script.gen.ts` still has the member `count`

#### Scenario: A label that gives the reserved name

- **WHEN** `Pipe.script.json` holds only its component type, and its definition has a field with the label `Through`
- **THEN** the generator writes no map for `Pipe.script.json`, and the result gives the error that the label of that field gives the reserved name `through`

## ADDED Requirements

### Requirement: The context reads the target of a reference

`ref(name)` SHALL give the props of the target of the `component` field of the prop `name`: one key for each name of the requirement, with the value of the field of the target that meets that item. It SHALL give `undefined` when the field has no value or the reference is not valid. A `name` that is not a prop of a `component` field SHALL fail the handler.

#### Scenario: A valid reference

- **WHEN** `target` refers to `c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b`, whose field `image` holds `H1`, and a handler calls `ref('target')`
- **THEN** the result is `{ image: 'H1' }`, and it is frozen

#### Scenario: No target

- **WHEN** `target` refers to `c_00000000-0000-4000-8000-000000000000`, which no component has, and a handler calls `ref('target')`
- **THEN** the result is `undefined`, and the handler does not fail

#### Scenario: A target that does not meet the requirement

- **WHEN** the field `image` of the target has the label `picture`, and a handler calls `ref('target')`
- **THEN** the result is `undefined`

#### Scenario: No value

- **WHEN** `target` has no value, and a handler calls `ref('target')`
- **THEN** the result is `undefined`

#### Scenario: A prop that is not a component field

- **WHEN** a handler calls `ref('prompt')`, and `prompt` is a `string` field
- **THEN** the handler fails with the message `The prop "prompt" is not a field of the type "component".`

#### Scenario: A disabled target

- **WHEN** the target or its entity is disabled, and a handler calls `ref('target')`
- **THEN** the result holds the values of the target

#### Scenario: The writes of the earlier handlers

- **WHEN** an earlier handler of the same input wrote `H2` into `image` of the target, and a handler calls `ref('target')`
- **THEN** the result is `{ image: 'H2' }`

### Requirement: A handler writes through a reference

The value of `through` SHALL be an object. Each key SHALL be a prop of a `component` field. Each value SHALL be an object whose keys are names of the requirement of that field. Each value of a name SHALL become a `set-field` of the field of the target that meets that item, and `undefined` SHALL become a `clear-field`. A value equal to the current value SHALL give no write.

#### Scenario: A write

- **WHEN** a handler returns `{ through: { target: { image: 'H1' } } }`, and `target` refers to a valid target whose `image` has no value
- **THEN** the store of the target gets `set-field` with the ID of the target, the ID of the field of the target with the label `image`, and `H1`

#### Scenario: A clear

- **WHEN** a handler returns `{ through: { target: { image: undefined } } }`, and `image` of the target holds `H1`
- **THEN** the store of the target gets `clear-field` for that field

#### Scenario: The same value

- **WHEN** a handler returns `{ through: { target: { image: 'H1' } } }`, and `image` of the target holds `H1`
- **THEN** no write comes from that handler

#### Scenario: A key that is not a component field

- **WHEN** a handler returns `{ through: { prompt: { image: 'H1' } } }`, and `prompt` is a `string` field
- **THEN** the handler fails with the message `The prop "prompt" is not a field of the type "component".`

#### Scenario: A name that is not in the requirement

- **WHEN** a handler returns `{ through: { target: { picture: 'H1' } } }`, and the requirement of `target` has only `image`
- **THEN** the handler fails with the message `The reference "target" has no name "picture" in its requirement.`

#### Scenario: A value that is not an object

- **WHEN** a handler returns `{ through: 'H1' }`
- **THEN** the handler fails with the message `The value of "through" is not an object.`

### Requirement: A write through a reference that is not valid is an error of the handler

A write through a `component` field whose reference is not valid, or that has no value, SHALL be an error of the handler. The message SHALL be `The reference "<prop>" is not valid: <reason>.`. The reason SHALL be `the field has no value`, `no component has the ID <ID>`, or `the component <ID> of the type "<label>" has no field <item>`.

#### Scenario: No target

- **WHEN** `target` refers to `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`, no component has that ID, and a handler writes through `target`
- **THEN** the error has the message `The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a.`

#### Scenario: A renamed field of the target

- **WHEN** the field `image` of the `Sprite` target has the label `picture`, and a handler writes through `target`
- **THEN** the error has the message `The reference "target" is not valid: the component c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a of the type "Sprite" has no field "image" of the type "bytes" that accepts "image/*".`

#### Scenario: No value

- **WHEN** `target` has no value, and a handler writes through `target`
- **THEN** the error has the message `The reference "target" is not valid: the field has no value.`

### Requirement: The types of a script type ref and through

`Script<P, Custom, R>` SHALL type `ref(name)` of the context with the names of `R`, and the key `through` of the result with the members of `R`, each partial. A name that `R` does not hold SHALL be a type error.

#### Scenario: A typed write

- **WHEN** a script with `satisfies Handlers` returns `{ through: { target: { image: 'H1' } } }`, and `Refs` has `target` with `image`
- **THEN** the type check accepts the file

#### Scenario: A name that the type does not hold

- **WHEN** the same script returns `{ through: { target: { picture: 'H1' } } }`
- **THEN** the type check fails for the key `picture`
