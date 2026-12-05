# Spec Delta

## MODIFIED Requirements

### Requirement: A product construct process that ends is a failed construct

When a product construct process ends while its construct is wanted to run, the construct manager SHALL report the status `failed` with the message `The process of the construct ended with the exit code <code>.` or `The process of the construct ended with the signal <signal>.` The workbench SHALL continue. The construct SHALL stay `failed` until a client sends `constructs/stop` and then `constructs/start`.

#### Scenario: A behavior that ends the process

- **WHEN** a handler of a script of `play` calls `process.exit(3)` at a tick
- **THEN** the part holds `play` with the status `failed` and the message `The product script process ended with the exit code 3.`, the address of `play` accepts no connection, and a client of the workbench link still gets a `welcome` message

#### Scenario: The product construct process ends

- **WHEN** a test sends `SIGKILL` to the product construct process of `play`
- **THEN** the part holds `play` with the status `failed` and the message `The process of the construct ended with the signal SIGKILL.`

#### Scenario: A start after the failure

- **WHEN** `play` failed, and an input subsystem sends `constructs/stop` and then `constructs/start` with `play`
- **THEN** `play` runs in a new process with the status `running`

#### Scenario: A stop and a start while the end is reported

- **WHEN** the process of `play` ends, and an input subsystem sends `constructs/stop` and then `constructs/start` with `play` before the construct manager reports the end
- **THEN** the construct manager starts a new process for `play`, and the part holds `play` with the status `running`, not `failed`

### Requirement: A product construct process that does not answer is a failed construct

The construct manager SHALL end a product construct process with `SIGKILL` and report the status `failed` when the process does not start its link in its limit (15 seconds with product scripts, 10 seconds with none), or does not answer a check or an input in 5 seconds. The message SHALL be `The construct did not start in <n> seconds.` or `The construct did not answer in 5 seconds.` Each other construct and the workbench SHALL continue.

#### Scenario: A behavior that does not end

- **WHEN** a handler of a script of `play` does not end at a tick
- **THEN** at most 7 seconds later the part holds `play` with the status `failed` and the message `The product script process did not answer in 2 seconds.`, the process of `play` and its product script process ended, and an input to `check` gives its result

#### Scenario: A product construct process that does not answer

- **WHEN** the product construct process of `play` does not answer a ping in 5 seconds, because a test stopped it with `SIGSTOP`
- **THEN** the part holds `play` with the status `failed` and the message `The construct did not answer in 5 seconds.`

#### Scenario: The workbench answers during the fault

- **WHEN** a handler of a script of `play` does not end at a tick, and a client of the workbench link sends `product/set-field`
- **THEN** the client gets the result in less than 1 second

### Requirement: Each process that loads product scripts runs with the permission model

The product script process of each product construct and the process of `checkProductScripts` SHALL start with `--permission`, `--disable-sigusr1`, `--no-experimental-sqlite`, one `--allow-fs-read` for each read path of `wishem/scripts/script-isolation`, no other flag, and no variable in the environment, except as the next requirement says. A script that reads a file outside these paths, writes a file, or starts a process or a worker SHALL get `ERR_ACCESS_DENIED`.

#### Scenario: A handler reads a file

- **WHEN** a test writes a secret text to a file in a new temporary folder, the handler of `start` of a script reads that file, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`, and no field of the store holds the secret text

#### Scenario: A handler starts a child process

- **WHEN** the handler of `start` of a script calls `spawnSync('node', ['--version'])`, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`

#### Scenario: A handler reads an inherited secret

- **WHEN** the workbench process has the environment variable `WISHEM_TEST_SECRET`, the handler of `start` of a script writes `process.env.WISHEM_TEST_SECRET ?? 'none'` into a text field, and an input subsystem starts `play`
- **THEN** the field holds `none`

#### Scenario: A script reads a file when the check loads it

- **WHEN** a script reads the secret file of a test at the top level of its code file, and the check of the product scripts runs
- **THEN** the result of the check is `ok: false` with the reason `scripts` and a message that names the code file and holds `ERR_ACCESS_DENIED`

#### Scenario: The flags of a product construct process

- **WHEN** the construct manager starts `play`
- **THEN** `process.execArgv` of the product script process of `play` holds `--permission`, `--disable-sigusr1`, `--no-experimental-sqlite`, and only `--allow-fs-read` flags other than these, and `process.permission.has('child')`, `process.permission.has('worker')`, and `process.permission.has('fs.write')` are `false` in that process

#### Scenario: A handler starts a worker thread

- **WHEN** the handler of `start` of a script calls `new Worker(...)` of `node:worker_threads`, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`

#### Scenario: A handler writes a file

- **WHEN** the handler of `start` of a script writes a file in the folder of the product scripts, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`, and the file does not exist

