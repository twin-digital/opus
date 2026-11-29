# wishem/scripts/script-contract Specification

## Purpose

Defines a script of Wishem: its code file and its sidecar, its handlers, the context that a handler gets, the values that it returns, the check and the load of the scripts of a folder, the generated type of its props, and what a script can reach.

A script is the trusted code of the designer. The permission model of Node.js does not give security against code that is written to attack. The rule of #839 also forbids a network connection. The requirements here do not enforce that part: Node.js 24 has no permission for the network, and on Node.js 25 and later the process that runs the scripts gets `--allow-net`, because it serves the link.

## Requirements

### Requirement: A script is a code file and a sidecar file

A script SHALL be two files in one folder: the code file `<Name>.ts` and the sidecar `<Name>.script.json`. `<Name>` SHALL be the name of the script. A sidecar with no code file of the same name SHALL be an error. A `.ts` file with no sidecar, a file that ends with `.script.gen.ts`, and a file that ends with `.test.ts` SHALL NOT be a script.

#### Scenario: The scripts of the sample product

- **WHEN** the loader reads the folder `scripts/` of the sample product
- **THEN** it gives the scripts `Color` and `Count`, in the order of their names

#### Scenario: A sidecar with no code file

- **WHEN** a folder holds `Flicker.script.json` and no `Flicker.ts`
- **THEN** the load fails with the error `Flicker.script.json: the script has no code file Flicker.ts`

#### Scenario: A helper file

- **WHEN** a folder holds `Count.ts`, `Count.script.json`, `Count.script.gen.ts`, `Count.test.ts`, and `colors.ts`
- **THEN** the loader gives one script, `Count`

### Requirement: The sidecar of a script holds its component type and its prop map

A script sidecar SHALL be a JSON object with the text `componentType` and the prop map `props`, in the form of the prop map of a view sidecar: each name matches `^[A-Za-z][A-Za-z0-9]*$`, and each value is the text of a field ID. A sidecar with no `props` SHALL be an error that tells the person to run the generator. Other keys SHALL be ignored.

#### Scenario: A correct sidecar

- **WHEN** a sidecar holds `{ "componentType": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512", "props": { "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" } }`
- **THEN** the script has that component type and that prop map

#### Scenario: No prop map

- **WHEN** a sidecar `Color.script.json` holds a component type and no `props`
- **THEN** the load fails with the error `Color.script.json: the sidecar has no prop map. Run the generator to write it.`

#### Scenario: A name that is not correct

- **WHEN** the prop map of `Color.script.json` holds the name `max-health`
- **THEN** the load fails with the error `Color.script.json: the entry "props" is not a map from names to field IDs`

### Requirement: A component type has one script or none

Two scripts of one folder SHALL NOT have one component type. The load SHALL fail with an error that names the two sidecars and the component type.

#### Scenario: Two scripts of one type

- **WHEN** `A.script.json` and `B.script.json` have the component type `ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512`
- **THEN** the load fails with the error `A.script.json and B.script.json have the same component type ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512`

### Requirement: The default export of a script holds its handlers

The default export of the code file SHALL be an object. Each key SHALL be the name of an event, and each value SHALL be a function, the handler of that event. The handlers of `time/advance`, `start`, `enable`, `disable`, and `changed` SHALL run. A handler of a different name SHALL be kept and SHALL get no call in a product construct.

#### Scenario: A script with one handler

- **WHEN** the default export of `Count.ts` is `{ 'time/advance': handler }`
- **THEN** the check accepts the script, and the script listens only for `time/advance`

#### Scenario: No default export

- **WHEN** `Count.ts` has no default export
- **THEN** the check fails with the error `Count.ts: the default export is not an object of handlers`

#### Scenario: A value that is not a function

- **WHEN** the default export of `Count.ts` is `{ start: 3 }`
- **THEN** the check fails with the error `Count.ts: the handler "start" is not a function`

#### Scenario: A custom name

- **WHEN** the default export of `Count.ts` is `{ generate: handler }`
- **THEN** the check accepts the script, and no event of a product construct calls `generate`

### Requirement: A handler gets the props of its component and a read-only context

A handler SHALL get two arguments. The first SHALL be the props of its component: one key for each name of the prop map, with the value of the field of that name, or `undefined` when the field has no value. The second SHALL be the context: `event`, `self`, `random`, and the lookups. The props and the context SHALL be frozen.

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

### Requirement: random gives the same values in a replay

`random()` SHALL give numbers from 0 to less than 1. Its sequence SHALL depend only on the sequence number of the input and the ID of the component. A replay and a rewind SHALL give the same values for the same input. Two components in one input SHALL get different sequences. A new input SHALL get a new sequence number, so a `Step` after a `Step back` SHALL give values that can differ from the values of the first run.

#### Scenario: The same input

- **WHEN** two calls of `createRandom(7, 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94')` each give three numbers
- **THEN** the two lists are equal

#### Scenario: A different input

- **WHEN** a test takes the first number for the sequence numbers 7 and 8 of one component
- **THEN** the two numbers differ

