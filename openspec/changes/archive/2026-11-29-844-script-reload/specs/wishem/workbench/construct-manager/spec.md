## ADDED Requirements

### Requirement: Each product construct process loads the product scripts at its start and at each change

Each product construct process SHALL load the scripts of the product scripts folder when it starts, and the process of the workbench SHALL NOT load them. A change of a file SHALL make each product construct that runs load the scripts again, as "A running product construct loads a changed script again" says. A product construct that starts after the change SHALL run the changed code. When a script cannot be loaded or is not correct at the start, the start SHALL fail with the reason.

#### Scenario: A new version of a script

- **WHEN** `play` runs the scripts, a person changes the handler of `Count` to add `10` at each tick, and an input subsystem sends `constructs/stop` and then `constructs/start` with `play`
- **THEN** the count of the new `play` grows by `10` at each tick

#### Scenario: A running construct loads the new code

- **WHEN** `play` runs the scripts, and a person changes the handler of `Count` to add `10` at each tick
- **THEN** after the reload, the count of `play` grows by `10` at each tick from the count that it had, and the process of `play` is the same process

#### Scenario: A script that cannot be loaded

- **WHEN** a person changes `Count.ts` to a text that is not correct TypeScript, and an input subsystem starts `play`
- **THEN** the part holds `play` with the status `failed` and a message that names `Count.ts`, and the workbench continues

### Requirement: A running product construct loads a changed script again

Each product construct process with product scripts SHALL watch their folder from before it reports that it runs until it ends. When the content of a file of a script changes, the process SHALL load the folder again and send `update/reload`. When the load fails, it SHALL send `update/reload-failed`, and the earlier code SHALL run. A change that gives the same content SHALL send no input.

#### Scenario: The record

- **WHEN** `play` runs, a person changes `Count.ts`, and a client reads the record of `play`
- **THEN** the record holds one `update/start` and, after the inputs of the time before the change, `update/reload` from the source `scripts`

#### Scenario: The live state stays

- **WHEN** `play` is paused with the count `7`, the model has the count `0`, and a person changes the handler of `Count` to add `10`
- **THEN** after the reload the count is still `7`, and after one step it is `17`

#### Scenario: A file that does not load

- **WHEN** `play` runs, and a person changes `Count.ts` to a text that is not correct TypeScript
- **THEN** the part `update` of `play` holds `reloadError` with a message that names `Count.ts`, the status of `play` stays `running`, and the count still grows by the step of the earlier code

#### Scenario: The same content

- **WHEN** `play` runs, and a person writes `Count.ts` again with the same content
- **THEN** the record of `play` gets no `update/reload`

#### Scenario: The correction of a failed reload with the earlier content

- **WHEN** the part `update` of `play` holds `reloadError` after a change of `Count.ts`, and a person writes the earlier content of `Count.ts` again
- **THEN** the record gets `update/reload` with the version that runs, `reloadError` is `null`, and no handler of `reload` runs

#### Scenario: The first change after the start

- **WHEN** `play` runs, no file changed since its start, and a person changes the handler of `Count` to add `10`
- **THEN** the record gets `update/reload` with the version 2, and the next tick adds `10`

#### Scenario: A change while a reload runs

- **WHEN** a person changes `Count.ts` two times, and the second change comes while the load of the first change runs
- **THEN** the record holds `update/reload` with the version 2 and then `update/reload` with the version 3, and the code of the last content runs

#### Scenario: Many loads

- **WHEN** the process of `play` has imported its scripts 500 times
- **THEN** the terminal shows one line that says that each load stays in memory and that Stop and Run frees it

#### Scenario: The terminal

- **WHEN** a person changes `Count.ts` and the reload succeeds, and later a person writes an error into `Count.ts`
- **THEN** the terminal shows `wishem: construct play: the scripts are loaded again (version 2): Count` and then `wishem: construct play: the scripts cannot be loaded again: Count.ts: the code file cannot be loaded: <message>`

### Requirement: A change of a script during the start of a product construct is loaded

A product construct SHALL load a change of a file of a script that comes after the load of its start and before it reports that it runs. The `update/reload` of that change SHALL come after `update/start` in the record.

#### Scenario: A change while the start is held

- **WHEN** a test starts a product construct with the hold option of the start, changes the handler of `Count` to add `10` while the start is held, and then releases the hold
- **THEN** the record holds `update/start` and then `update/reload` with the version 2, and the first tick after them adds `10`

#### Scenario: A change during the load of the start

- **WHEN** a person changes a file after the load of the start and before the watch of the process starts, and the process then starts the watch
- **THEN** the first scan of the watch finds the change, and the record holds `update/reload` after `update/start`

### Requirement: A step back keeps the current code of the scripts

A step back across a reload SHALL keep the code that the product construct loaded last. The product construct SHALL send `update/reload` after the `hub/rewind`, with no tick of the clock between them.

#### Scenario: A step back across a reload

- **WHEN** `play` is paused, `Count` adds `1`, the designer presses `Step`, a person changes `Count` to add `100`, the reload succeeds, and then the designer presses `Step back` and `Step`
- **THEN** the count after `Step back` is the count before the first step, the count after the second step is `100` more than that, and the record of `play` has no `time/advance` between the `hub/rewind` and the `update/reload`

### Requirement: A reloaded script runs with the permission model of its process

A product construct process SHALL load each version of the scripts in the same process, with the flags and the environment of its start. A reloaded script that reads a file outside the read paths, writes a file, starts a process or a worker, or reads an inherited variable SHALL get `ERR_ACCESS_DENIED` or no value.

#### Scenario: A reloaded handler reads a file

- **WHEN** a test writes a secret text to a file in a new temporary folder, `play` runs, and a person changes a script so that its handler of `reload` reads that file
- **THEN** the part `update` of `play` holds a fault of the event `reload` whose message holds `ERR_ACCESS_DENIED`, and no field of the store holds the secret text

#### Scenario: A reloaded code file reads a file when it loads

- **WHEN** a person changes a code file so that its top level reads the secret file, while `play` runs
- **THEN** `reloadError` of the part `update` of `play` holds a message that names the code file and holds `ERR_ACCESS_DENIED`

#### Scenario: A reloaded handler starts a child process

- **WHEN** a person changes a script so that its handler of `reload` calls `spawnSync('node', ['--version'])`, while `play` runs
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`

#### Scenario: A reloaded handler reads an inherited secret

- **WHEN** the workbench process has the environment variable `WISHEM_TEST_SECRET`, and a person changes a script so that its handler of `reload` writes `process.env.WISHEM_TEST_SECRET ?? 'none'` into a text field, while `play` runs
- **THEN** the field holds `none`

#### Scenario: The same process and the same flags

- **WHEN** `play` loads its scripts again
- **THEN** the ID of the process of `play` does not change, `process.execArgv` of that process is the same as at its start, and `process.permission.has('child')`, `process.permission.has('worker')`, and `process.permission.has('fs.write')` are `false`

## REMOVED Requirements

### Requirement: Each product construct process loads the product scripts

**Reason**: A running product construct loads a changed script again, so the scenario "A running construct keeps its code" is not true.
**Migration**: See "Each product construct process loads the product scripts at its start and at each change" and "A running product construct loads a changed script again".