#### Scenario: The read paths are the real folders of the packages

- **WHEN** `scriptProcessOptions` makes the read paths in a checkout of the repository
- **THEN** the read paths are the real path of the folder `dist` of `@thrashplay/wishem-script-process`, the real path of its `package.json`, and the real path of the folder of the product scripts, and no read path is a `node_modules` folder, a different package folder, the model folder, the home folder, or the root of the repository

#### Scenario: The installed workbench grants its node_modules folder

- **WHEN** `scriptProcessOptions` makes the read paths, and `@thrashplay/wishem-script-process` is in a `node_modules` folder
- **THEN** the read paths hold the folder `dist` and the `package.json` of that package and the scripts folder, and no read path is a `node_modules` folder

#### Scenario: A product construct process ends when its parent is killed

- **WHEN** a test runs `childProcessLauncher` in a child process with a script whose handler is `for (;;) {}`, the construct is running, and the test sends `SIGKILL` to that parent process
- **THEN** the product construct process and its product script process end within 5 seconds

### Requirement: Each product construct process loads the product scripts at its start and at each change

The product script process of each product construct SHALL load the product scripts when the construct starts. No other process of the construct SHALL load them. A change of a file SHALL make each product construct that runs load the scripts again, as "A running product construct loads a changed script again" says. A product construct that starts after the change SHALL run the changed code. When a script cannot be loaded or is not correct at the start, the start SHALL fail with the reason.

#### Scenario: A new version of a script

- **WHEN** `play` runs the scripts, a person changes the handler of `Count` to add `10` at each tick, and an input subsystem sends `constructs/stop` and then `constructs/start` with `play`
- **THEN** the count of the new `play` grows by `10` at each tick

#### Scenario: A running construct loads the new code

- **WHEN** `play` runs the scripts, and a person changes the handler of `Count` to add `10` at each tick
- **THEN** after the reload, the count of `play` grows by `10` at each tick from the count that it had, and the process of `play` and its product script process are the same processes

#### Scenario: A script that cannot be loaded

- **WHEN** a person changes `Count.ts` to a text that is not correct TypeScript, and an input subsystem starts `play`
- **THEN** the part holds `play` with the status `failed` and a message that names `Count.ts`, and the workbench continues

### Requirement: A running product construct loads a changed script again

The product script process of each product construct SHALL watch the scripts folder from before the construct reports that it runs until it ends. When the content of a file of a script changes, it SHALL load the folder again, and the construct SHALL get `update/reload`. When the load fails, the construct SHALL get `update/reload-failed`, and the earlier code SHALL run. A change that gives the same content SHALL send no input.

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

- **WHEN** the product script process of `play` has imported its scripts 500 times
- **THEN** the terminal shows one line that says that each load stays in memory and that Stop and Run frees it

#### Scenario: The terminal

- **WHEN** a person changes `Count.ts` and the reload succeeds, and later a person writes an error into `Count.ts`
- **THEN** the terminal shows `wishem: construct play: the scripts are loaded again (version 2): Count` and then `wishem: construct play: the scripts cannot be loaded again: Count.ts: the code file cannot be loaded: <message>`

### Requirement: A reloaded script runs with the permission model of its process

The product script process of a product construct SHALL load each version of the scripts in the same process, with the flags, the process guard, and the environment of its start. A reloaded script that reads a file outside the read paths, writes a file, starts a process or a worker, or reads an inherited variable SHALL get `ERR_ACCESS_DENIED` or no value.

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
- **THEN** the ID of the product script process of `play` does not change, `process.execArgv` of that process is the same as at its start, and `process.permission.has('child')`, `process.permission.has('worker')`, and `process.permission.has('fs.write')` are `false`

## REMOVED Requirements

### Requirement: The network flag and the Windows variable of a process that loads product scripts

**Reason**: "The flags and the Windows variable of a script process and of a product construct process" replaces it. No script process gets `--allow-net`, and the flags do not depend on the version of Node.js.

**Migration**: None. The new requirement holds the scenarios of the flags and of the environment.

## ADDED Requirements

### Requirement: The flags and the Windows variable of a script process and of a product construct process

`scriptProcessOptions` SHALL add no `--allow-net`, so that the permission model denies the network to each script process. The product construct process SHALL start with `--disable-sigusr1`, no permission model, and no other flag. On Windows, the environment of each of these processes SHALL hold `SystemRoot` of the process that starts it, and no other variable.

#### Scenario: The flags

- **WHEN** `scriptProcessOptions` and the options of the product construct process are made
- **THEN** no list holds `--allow-net`, the list of `scriptProcessOptions` holds `--permission`, `--disable-sigusr1`, `--no-experimental-sqlite`, and only `--allow-fs-read` flags other than these, and the list of the product construct process is `['--disable-sigusr1']`

