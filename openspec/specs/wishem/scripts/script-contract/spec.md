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

### Requirement: A component type has one script or none

Two scripts of one folder SHALL NOT have one component type. The load SHALL fail with an error that names the two sidecars and the component type.

#### Scenario: Two scripts of one type

- **WHEN** `A.script.json` and `B.script.json` have the component type `ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512`
- **THEN** the load fails with the error `A.script.json and B.script.json have the same component type ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512`

### Requirement: The default export of a script holds its handlers

The default export of the code file SHALL be an object. Each key SHALL be the name of an event, and each value SHALL be a function, the handler of that event. The handlers of `time/advance`, `start`, `enable`, `disable`, `changed`, and `reload` SHALL run for the events of the same name. A handler of a custom name SHALL run for the input `update/send` with that name. A custom name SHALL have the form of "A custom name has a fixed form".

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
- **THEN** the check accepts the script, and an input `update/send` with the name `generate` for a component of its type runs the handler with the event `{ type: 'generate' }`

#### Scenario: A handler of reload

- **WHEN** the default export of `Count.ts` is `{ reload: handler }`
- **THEN** the check accepts the script, the script listens for `reload`, and the handler gets the event `{ type: 'reload' }`

#### Scenario: A custom name that is not correct

- **WHEN** the default export of `Count.ts` is `{ Reset_Title: handler }`
- **THEN** the check fails with the error `Count.ts: the handler name "Reset_Title" is not correct. A custom name has lowercase letters, digits, and hyphens.`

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
- **THEN** the handler fails with the message `The prop "colour" is not in the prop map.`

#### Scenario: A name that only Object.prototype holds

- **WHEN** the handler of `Color` returns `{ constructor: 1 }` or `{ toString: undefined }`
- **THEN** the handler fails: only an own name that the prop map holds is a valid name

#### Scenario: A result that is not an object of props

- **WHEN** the handler of `Color` returns an array, a `Map`, a `Date`, an `Error`, a `RegExp`, or a function
- **THEN** the handler fails with the message `The handler gives no object.`

#### Scenario: A class instance with own props

- **WHEN** the handler of `Color` returns an instance of a class with the own prop `color`
- **THEN** the handler gives the props of the instance, as for a literal object

#### Scenario: The own props and a write through a reference

- **WHEN** the handler of `Generator` returns `{ prompt: 'a', through: { target: { image: 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' } } }`
- **THEN** the store gets the `set-field` of `prompt` for the component of the handler, and then the `set-field` of the field `image` of the target

### Requirement: The built-in tag of a result tells if it is an object

A result of a handler SHALL be an object when the built-in `Object.prototype.toString` gives `[object Object]`. An object with another `Symbol.toStringTag`, such as a module namespace, SHALL fail the handler. A `Map` with the tag `Object` is accepted.

#### Scenario: A result with another toStringTag

- **WHEN** the handler of `Color` returns a module namespace object, or an object with `Symbol.toStringTag` set to `Color`
- **THEN** the handler fails with the message `The handler gives no object.`

### Requirement: A handler is synchronous

A result of a handler with a function `then` SHALL fail the handler with the message `The handler gives a promise.` In a process with `handleScriptErrors`, a later rejection of that promise SHALL NOT end the process. A process without it can still end for a `Proxy` with a `getPrototypeOf` or `defineProperty` trap, a promise with a `constructor` that cannot be replaced, or a promise with a null prototype.

#### Scenario: A promise

- **WHEN** a handler of `time/advance` is `async` and returns `{ count: 1 }`
- **THEN** the handler fails with the message `The handler gives a promise.`, and the store gets no input from that handler

#### Scenario: An async task

- **WHEN** the handler of `generate` is `task(async () => ({ count: 1 }))`, so the update subsystem never calls it
- **THEN** no handler fails, and the task result writes `count` `1`

### Requirement: An asynchronous error of a script does not end the process

An asynchronous error of script code SHALL NOT end a process that runs scripts, except as the next requirement says. It SHALL give no fault, no input, and no state change. The process SHALL print `the script <name> has an asynchronous error: <message>` once for each script and load. The message SHALL be one line of at most 500 characters, and `...` SHALL follow a cut message. An error of no script SHALL end the process with exit code 1 and its text on the standard error.

#### Scenario: A floating async function

- **WHEN** a handler starts an `async` function that throws, and returns `{ count: 1 }`
- **THEN** the store gets the `set-field` of `count`, the process prints one line with the name of the script and the message, and the process runs on

#### Scenario: A socket with no listener of the event error

- **WHEN** a handler opens a socket to a port with no server, and adds no listener of the event `error`
- **THEN** the process prints one line with the name of the script, the handler gives no fault, and the process runs on

#### Scenario: A timer of the top-level code

- **WHEN** the top-level code of a script file starts a timer whose callback throws
- **THEN** the process prints one line with the name of the script, and the process runs on

#### Scenario: The top-level code and a handler of one load

- **WHEN** the top-level code of a script file and a handler of the same load each start an asynchronous error
- **THEN** the process prints one line for that script, and a new load of the file gives a new line

#### Scenario: A file that two scripts import

- **WHEN** two scripts import one file whose top-level code starts a timer that throws
- **THEN** the process prints one line with the name of the script that the loader runs first, in the order of the names

#### Scenario: A read of the code of a script

- **WHEN** a getter of the default export of a script, or the text of the error of a failed import, starts a rejection that nobody handles
- **THEN** the process prints one line with the name of the script, and the process runs on

#### Scenario: A message that is not a string

- **WHEN** a script rejects with an error whose `message` is a `Symbol`, or whose text contains line breaks
- **THEN** the process prints one line, and the process runs on

#### Scenario: An error of our own code

- **WHEN** code of the process that no script started rejects a promise that nobody handles
- **THEN** the process ends with exit code 1 and the text of the error on the standard error

### Requirement: Errors that the scope does not cover