#### Scenario: A step after a step back

- **WHEN** a hub applies the tick with the sequence number 7, a rewind returns to the state before it, and a new tick gets the sequence number 8
- **THEN** the handler of the new tick gets the sequence of `createRandom(8, <component>)`, not the sequence of the sequence number 7

### Requirement: The lookups of the context read the model

The context SHALL give `entity(id)`, `component(id)`, `components(entity, componentType)`, and `entitiesWith(componentType)`. They SHALL read the model of the store with the writes of the earlier handlers of the same input. A component SHALL give its props through the prop map of the script of its component type, or no props when that type has no script. The lookups SHALL be in one module of the root entry that does not depend on a renderer.

#### Scenario: A component of a different entity

- **WHEN** a handler calls `component('c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73')`, and the component type `Counter` has the script `Count`
- **THEN** the result is `{ id: 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73', entity: 'e_99969ed3-f499-4dbb-bf6d-958db4542884', componentType: 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d', enabled: true, props: { count: 4 } }`

#### Scenario: The components of one type, in order

- **WHEN** an entity has the `Color` components `a` and then `b`, and a handler calls `components(<entity>, <Color>)`
- **THEN** the result is the list of `a` and then `b`

#### Scenario: The entities with a component type

- **WHEN** two of three entities have a `Counter` component, and a handler calls `entitiesWith(<Counter>)`
- **THEN** the result is the two entities in the model order, each with its ID, its flag `enabled`, and its components (each with its ID, its entity, its component type, its flag `enabled`, and its props)

#### Scenario: An ID that does not exist

- **WHEN** a handler calls `entity('e_00000000-0000-4000-8000-000000000000')`
- **THEN** the result is `undefined`

### Requirement: A handler returns the props that it changes

A handler SHALL return an object of props or `undefined`. Each name SHALL be a name of the prop map. A value SHALL become a `set-field` input of the store for the component of the handler, and `undefined` SHALL become a `clear-field` input. A name with the current value SHALL give no input. A name that the prop map does not hold, or a result that is not an object, SHALL fail the handler.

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

### Requirement: The root entry of the package scripts uses no Node.js API

The root entry of `@thrashplay/wishem-scripts` SHALL use no Node.js API. The test `no-node-types.test.ts` SHALL compile the root entry with no Node.js types. The entry `node` SHALL hold the loader, and the entry `script-types` SHALL hold the generator. The package SHALL be private.

#### Scenario: A source file of the root entry uses a Node.js module or global

- **WHEN** a source file of the root entry imports `node:path` or uses `process`
- **THEN** the test `no-node-types.test.ts` fails

### Requirement: The loader loads the scripts of a folder

`loadScripts(folder)` of the entry `node` SHALL read each sidecar of the folder, import each code file with Node.js, and check each script. A code file SHALL use only TypeScript syntax that Node.js can strip, and SHALL import a type with `import type`. A code file SHALL import a value of a different file of the folder with the extension `.ts` in the path (for example `./colors.ts`). A code file that does not load SHALL fail the load with an error that names the file and `errorText` of the error.

#### Scenario: The sample product

- **WHEN** a test calls `loadScripts` with the folder `scripts/` of the sample product
- **THEN** it gives two checked scripts, `Color` for the component type `Color` and `Count` for the component type `Counter`

#### Scenario: A code file with an error

- **WHEN** `Count.ts` holds a text that is not correct TypeScript
- **THEN** the load fails with an error that starts with `Count.ts: the code file cannot be loaded:`

#### Scenario: A value of a helper file

- **WHEN** `Color.ts` imports `COLORS` from `./colors.ts`, and a test calls `loadScripts` with that folder
- **THEN** the script `Color` loads and gives the colors of `colors.ts`

#### Scenario: A helper file with a .js path

- **WHEN** `Color.ts` imports `COLORS` from `./colors.js`, and the folder holds `colors.ts` and no `colors.js`
- **THEN** the load fails with an error that starts with `Color.ts: the code file cannot be loaded:`

#### Scenario: A code file that fails with a code

- **WHEN** `Count.ts` throws an error with the code `ERR_ACCESS_DENIED` and the message `Access to this API has been restricted.` when it loads
- **THEN** the load fails with the error `Count.ts: the code file cannot be loaded: ERR_ACCESS_DENIED: Access to this API has been restricted.`

#### Scenario: A folder that does not exist

- **WHEN** a test calls `loadScripts('./missing')`
- **THEN** the load fails with an error that names the folder

### Requirement: The generator writes a type of the props of each script

`generateScriptTypes` of the entry `script-types` SHALL write `<Name>.script.gen.ts` for each script sidecar of a folder whose component type has a definition. The file SHALL export the interface `Props`, with one member for each name of the prop map whose field the definition has, in the order of the map, and the type `Handlers` (`Script<Props>`). The header SHALL name the command that the caller gives.

#### Scenario: The type of the color

- **WHEN** the generator runs for `Color.script.json` of the sample product
- **THEN** `Color.script.gen.ts` exports `Props` with the member `readonly color: string | undefined`, and `Handlers`