#### Scenario: The environment on Windows

- **WHEN** `scriptProcessOptions` makes the environment on Windows, and the parent environment has `SystemRoot` and `WISHEM_TEST_SECRET`
- **THEN** the environment holds only `SystemRoot`, and on Linux it holds no variable

### Requirement: Each product construct runs its handlers in a product script process

When `childProcessLauncher` has product scripts, each product construct process SHALL start one product script process, a child process of the product construct process, and SHALL hold the update proxy of the script host in place of the update subsystem. The proxy SHALL make one call to the product script process for each input, with the limits of "A failure of the product script process fails the product construct".

#### Scenario: The processes of play

- **WHEN** an input subsystem starts `play` with the scripts of the sample product
- **THEN** the product construct process of `play` has one child process that runs the scripts, that child process listens on no port, and the count of `play` grows at each tick

#### Scenario: A call holds no other part

- **WHEN** `play` runs, and its clock sends `time/advance`
- **THEN** the call to the product script process holds the parts `update`, `store`, `time`, and `bytes` when they exist, and no other part

#### Scenario: No product scripts

- **WHEN** `childProcessLauncher` has no product scripts, and an input subsystem starts `play`
- **THEN** the product construct process starts no product script process, and the joined state of `play` has the parts `time`, `update`, and `store`

### Requirement: A failure of the product script process fails the product construct

The limit of one call SHALL be 2 seconds, and the limit of the start of the product script process SHALL be 8 seconds. When a call does not end in its limit, or when the product script process ends or sends a message that is not correct, the product construct process SHALL stop it with `SIGKILL`, print `the product scripts stopped: <message>`, and end after the product script process ended. The construct manager SHALL then report the status `failed` with that message.

#### Scenario: A process that ends

- **WHEN** a handler of a script of `play` calls `process.exit(3)` at a tick
- **THEN** the terminal shows `wishem: construct play: the product scripts stopped: The product script process ended with the exit code 3.` and then `wishem: construct play failed: The product script process ended with the exit code 3.`

#### Scenario: A start that does not end

- **WHEN** the code file of a product script runs `for (;;) {}` at its top level, and an input subsystem starts `play`
- **THEN** at most 12 seconds later the part holds `play` with the status `failed` and the message `The product script process did not start in 8 seconds.`, and no process of `play` stays

#### Scenario: A script opens a connection with no listener

- **WHEN** a handler of a script of `play` calls `net.connect` with the port of a server of the test at a tick, and adds no listener for `error`
- **THEN** the part holds `play` with the status `failed` and the message `The product script process ended with the exit code 1.`, and the server gets no connection

### Requirement: A product script process that ends during its start fails the start

When the product script process ends before its start is complete, the start of the product construct SHALL fail at once with the message of the end, before the limit of the start.

#### Scenario: A start that ends

- **WHEN** the top level of a product script calls `process.exit(3)`, and an input subsystem starts `play`
- **THEN** the part holds `play` with the status `failed` and the message `The product script process ended with the exit code 3.`, before the limit of the start

### Requirement: The terminal shows the product script process of each product construct

The product construct process SHALL print `product scripts run in the process <pid>` when its product script process starts, before the construct manager prints the line of the link of the product construct. Each line that a script writes SHALL come after `wishem: construct <id>: `.

#### Scenario: The line of the product script process

- **WHEN** an input subsystem starts `play` with product scripts
- **THEN** the terminal shows `wishem: construct play runs in the process <pid>`, then `wishem: construct play: product scripts run in the process <pid2>`, then `wishem: construct play runs, link at ws://127.0.0.1:<port>/link`, and `<pid2>` is a child process of `<pid>`

### Requirement: The product construct process imports no script

The product construct process SHALL import no code file of a script, and SHALL run with no permission model, because the code that it runs is the code of Wishem. The check of the product scripts SHALL run in a script process.

#### Scenario: The modules of the product construct process

- **WHEN** `play` runs the scripts of the sample product
- **THEN** no module of the product construct process is a file of the product scripts folder

#### Scenario: The check runs in a script process

- **WHEN** `checkProductScripts` checks a folder whose script reads a file of a temporary folder of the test at its top level
- **THEN** the result is `ok: false` with the reason `scripts` and a message that names the code file and holds `ERR_ACCESS_DENIED`

### Requirement: A requested stop is not a failure of the product script process

A requested stop of the construct or of the workbench SHALL give no line of a stop of the product scripts and no status `failed`.

#### Scenario: A stop with a signal to the process group

- **WHEN** `play` runs, and a test sends `SIGINT` to the process group of `wishem start`
- **THEN** the command ends with exit code 0, the output holds no line `the product scripts stopped` and no line `wishem: construct play failed`, and no process of the group stays