The scope SHALL cover script code, but it MAY miss code that attacks the process (issue #911: it removes the listeners, calls `process.exit`, or replaces `console.error` or `process.send`), a callback of a `FinalizationRegistry`, a rejection of `WebAssembly.compile` or `WebAssembly.instantiate`, a listener on `process` that the process calls with no scope, a list value of a result that has code, and an error of a Wishem class that a script imports. A missed error MAY end the process.

#### Scenario: A rejection of WebAssembly compile

- **WHEN** script code starts `WebAssembly.compile` with bytes that are not a module
- **THEN** the process ends with exit code 1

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

### Requirement: The load of a folder gives a digest of each script and of the set

The loader SHALL give the checked scripts, one digest for each script, and one digest for the set. A digest SHALL change when the code file, the sidecar, or a helper file of the folder changes.

#### Scenario: The same files

- **WHEN** a test loads the scripts of one folder two times, and no file changed between the two loads
- **THEN** the two digests of each script and the two digests of the set are equal

#### Scenario: A changed code file

- **WHEN** a test loads a folder with `Count` and `Color`, changes `Count.ts`, and loads the folder again
- **THEN** the digest of `Count` changes, the digest of `Color` does not change, and the digest of the set changes

#### Scenario: A changed helper file

- **WHEN** a folder holds `Count`, `Color`, and the helper file `colors.ts`, and a test changes `colors.ts` and loads the folder again
- **THEN** the digests of `Count` and of `Color` change

### Requirement: The digests follow the files of the folder

A helper file SHALL be a regular file of the folder with a code file name of `wishem/core/code` that is not a code file or a sidecar of a script. Each other file (a generated file, a test file, a swap or backup file of an editor) and a file in a sub-folder SHALL NOT change a digest, and the watch SHALL NOT report it. The reader of digests SHALL hash the files and import nothing.

#### Scenario: A changed generated file

- **WHEN** a test changes `Count.script.gen.ts` and loads the folder again
- **THEN** no digest changes

#### Scenario: A changed file in a sub-folder

- **WHEN** a test changes a file in a sub-folder of the folder and reads the digests again
- **THEN** no digest changes

#### Scenario: Reading the digests

- **WHEN** a test reads the digests of a folder that holds a code file with a top-level error
- **THEN** the read gives the digests and does not fail, and it imports no file

#### Scenario: A swap file or a backup file of an editor

- **WHEN** a test adds `Count.ts~`, `.Count.ts.swp`, `4913`, and `notes.md` to the folder, and reads the digests again
- **THEN** no digest changes, and the watch reports no change

#### Scenario: A sidecar with a name that is not a code file name

- **WHEN** a folder holds `.Count.script.json`
- **THEN** the loader loads no script from it

### Requirement: Each load runs the code of the files at the time of the load

Each load of a folder SHALL import each code file of the folder again, and each helper file that a code file imports from the folder, with an import address that no earlier load of the process used. Thus the scripts of a load run the content of the files at the time of the load, and a load SHALL NOT give a module or an error of an earlier load, also an earlier load that failed. The scripts of an earlier load SHALL keep their code.

#### Scenario: A changed code file

- **WHEN** a test loads a folder, changes the handler of `Count` to add `10`, and loads the folder again
- **THEN** the handler of `Count` of the second load adds `10`, and the handler of the first load still adds `1`

#### Scenario: A changed helper file

- **WHEN** `Color.ts` imports `COLORS` from `./colors.ts`, a test loads the folder, changes the first color in `colors.ts` from `#1d4ed8` to `#000000`, and loads the folder again
- **THEN** the script `Color` of the second load gives `#000000` as its first color, and the script of the first load gives `#1d4ed8`

#### Scenario: Under the permission model

- **WHEN** a process with `--permission` and read access to the folder of the scripts and to the packages of the loader loads a folder, and then loads it again after a change of a helper file
- **THEN** both loads succeed, and the script of the second load gives the new value of the helper file

#### Scenario: A load after a failed load

- **WHEN** a test loads a folder whose `Count.ts` has an error of syntax, the load fails, the test corrects `Count.ts`, and loads the folder again
- **THEN** the second load succeeds and runs the corrected code

#### Scenario: A load of the same content

- **WHEN** a test loads a folder, loads it again with no change, changes `Count.ts`, and loads it a third time
- **THEN** the third load runs the changed code

### Requirement: The watch of a folder of scripts reports each change of a file of a script

The watch of a folder SHALL report a change after a file of a script changes, is added, or is removed: a code file, a sidecar, or a helper file. It SHALL report one change for the files of a burst, after a quiet time. A change of a generated file or a test file only SHALL NOT be reported. The watch SHALL report an error when it cannot watch the folder.

#### Scenario: A changed code file

- **WHEN** a test watches a folder and writes `Count.ts`
- **THEN** the watch reports one change that names `Count.ts`

#### Scenario: A generated file and then a code file

- **WHEN** a test watches a folder, writes `Count.script.gen.ts`, and then writes `Count.ts`
- **THEN** the first change that the watch reports names `Count.ts` and does not name `Count.script.gen.ts`

#### Scenario: A folder that is removed

- **WHEN** a test watches a folder and removes the folder
- **THEN** the watch reports an error that names the folder

### Requirement: A reloaded script reaches no file, no process, and no secret

A script that a product construct process loads again while it runs SHALL run in the same process as the scripts of its start, under the same permission model and with the same environment. The reload SHALL add no `--allow-*` flag and no variable. Each scenario of "A script reaches no file, no process, and no secret" SHALL also be true for the code of a reload.

#### Scenario: A reloaded handler reads a file

- **WHEN** a product construct runs, and a person changes a script so that its handler of `reload` reads a file in a temporary folder outside the folders of the code and of the scripts
- **THEN** the read throws an error with the code `ERR_ACCESS_DENIED`, and the part `update` holds a fault of the event `reload`

#### Scenario: A reloaded code file reads a file when it loads

- **WHEN** a product construct runs, and a person changes a code file so that its top level reads that file
- **THEN** the reload fails with a message that names the code file and holds `ERR_ACCESS_DENIED`, and the earlier code runs

#### Scenario: A reloaded handler reads an inherited secret

- **WHEN** the process that starts the workbench has the environment variable `WISHEM_TEST_SECRET`, and a person changes a script so that its handler of `reload` writes `process.env.WISHEM_TEST_SECRET ?? 'none'` into a text field
- **THEN** the field holds `none`

#### Scenario: The flags after a reload

- **WHEN** a product construct process loads its scripts again
- **THEN** `process.execArgv` of the process is the same as at its start, and `process.permission.has('child')`, `process.permission.has('worker')`, and `process.permission.has('fs.write')` are `false`

### Requirement: A custom name has a fixed form

A custom name SHALL start with a lowercase letter, and SHALL have lowercase letters and digits with single hyphens between them (for example `generate` and `reset-title`). A custom name SHALL NOT be the name of an event: `time/advance`, `start`, `enable`, `disable`, `changed`, or `reload`. `isCustomEventName(name)` of `@thrashplay/wishem-scripts` SHALL give `true` for a name of this form that is not an event, and `false` for each other text.

#### Scenario: Correct names

- **WHEN** `isCustomEventName` gets `generate`, `reset-title`, and `step-2`
- **THEN** it gives `true` for each one

#### Scenario: Names that are not correct

- **WHEN** `isCustomEventName` gets `Reset`, `reset_title`, `-reset`, `reset-`, `2fast`, an empty text, and `time/advance`
- **THEN** it gives `false` for each one

#### Scenario: An event name

- **WHEN** `isCustomEventName` gets `start` or `reload`
- **THEN** it gives `false`

### Requirement: The context gives the entry of the bytes of a hash

The context of a handler SHALL give the lookup `bytes(hash)`. It SHALL give the frozen entry of the hash from the byte index of the product construct or of the workbench construct: `mediaType`, `size`, and, for bytes with a known picture size, `width` and `height`. It SHALL give no value when the byte index has no entry for the hash, or when the construct has no byte index. The lookup SHALL read the part of the byte index of the same input.

#### Scenario: The size of an image

- **WHEN** the byte index `bytes` of a product construct holds `H1` with `width` `2` and `height` `2`, and a handler of `start` calls `context.bytes(H1)`
- **THEN** the result is `{ mediaType: 'image/png', size: 75, width: 2, height: 2 }`, and it is frozen

#### Scenario: A hash with no entry

- **WHEN** a handler calls `context.bytes` with a hash that the byte index does not hold
- **THEN** the result is `undefined`

#### Scenario: A product construct with no byte index

- **WHEN** the product construct has no byte index, and a handler calls `context.bytes(H1)`
- **THEN** the result is `undefined`

#### Scenario: An entry that the same input added

- **WHEN** an input adds the entry of `H2` to the byte index, and a tick after it runs a handler that calls `context.bytes(H2)`
- **THEN** the result is the entry of `H2`

### Requirement: The type of a component field in a script is a string

The generated interface `Props` of a script SHALL give a member of a `component` field the type `string | undefined`. A handler SHALL get the value of the field as it is: the ID of the component, or no value.

#### Scenario: A script with a component field

- **WHEN** the generator runs for a script sidecar whose prop map names a field of the type `component`
- **THEN** the member of that name in `Props` is `readonly <name>: string | undefined`

#### Scenario: The value in a handler

- **WHEN** a handler runs for a component whose `component` field holds `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`
- **THEN** the prop of the field is the string `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`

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

### Requirement: The digests of texts equal the digests of a folder

The package `scripts` SHALL give the digests of a map from file names to texts, and of the scripts of a code part. They SHALL be equal to the digests of a folder with the same code files.

#### Scenario: The sample scripts

- **WHEN** a test reads the digests of a folder with scripts, sidecars, a helper file, and a generated file, and of the code part of the same folder
- **THEN** the digest of each script and the digest of the set are equal

#### Scenario: A changed text

- **WHEN** the text of one code file of the part changes
- **THEN** the digest of its script and of the set change, and the digest of a different script does not

### Requirement: A file of a script that is not state fails the load

The loader and the reader of digests SHALL read each code file, sidecar, and helper file by the rule of `wishem/host-nodejs/code-storage`: a regular file, no more than `CODE_LIMITS.fileBytes` bytes, UTF-8 text with no U+0000. When a file does not follow the rule, the load SHALL fail with a line that names the file, and no script of the folder SHALL run.

#### Scenario: A code file or a helper that is not state

- **WHEN** a test makes a code file or a helper file a symbolic link, or a file above the limit, and loads the folder
- **THEN** the load fails with a line that names that file

### Requirement: A load error gives the folder of the failed package

When a code file does not load, the `ScriptError` of the loader SHALL have `packageFolder`: the folder of the first package in the stack frames of the error (else in its message), else `undefined`. The message SHALL not change. A value that throws when the loader reads it SHALL give `undefined`.

#### Scenario: A package that throws at the load

- **WHEN** a product script imports a package whose code file runs `throw new Error('needs a browser window')` when it loads
- **THEN** the message of the `ScriptError` is `Count.ts: the code file cannot be loaded: needs a browser window`, and the real path of `packageFolder` is the real folder of the package in `node_modules/.pnpm`

#### Scenario: A package that Node.js cannot resolve

- **WHEN** a product script imports a package whose `package.json` has only the export condition `browser`
- **THEN** the real path of `packageFolder` is the real folder of the package in `node_modules/.pnpm`

#### Scenario: An error of the script itself

- **WHEN** `Count.ts` throws `Error('boom')` when it loads, and it imports no package
- **THEN** `packageFolder` is `undefined`

### Requirement: Only a package of the project side counts

A path SHALL name the failed package only when the real path of its package folder is below the real project root and in the package folders of the side of the scripts (`sidePackageFolders`). A path of Wishem itself SHALL not count.

#### Scenario: A loader of Wishem in the stack

- **WHEN** `Count.ts` throws `Error('boom')` when it loads, and the stack holds the frame of the script and a frame `/x/node_modules/@thrashplay/wishem-scripts/dist/read-sources.js`, in either order
- **THEN** `packageFolder` is `undefined`

### Requirement: The folder of a package of a path

`packageFolderOf(path)` of the entry `node` SHALL give the part of a path up to the segment after the last `node_modules` segment, or up to two segments when that segment starts with `@`. A `file://` URL SHALL give a path of the file system. A path with no `node_modules` segment SHALL give `undefined`.

#### Scenario: A path in the virtual store

- **WHEN** a test calls `packageFolderOf` with `/p/node_modules/.pnpm/@s+n@1.0.0/node_modules/@s/n/lib/a.js`
- **THEN** the result is `/p/node_modules/.pnpm/@s+n@1.0.0/node_modules/@s/n`

#### Scenario: A path of a script

- **WHEN** a test calls `packageFolderOf` with `/p/product/scripts/Count.ts`
- **THEN** the result is `undefined`

### Requirement: A script sidecar can hold a stored wish

A script sidecar SHALL be able to hold the key `wish`, an object with `text` (a text of 1 to 20000 characters) and `by` (`designer` or `agent`). The stored wish SHALL belong to the component type of the sidecar. The load of a script SHALL ignore the key. A read of the stored wish SHALL give no stored wish and a problem text when the value is not correct.

#### Scenario: A sidecar with a stored wish

- **WHEN** `Color.script.json` holds `"wish": { "text": "Flicker between warm colors, two times a second.", "by": "designer" }`
- **THEN** the read gives that text and `designer`, and the load of the scripts gives the script `Color` with the same handlers as with no key `wish`

#### Scenario: A stored wish that is not correct

- **WHEN** `Color.script.json` holds `"wish": { "text": "", "by": "someone" }`
- **THEN** the read gives no stored wish and the problem `The stored wish of Color.script.json is not correct.`, and the load of the scripts does not fail

#### Scenario: A sidecar with no stored wish

- **WHEN** `Count.script.json` has no key `wish`
- **THEN** the read gives no stored wish and no problem

### Requirement: A script sidecar can hold the code mark of a wish

A script sidecar SHALL be able to hold the key `wishCode`: the mark of the stored wish text and the code text that a wish wrote last. The code mark of a text SHALL be `fnv1a64-` and 16 hexadecimal digits in lowercase, from the 64-bit FNV-1a hash of the UTF-8 bytes of the text. The same text SHALL give the same mark in Node.js and in a web browser. The load of a script SHALL ignore the key.

#### Scenario: The mark of a text

- **WHEN** a program takes the code mark of the empty text
- **THEN** the mark is `fnv1a64-cbf29ce484222325`

#### Scenario: A changed text

- **WHEN** a program takes the code mark of `Color.ts` of the sample product, and of the same text with one more space
- **THEN** the two marks are different

### Requirement: The root entry of the scripts package gives the stored wish and the code mark

The root entry of `@thrashplay/wishem-scripts` SHALL give the read of a stored wish, the code mark, the mark of a stored wish and a code text, and the limit of 20000 characters of the text of a stored wish, with no Node.js API.

#### Scenario: The page reads a stored wish

- **WHEN** the browser application of the workbench imports the read of a stored wish and the marks from the root entry
- **THEN** the build of the page has no Node.js module

### Requirement: The sample product holds a stored wish for Color

`Color.script.json` of the sample product SHALL hold a stored wish with `by: "designer"` and the `wishCode` that is the mark of that wish and the text of `Color.ts`.

#### Scenario: The mark of the sample agrees

- **WHEN** a test takes the mark of the stored wish of `Color.script.json` and the text of `Color.ts` of the sample product
- **THEN** the mark is the `wishCode` of the sidecar, and the load of the scripts gives the same handlers as before

### Requirement: The mark of a stored wish and its code

The mark of a stored wish and a code text SHALL be the code mark of the wish text (empty with no stored wish), U+0000, and the code text.

#### Scenario: The mark of a stored wish and a code text

- **WHEN** a program takes the mark of the wish text `a` and the code text `b`, and the mark of no wish and the empty code text
- **THEN** the first mark is `fnv1a64-e5d29919042666b2`, and the second is `fnv1a64-af63bd4c8601b7df`

#### Scenario: A changed wish text

- **WHEN** a program takes the mark of the same code text with two different wish texts
- **THEN** the two marks are different

### Requirement: The type of an asset-list field in a script is a list of strings

The generated interface `Props` of a script SHALL give a member of an `asset-list` field the type `readonly string[] | undefined`. A member of a requirement item of the type `asset-list` in `Refs` SHALL have the same type. A handler SHALL get the value of the field as it is: the list of asset IDs in its order, or no value.

#### Scenario: A script with an asset-list field

- **WHEN** the generator runs for a script sidecar whose prop map names the field `outputs` of the type `asset-list`
- **THEN** the member is `readonly outputs: readonly string[] | undefined`

#### Scenario: A requirement item of the type asset-list

- **WHEN** the prop map names a `component` field with `requires: [{ "name": "outputs", "type": "asset-list" }]`
- **THEN** the member of that field in `Refs` is `{ readonly outputs: readonly string[] | undefined }`

#### Scenario: The value in a handler

- **WHEN** a handler runs for a component whose `asset-list` field holds the IDs of two assets
- **THEN** the prop of the field is the list of the two IDs in their order

### Requirement: The type of an image-list field in a script is a list of items

The generated interface `Props` of a script SHALL give a member of an `image-list` field the type of a read-only list of items, or `undefined`. The item type SHALL be written in the generated file: `{ readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }`. A member of a requirement item of the type `image-list` in `Refs` SHALL have the same type. The generated file SHALL import no new module for it.

#### Scenario: A script with an image-list field

- **WHEN** the generator runs for a script sidecar whose prop map names the field `images` of the type `image-list`
- **THEN** the member `images` has the list type of the items or `undefined`, and the generated file imports only `Script` from `@thrashplay/wishem-scripts`

#### Scenario: A requirement item of the type image-list

- **WHEN** the prop map names a `component` field `target` with `requires: [{ "name": "images", "type": "image-list" }]`
- **THEN** the member `target` in `Refs` has the member `images` with the list type of the items or `undefined`

#### Scenario: A handler that writes a string for a list

- **WHEN** a handler of a component type with the `image-list` prop `images` returns `{ images: 'H1' }`
- **THEN** the type check of the script fails

### Requirement: A handler gets a list of images as it is

A handler SHALL get the value of an `image-list` field, and `ref` SHALL give the value of an `image-list` field of a target, as the list of items in its order, or no value. The list and each item SHALL be frozen. A handler SHALL NOT be able to change an item of the store.

#### Scenario: The value in a handler

- **WHEN** a handler runs in the script process of the workbench for a component whose `images` holds two items, and the state comes from an IPC message
- **THEN** the prop `images` is the list of the two items in their order, and an assignment to `images[0].notes.x` fails in strict mode

#### Scenario: The list of a target

- **WHEN** `target` refers to a component whose `images` holds one item, and a handler calls `ref('target')`
- **THEN** the result holds `images` with that one item, and the result, the list, and the item are frozen

### Requirement: A write through a reference replaces a list of images

A write through a reference to an `image-list` field SHALL be one `set-field` with the whole written list. After the write, the list of the target SHALL be the written list, with no item of the earlier list that the written list does not hold. A written list that is equal to the list of the target SHALL give no write.

#### Scenario: A shorter list

- **WHEN** `images` of the target holds `[A, B]`, and a handler returns `{ through: { target: { images: [C] } } }`
- **THEN** the store of the target gets one `set-field` with `[C]`, and `images` of the target is `[C]`

#### Scenario: An empty list

- **WHEN** `images` of the target holds `[A]`, and a handler writes `[]` through `target`
- **THEN** `images` of the target is `[]`, and it is different from no value

#### Scenario: The same list

- **WHEN** `images` of the target holds `[A]`, and a handler writes a list that is equal to `[A]` through `target`
- **THEN** no write comes from that handler

#### Scenario: An item that is not correct

- **WHEN** a handler writes `[{ "image": "H1" }]` (no `notes`) through `target`
- **THEN** the store of the target refuses the write with a problem that names the index `0` and `notes`

### Requirement: A write of a list into one image is not valid

A write through a reference SHALL NOT be valid when its requirement item has the type `image-list` and the field of the target with that name has a different type. It SHALL NOT be valid when its requirement item has the type `bytes` and the field of the target with that name has the type `image-list`.

#### Scenario: A list into the image of an asset

- **WHEN** `target` requires `[{ "name": "images", "type": "image-list" }]`, it names the `Image` component `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a` whose field `images` has the type `bytes`, and a handler writes through `target`
- **THEN** the error has the message `The reference "target" is not valid: the component c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a of the type "Image" has no field "images" of the type "image-list".`

#### Scenario: One image into a list

- **WHEN** `target` requires `[{ "name": "image", "type": "bytes", "accept": "image/*" }]`, it names the `Step` component `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a` whose field `image` has the type `image-list`, and a handler writes through `target`
- **THEN** the error has the message `The reference "target" is not valid: the component c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a of the type "Step" has no field "image" of the type "bytes" that accepts "image/*".`

### Requirement: A script sidecar can declare its secrets

A script sidecar SHALL be able to hold the key `secrets`: a list of 1 to 16 secret names, each name one time. A sidecar with no `secrets` SHALL declare no secret. The loaded script SHALL give the declared names in the order of the sidecar. A sidecar whose `secrets` breaks a rule SHALL fail the load with an error that names the sidecar file.

#### Scenario: A declared secret

- **WHEN** `Generator.script.json` holds `"secrets": ["retro-diffusion"]`
- **THEN** the load succeeds, and the script `Generator` declares the secret `retro-diffusion`

#### Scenario: No key secrets

- **WHEN** `Color.script.json` of the sample product has no key `secrets`
- **THEN** the script `Color` declares no secret

#### Scenario: Not a list

- **WHEN** `Generator.script.json` holds `"secrets": "retro-diffusion"`
- **THEN** the load fails with the error `Generator.script.json: the entry "secrets" is not a list of 1 to 16 secret names`

#### Scenario: A name two times

- **WHEN** `Generator.script.json` holds `"secrets": ["retro-diffusion", "retro-diffusion"]`
- **THEN** the load fails with the error `Generator.script.json: the secret "retro-diffusion" is in the list two times`

### Requirement: A secret name has a fixed form

A secret name SHALL match `^[a-z0-9][a-z0-9-]{0,63}$`: 1 to 64 characters, each a lowercase letter, a digit, or `-`, with no `-` first. The root entry of `@thrashplay/wishem-core` SHALL give the check of a name with no Node.js API. The script sidecar, the secret store, and the routes of the workbench SHALL use the same rule and the same problem text.

#### Scenario: A name that is not correct

- **WHEN** `Generator.script.json` holds `"secrets": ["Retro_Diffusion"]`
- **THEN** the load fails with the error `Generator.script.json: the secret name "Retro_Diffusion" is not correct. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.`

#### Scenario: A name that is not text

- **WHEN** `Generator.script.json` holds `"secrets": [7]`
- **THEN** the load fails with the error `Generator.script.json: a secret name is text. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.`

#### Scenario: A correct name

- **WHEN** the check gets `fake-image`
- **THEN** it gives no problem

### Requirement: A problem text of a secret name

The text for a name that is not a string SHALL be `A secret name is text. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.` and SHALL NOT hold the entry. The error of a sidecar SHALL have the prefix `<file>: ` and a lowercase first letter.

#### Scenario: The text of the core

- **WHEN** the check of a name gets the number `7`
- **THEN** it gives `A secret name is text. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.`

### Requirement: The generator writes the type of the declared secrets

For a sidecar that declares secrets, the generated file SHALL also export the type `Secrets`: the union of the declared names as string literal types, in the order of the sidecar, and `Handlers` SHALL pass `Secrets` to `Script`. For a sidecar with no secrets, the generated file SHALL be the same text as before this change, so a check of a current file stays current.

#### Scenario: Two secrets

- **WHEN** the generator runs for a sidecar with `"secrets": ["fake-image", "retro-diffusion"]`
- **THEN** the generated file exports `export type Secrets = 'fake-image' | 'retro-diffusion'`

#### Scenario: A new sidecar with secrets and no props

- **WHEN** `Generator.script.json` holds a component type and `"secrets": ["fake-image"]` and no `props`, and the generator runs
- **THEN** the generated file exports `Secrets` with `fake-image`, and the sidecar of a bad name gives the error of the load

#### Scenario: No secret

- **WHEN** the generator runs with `check: true` for `Count.script.json` of the sample product
- **THEN** the result gives no file with the status `not-current`, and `Count.script.gen.ts` exports no `Secrets`

#### Scenario: Handlers gives the secrets to a task

- **WHEN** the sidecar declares `"secrets": ["fake-image"]`, and a script `satisfies Handlers<'generate'>` with `generate: task(async (props, context) => ...)`
- **THEN** the generated file holds `export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs, Secrets>`, `context.secrets['fake-image']` has the type `string`, and `context.secrets['other']` is a type error

### Requirement: A write of a sidecar keeps its secrets

The generator SHALL keep the key `secrets` of a sidecar that it writes again, with its names in their order. The tool `writeScript` of the agent SHALL keep it in the same way when its argument gives no `secrets`, and SHALL write the `secrets` of its argument when the argument gives them.

#### Scenario: The agent writes a script

- **WHEN** `Generator.script.json` holds `"secrets": ["fake-image"]`, and the agent writes new code for `Generator` with `writeScript` and no `secrets` in its argument
- **THEN** the written sidecar still holds `"secrets": ["fake-image"]`

#### Scenario: The agent declares the secrets

- **WHEN** `Generator.script.json` holds `"secrets": ["fake-image"]`, and the agent writes `Generator` with `sidecar.secrets` set to `["retro-diffusion"]`
- **THEN** the written sidecar holds `"secrets": ["retro-diffusion"]`

### Requirement: task marks a handler as a task

`task(handler, options?)` of the root entry of `@thrashplay/wishem-scripts` SHALL give a handler that the check of a script accepts for each event name and each custom name, and that `isTask` finds. `taskNames(script)` SHALL give the names of the task handlers of a loaded script. The option `timeLimit` SHALL be an integer number of seconds from 1 to 3600, and the default SHALL be 120. A different `timeLimit` SHALL throw a `TypeError` when the code file loads.

#### Scenario: A task of a custom name

- **WHEN** the default export of `Generator.ts` is `{ generate: task(async () => undefined) }`
- **THEN** the check accepts the script, and `taskNames` of the loaded script gives `['generate']`

#### Scenario: A time limit that is not correct

- **WHEN** a code file calls `task(handler, { timeLimit: 0 })`
- **THEN** the load fails with an error that holds `The time limit of a task is an integer from 1 to 3600 seconds.`

#### Scenario: Two copies of the package

- **WHEN** a handler is marked with `task` of a bundled copy of the root entry, and the loader checks it with `isTask` of a different copy
- **THEN** `isTask` gives `true`

### Requirement: A task on time/advance gives a warning

The load of a script that has a task on `time/advance` SHALL succeed and SHALL give the warning `the script <name> runs a task at each tick of time/advance`. The workbench and each product construct process SHALL print the warning as a line at each load.

#### Scenario: A tick task

- **WHEN** the workbench loads `Poll.ts` with `{ 'time/advance': task(async () => undefined) }`
- **THEN** the terminal shows `wishem: scripts: the script Poll runs a task at each tick of time/advance`, and the script runs

### Requirement: A script imports task as a value

A script SHALL be able to import the value `task` from `@thrashplay/wishem-scripts`. In each process that loads scripts, that specifier SHALL resolve to the copy of the package of that process, also when the side of the project has no such package. The types of a task SHALL type the props, the event, the refs, and the context of a task, and the generated `Handlers` type SHALL accept a task.

#### Scenario: A project with no package of Wishem

- **WHEN** `workbench/package.json` of a project has no dependency on `@thrashplay/wishem-scripts`, and a workbench script imports `task` from it
- **THEN** the script loads, and its task runs

#### Scenario: The types of a task

- **WHEN** a script has `generate: task(async (props, { bytes, signal }) => ({ image: await bytes.put(data, 'image/png') }))` with `satisfies Handlers<'generate'>`
- **THEN** the type check passes, and a result with a prop that `Props` does not have is a type error

### Requirement: The types of a task give its secrets

`Script`, `Task`, `TaskHandler`, `TaskContext`, and `task` SHALL take the declared names as a type parameter `S` with the default `never`. `TaskContext.secrets` SHALL have the type `Readonly<Record<S, string>>`, so a script with no declared secret has no key in `secrets`.

#### Scenario: A script with no secret

- **WHEN** a script `satisfies Script<Props, 'generate', Refs>` reads `context.secrets['fake-image']` in a task
- **THEN** the type check fails

#### Scenario: A pure handler

- **WHEN** a pure handler of a script with declared secrets reads `context.secrets`
- **THEN** the type check fails, because `ScriptContext` has no `secrets`

### Requirement: A custom event carries values

The payload of `update/send` (`SendPayload`) SHALL have the optional key `values`. `values` SHALL be an object whose keys are names and whose values are numbers, texts, or booleans. The event of a handler of a custom name (`CustomEvent`) SHALL have the key `values` with these values. When the payload has no `values`, the event SHALL hold an empty object. The object SHALL be frozen.

#### Scenario: A handler reads a value

- **WHEN** the handler `move` of a script is `(props, context) => { const { x } = context.event.values; return typeof x === 'number' ? { moveX: x } : undefined }`, and the event is `{ type: 'move', values: { x: 1, y: 0 } }`
- **THEN** the handler returns `{ moveX: 1 }`

#### Scenario: An event with no values

- **WHEN** a handler of a custom name runs for an input with the payload `{ component, name }`
- **THEN** `context.event.values` is an empty object

#### Scenario: The type of a value

- **WHEN** a script reads `context.event.values.x` in a handler of a custom name, and the type check runs
- **THEN** the type of the value is `string | number | boolean | undefined`, and the script narrows it before it uses it as a number

### Requirement: The values of a custom event have a fixed form

`values` SHALL be a plain object with at most 16 keys. A key SHALL match `^[A-Za-z][A-Za-z0-9]*$` and have at most 32 characters. A value SHALL be a finite number, a boolean, or a text with a `text.length` (UTF-16 code units) of at most 256. The UTF-8 bytes of `JSON.stringify(values)` SHALL be at most 2,048. `eventValuesProblem(values)` of `@thrashplay/wishem-scripts` SHALL give no value for correct values, else a problem. `EVENT_VALUE_LIMITS` SHALL hold the four numbers.

#### Scenario: Correct values

- **WHEN** `eventValuesProblem` gets `{ x: 1, y: -0.5 }`, `{ name: 'left', held: true }`, and `{}`
- **THEN** it gives no value for each one

#### Scenario: A value that is an object

- **WHEN** `eventValuesProblem` gets `{ position: { x: 1 } }`
- **THEN** it gives a problem with the path `['values', 'position']` and the message `The value "position" of the event is not a number, a text, or a boolean.`

#### Scenario: Values that are not an object

- **WHEN** `eventValuesProblem` gets `null`, a list, a text, and a number
- **THEN** it gives for each one a problem with the path `['values']` and the message `The values of the event are not an object.`

#### Scenario: A number that is not finite

- **WHEN** `eventValuesProblem` gets `{ x: NaN }` or `{ x: Infinity }`
- **THEN** it gives a problem with the path `['values', 'x']`

#### Scenario: The limits

- **WHEN** `eventValuesProblem` gets an object with 17 keys, an object with a key of 33 characters, an object with the key `move-x`, and an object with a text of 257 characters
- **THEN** it gives a problem for each one, and the message names the limit or the key

#### Scenario: At the limits

- **WHEN** `eventValuesProblem` gets an object with 16 keys of 32 characters, each with a text of 89 characters (2,033 bytes), and an object with one text of 256 characters
- **THEN** it gives no value for each one

#### Scenario: A value that is null

- **WHEN** `eventValuesProblem` gets `{ x: null }`
- **THEN** it gives a problem with the path `['values', 'x']`

#### Scenario: Values of 2,048 bytes

- **WHEN** `eventValuesProblem` gets the keys `a` to `h`, where `a` to `g` each hold 256 ASCII characters and `h` holds 199, so `JSON.stringify(values)` has 2,048 bytes of UTF-8
- **THEN** it gives no value

#### Scenario: Values of 2,049 bytes

- **WHEN** the same object has 200 characters in `h`
- **THEN** it gives a problem with the path `['values']` and the message `The values of the event have 2049 bytes. The limit is 2048.`

#### Scenario: An astral character

- **WHEN** `eventValuesProblem` gets `{ t: '😀'.repeat(128) }` and `{ t: '😀'.repeat(129) }`
- **THEN** it gives no value for the first (256 code units), and a problem for the second (258 code units)

#### Scenario: Multi-byte text

- **WHEN** `eventValuesProblem` gets `{ a: s, b: s, c: s }`, where `s` is `'漢'.repeat(256)`
- **THEN** each text passes the limit of 256, and the function gives the problem of the limit of 2048 bytes

#### Scenario: An object that throws

- **WHEN** `eventValuesProblem` gets a `Proxy` whose `getPrototypeOf` throws
- **THEN** it does not throw, and gives a problem with the path `['values']` and the message `The values of the event cannot be read.`

### Requirement: The types of the fetch of a task

The types of a task SHALL give the `fetch` of its context as `TaskFetch`: the input is a string or a `URL`, the options are `TaskRequestInit` (`method`, `headers`, `body`, `signal`), and the result is a promise of `TaskResponse`. `TaskResponse` SHALL be the global `Response` when the project declares it, and else an object with `ok`, `status`, `statusText`, `url`, `arrayBuffer()`, `json()`, and `text()`. The context of a pure handler SHALL have no `fetch`.

#### Scenario: A task fetches with the types

- **WHEN** a script has `generate: task(async (props, { fetch, bytes }) => ({ image: await bytes.put(new Uint8Array(await (await fetch(props.url)).arrayBuffer()), 'image/png') }))` with `satisfies Handlers<'generate'>`
- **THEN** the type check passes

#### Scenario: The global fetch of Node.js is a TaskFetch

- **WHEN** a file with the types of Node.js 24 assigns `globalThis.fetch` to a `TaskFetch`, where `TaskRequestInit.headers` is a `Readonly<Record<string, string>>` or a `[string, string][]`
- **THEN** the type check passes

#### Scenario: A helper gets the fetch of a task

- **WHEN** a helper file of the folder has `export const download = async (fetch: TaskFetch, url: string) => (await fetch(url)).arrayBuffer()` with `import type { TaskFetch } from '@thrashplay/wishem-scripts'`, and a task calls `download(fetch, url)` with the `fetch` of its context
- **THEN** the type check passes

#### Scenario: A pure handler has no fetch

- **WHEN** a pure handler calls `context.fetch(url)`
- **THEN** the type check gives a problem for `fetch`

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

### Requirement: The types of eachImage

`@thrashplay/wishem-scripts` SHALL export the types `ImageListItem`, `ImageResult`, `EachImageOptions`, and `EachImage` of the design. `TaskContext` SHALL have the member `eachImage` of the type `EachImage`. `ImageListItem` SHALL be the item type of the generated `Props` of an `image-list` field, so a prop of that type is a valid first argument, and the result is a valid value of an `image-list` field in a write through a reference. The context of a pure handler SHALL have no `eachImage`.

#### Scenario: A task that pushes a list

- **WHEN** a script has `changed: task(async ({ images }, { eachImage }) => ({ through: { target: { images: await eachImage(images, () => ({ notes: { seen: true } })) } } }))` with `Script<Props, never, Refs>`, where `images` and `target.images` have the list type of the items
- **THEN** the type check passes

#### Scenario: A result with a hash for an image

- **WHEN** the function of `eachImage` returns `{ image: 'H1' }`
- **THEN** the type check fails

#### Scenario: A pure handler

- **WHEN** a handler that is not a task reads `eachImage` of its context
- **THEN** the type check fails

### Requirement: The context gives a component of an asset

The context of a handler and of a task SHALL give the lookup `assetComponent(asset, componentType)`. It SHALL give the first enabled component of that type in the enabled asset with that ID, from the assets of the model of the store of the script, with the writes of the earlier handlers of the same input. The result SHALL be frozen and SHALL hold `id`, `asset`, `componentType`, and `fields`: the value of each field by its label, with the first field of each label.

#### Scenario: The image of a candidate

- **WHEN** the workbench has the asset `A` with an `Image` component `C` whose field `bytes` holds `H1` and whose field `prompt` holds `a small red fox`, and a task of the workbench calls `assetComponent(A, <Image>)`
- **THEN** the result is `{ id: C, asset: A, componentType: <Image>, fields: { bytes: H1, prompt: 'a small red fox' } }`, and the result and its `fields` are frozen

#### Scenario: A pure handler reads a component of an asset

- **WHEN** a `changed` handler calls `assetComponent` with the ID of an asset of its model that has an enabled component of the type
- **THEN** the handler gets the frozen result

#### Scenario: A field with no value

- **WHEN** the `Image` type has the field `prompt`, and the component of the asset has no value for it
- **THEN** `fields` has no key `prompt`

#### Scenario: No value

- **WHEN** a handler calls `assetComponent` with the ID of no asset, of a disabled asset, or of an asset with no enabled component of the type
- **THEN** the result is `undefined`, and the lookup throws no error

#### Scenario: Two fields with one label

- **WHEN** the type has two fields with the label `prompt`
- **THEN** `fields.prompt` is the value of the first of them

#### Scenario: An asset of a different model

- **WHEN** a task of the workbench calls `assetComponent` with the ID of an asset of the product
- **THEN** the result is `undefined`

#### Scenario: A candidate of an earlier task result

- **WHEN** a task result adds the asset `A`, and a later task of the workbench calls `assetComponent(A, <Image>)`
- **THEN** the result gives the component of `A`

### Requirement: stage() marks its run task

`stage()` SHALL set the mark `STAGE_MARK` (`Symbol.for('wishem.stage')`) on its `run` task, and the type of the task SHALL have the brand of the mark. `task()` SHALL NOT set it. The package index SHALL export `STAGE_MARK`.

#### Scenario: A run of stage() and a run of task()

- **WHEN** a script has `run` from `stage()`, and another has `run` from `task()`
- **THEN** only the first `run` has the property `STAGE_MARK`

### Requirement: The sidecar of a script can mark a stage type

`parseScriptSidecar` SHALL accept the optional key `stage` and SHALL give it in the sidecar and in the loaded script. It SHALL apply the rules of `wishem/image-pipeline/stage-contract`, "The key stage of a sidecar". A sidecar with no key `stage` SHALL load as before.

#### Scenario: A stage sidecar

- **WHEN** a sidecar has `"stage": { "each": true }`
- **THEN** the loaded script has `stage` with `each` `true`

#### Scenario: A value that is not valid

- **WHEN** a sidecar has `"stage": { "each": "sometimes" }`
- **THEN** the load gives the problem `<file>: the entry "stage.each" is not true or false`

### Requirement: A load can hold a built-in scripts folder

The loader, the script host, and the task process SHALL take the optional folder `builtInScripts`. The scripts of a load SHALL be the scripts of that folder and the scripts of the scripts folder. A script of the scripts folder with the name or the component type of a built-in script SHALL give a problem and SHALL NOT load. The digest of the set SHALL NOT hold the built-in scripts. The digest of each script SHALL hold the built-in scripts too. The watch SHALL NOT watch the built-in folder.

#### Scenario: Two folders

- **WHEN** the built-in folder holds `File` and `Pipeline`, and the scripts folder holds `AppBar`
- **THEN** the load gives the three scripts

#### Scenario: A clash

- **WHEN** the scripts folder holds `File` with its own component type, and `Mine` with the component type of the built-in `Pipeline`
- **THEN** the load gives the problems `File: the name is the name of a script that comes with Wishem` and `Mine: the component type has a script that comes with Wishem`, and the built-in scripts load

#### Scenario: A task of a built-in script under the permission model

- **WHEN** the task process runs with the permission model of Node.js and the built-in folder of the stage types, and the event `run` comes to a `File` stage
- **THEN** the task process loads the script `File` from the built-in folder, the task ends with a result, and a read of a file outside the scripts folders and their package folders still fails with `ERR_ACCESS_DENIED`

#### Scenario: The digest of the set

- **WHEN** a folder has the script `Widget`, and the load has a built-in scripts folder
- **THEN** the digest of the set equals the digest of `codeDigests` of a code part that holds the files of `Widget`, also when the folder holds a script that a built-in script keeps out

#### Scenario: No built-in folder

- **WHEN** a host gives no `builtInScripts`
- **THEN** the load is the load of the scripts folder, as before

### Requirement: The type of a component-list field in a script is a list of strings

The generated types of a script SHALL give a prop of a `component-list` field the type `readonly string[] | undefined`. `ref` and `through` SHALL NOT take a prop of a `component-list` field: the types `Refs` of a script SHALL hold no member for it.

#### Scenario: A script of a type with a list of components

- **WHEN** the component type of a script has the field `stages` of the type `component-list`
- **THEN** the generated type of the props has `readonly stages: readonly string[] | undefined`, and the generated type of the references has no member `stages`

### Requirement: The generator writes the type Settings of a stage script

For a script whose sidecar has the key `stage`, the generator SHALL write into `<Name>.script.gen.ts` the exported type `Settings`: one readonly member for each prop of the prop map that is not a standard field of a stage, with the type of its field or `undefined`. For a script with no key `stage`, the file SHALL be as before.

#### Scenario: A stage type with one setting

- **WHEN** the stage type `Scale` has the setting `factor` of the type `number`
- **THEN** `Scale.script.gen.ts` exports `Settings` with `readonly factor: number | undefined` and no member `input`

#### Scenario: A stage type with no setting

- **WHEN** the stage type `Flip` has only the standard fields
- **THEN** `Flip.script.gen.ts` exports `Settings` as a type with no member