#### Scenario: A reference field

- **WHEN** the prop map names a field of the type `reference`, and a field of the type `reference-list`
- **THEN** their members have the types `string | undefined` and `readonly string[] | undefined`

#### Scenario: A generated file with no sidecar

- **WHEN** the folder holds `Old.script.gen.ts` and no `Old.script.json`
- **THEN** the generator removes `Old.script.gen.ts`

#### Scenario: The check

- **WHEN** the caller gives `check: true`, and `Color.script.gen.ts` is not current
- **THEN** the generator changes no file, and the result gives `Color.script.gen.ts` with the status `not-current`

### Requirement: The generator writes the prop map of a new script sidecar

When a script sidecar has no `props` and its component type has a definition, the generator SHALL write the prop map from the labels of the fields, with the rule of the view sidecars, and SHALL keep the other keys of the sidecar. It SHALL NOT change a prop map that exists. A label that gives no usable name SHALL be an error, and the generator SHALL write no map for that sidecar.

#### Scenario: A new sidecar

- **WHEN** `Count.script.json` holds only the component type `Counter`, and the generator runs
- **THEN** the sidecar holds the prop map `{ "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" }`, and the result gives it with the status `changed` and the added prop `count`

#### Scenario: A new label

- **WHEN** the label of the field `count` changes to `Total`, and the generator runs
- **THEN** the prop map of `Count.script.json` does not change, and `Props` of `Count.script.gen.ts` still has the member `count`

### Requirement: The generate script of the workbench writes the types of the scripts of a folder

The `generate` script of `@thrashplay/wishem-workbench-app` SHALL have the option `--scripts <folder>`. With it, the script SHALL run the generator of the script types on that folder, with the definitions of `--model`, and SHALL print the lines of the result in the form of the lines of the view types. With `--scripts` and no `--views`, the script SHALL write no view type.

#### Scenario: The scripts of the sample product

- **WHEN** a person runs `pnpm --filter @thrashplay/wishem-workbench-app generate --model nodejs/wishem/sample-product/model --scripts nodejs/wishem/sample-product/scripts` from the root of the repository, and each file is current
- **THEN** the command changes no file, prints that the generated files of 2 scripts are current, and stops with exit code 0

#### Scenario: A script type that is not current with the check

- **WHEN** a person runs the command with `--check`, and `Count.script.gen.ts` is not current
- **THEN** the command prints `wishem: Count.script.gen.ts is not current` and stops with exit code 1

### Requirement: A script reaches no file, no process, and no secret

Each process that loads product scripts SHALL run with `--permission` of Node.js, read access only to the folders of its code and of the scripts, no write access, and no permission for child processes, worker threads, native addons, or WASI. Its environment SHALL hold no variable of the process that started it. A script that reads a file outside these folders, writes a file, starts a child process or a worker thread, or reads an inherited variable SHALL get an error or no value.

#### Scenario: A script reads a file

- **WHEN** the handler of `start` of a script reads a file in a temporary folder outside the folders of the code and of the scripts
- **THEN** the read throws an error with the code `ERR_ACCESS_DENIED`, and the handler fails

#### Scenario: A script writes a file

- **WHEN** the handler of `start` of a script writes a file in the folder of the scripts
- **THEN** the write throws an error with the code `ERR_ACCESS_DENIED`, and no file is written

#### Scenario: A script starts a child process

- **WHEN** the handler of `start` of a script calls `spawnSync` of `node:child_process`
- **THEN** the call throws an error with the code `ERR_ACCESS_DENIED`, and no process starts

#### Scenario: A script starts a worker thread

- **WHEN** the handler of `start` of a script calls `new Worker(...)` of `node:worker_threads`
- **THEN** the call throws an error with the code `ERR_ACCESS_DENIED`, and the handler fails

#### Scenario: A script reads an inherited secret

- **WHEN** the process that starts the workbench has the environment variable `WISHEM_TEST_SECRET`, and the handler of `start` of a script writes `process.env.WISHEM_TEST_SECRET ?? 'none'` into a text field
- **THEN** the field holds `none`

### Requirement: The text of an error holds its code

`errorText(error)` of the root entry SHALL give `<code>: <message>` when the error has a `code` of the type string, `<message>` for a different `Error`, and `String(error)` for a value that is not an `Error`. The text of a fault and of an error of the load SHALL be `errorText` of the error.

#### Scenario: An error with a code

- **WHEN** a handler throws an error with the code `ERR_ACCESS_DENIED` and the message `Access to this API has been restricted. Use --allow-fs-read to manage permissions.`
- **THEN** the text is `ERR_ACCESS_DENIED: Access to this API has been restricted. Use --allow-fs-read to manage permissions.`

#### Scenario: An error with no code

- **WHEN** a handler throws `Error('boom')`
- **THEN** the text is `boom`

#### Scenario: A value that is not an error

- **WHEN** a handler throws the text `oops`
- **THEN** the text is `oops`
