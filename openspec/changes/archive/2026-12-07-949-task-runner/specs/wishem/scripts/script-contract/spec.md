# Spec Delta

## MODIFIED Requirements

### Requirement: A handler is synchronous

A result of a handler with a function `then` SHALL fail the handler with the message `The handler gives a promise.` In a process with `handleScriptErrors`, a later rejection of that promise SHALL NOT end the process. A process without it can still end for a `Proxy` with a `getPrototypeOf` or `defineProperty` trap, a promise with a `constructor` that cannot be replaced, or a promise with a null prototype.

#### Scenario: A promise

- **WHEN** a handler of `time/advance` is `async` and returns `{ count: 1 }`
- **THEN** the handler fails with the message `The handler gives a promise.`, and the store gets no input from that handler

#### Scenario: An async task

- **WHEN** the handler of `generate` is `task(async () => ({ count: 1 }))`, so the update subsystem never calls it
- **THEN** no handler fails, and the task result writes `count` `1`

## ADDED Requirements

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
