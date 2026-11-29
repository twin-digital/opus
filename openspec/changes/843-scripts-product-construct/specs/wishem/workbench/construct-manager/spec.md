## MODIFIED Requirements

### Requirement: The construct manager starts each construct that is wanted to run

For each construct of the list that is wanted to run and has no product construct, the construct manager SHALL start one product construct in a Node.js child process of its own, the product construct process. When the product construct serves its link, the construct manager SHALL report the status `running` with the address of the link and the time state. When the start fails, it SHALL report the status `failed` with a message, and no process of the start SHALL stay.

#### Scenario: A start

- **WHEN** an input subsystem sends `constructs/start` with the construct `play`
- **THEN** the part `constructs` holds `play` with the status `running` and an address `ws://127.0.0.1:<port>/link`, and a client of that address gets a `welcome` message

#### Scenario: Two constructs

- **WHEN** an input subsystem starts the constructs `play` and `check`
- **THEN** each one has its own address, and an input to one changes only that one

#### Scenario: A start that fails

- **WHEN** two scripts of the product scripts have the same component type, and the construct manager makes the hub of `play`
- **THEN** the part holds `play` with the status `failed` and the text of the error, the process of `play` ended, and the workbench continues

#### Scenario: A process of its own

- **WHEN** an input subsystem starts the constructs `play` and `check`
- **THEN** each one runs in a different process, and neither process is the process of the workbench

### Requirement: A product construct holds the product and no storage

A product construct SHALL have the model subsystems `time`, `update`, and `store`, in this order. The model subsystems `update` and `store` SHALL be the update of a store that starts from the product model at the start, with the scripts of the product, or with no script when the workbench has no product scripts. A product construct SHALL have a clock and SHALL have no storage subsystem. A product construct SHALL write no file.

#### Scenario: The sample product with its rules

- **WHEN** the workbench has the product scripts of the sample product, a construct runs for 500 milliseconds of real time, and a client reads it
- **THEN** the part `store` holds the entity of the product with a count larger than `0`, the part `update` has `begun` `true`, and the part `time` has `running` set to `true`

#### Scenario: A product with no rules

- **WHEN** the workbench has no product scripts, and a construct runs for 500 milliseconds
- **THEN** the part `time` has more than 0 ticks, and the count is the count of the product model

#### Scenario: A behavior that throws

- **WHEN** the product scripts have a handler of `time/advance` that throws, and an input subsystem sends `constructs/send` with `time/advance` to `play`
- **THEN** the part `constructs` holds the result of the pass with `"ok":true`, the part `update` of `play` holds the fault that names the script, and the part `time` of `play` has `running` set to `false`

#### Scenario: No file changes

- **WHEN** a construct runs, gets inputs, and is rewound
- **THEN** the `state.json` of the product folder does not change

#### Scenario: The code runs in the product construct process

- **WHEN** a script of the product scripts writes `pid <process.pid>` with `console.log` when it loads, and an input subsystem starts `play`
- **THEN** the terminal shows `wishem: construct play: pid <pid>`, `<pid>` is the ID of the process of `play`, and it is not the ID of the process of the workbench

### Requirement: A product construct process that ends is a failed construct

When a product construct process ends while its construct is wanted to run, the construct manager SHALL report the status `failed` with the message `The process of the construct ended with the exit code <code>.` or `The process of the construct ended with the signal <signal>.` The workbench SHALL continue. The construct SHALL stay `failed` until a client sends `constructs/stop` and then `constructs/start`.

#### Scenario: A behavior that ends the process

- **WHEN** a handler of a script of `play` calls `process.exit(3)` at a tick
- **THEN** the part holds `play` with the status `failed` and the message `The process of the construct ended with the exit code 3.`, the address of `play` accepts no connection, and a client of the workbench link still gets a `welcome` message

#### Scenario: A start after the failure

- **WHEN** `play` failed, and an input subsystem sends `constructs/stop` and then `constructs/start` with `play`
- **THEN** `play` runs in a new process with the status `running`

#### Scenario: A stop and a start while the end is reported

- **WHEN** the process of `play` ends, and an input subsystem sends `constructs/stop` and then `constructs/start` with `play` before the construct manager reports the end
- **THEN** the construct manager starts a new process for `play`, and the part holds `play` with the status `running`, not `failed`

### Requirement: A product construct process that does not answer is a failed construct

The construct manager SHALL end a product construct process with `SIGKILL` and report the status `failed` when the process does not start its link in 10 seconds, or does not answer a check or an input in 5 seconds. The message SHALL be `The construct did not start in 10 seconds.` or `The construct did not answer in 5 seconds.` Each other construct and the workbench SHALL continue.

#### Scenario: A behavior that does not end

- **WHEN** a handler of a script of `play` does not end at a tick
- **THEN** at most 7 seconds later the part holds `play` with the status `failed` and the message `The construct did not answer in 5 seconds.`, the process of `play` ended, and an input to `check` gives its result

#### Scenario: The workbench answers during the fault

- **WHEN** a handler of a script of `play` does not end at a tick, and a client of the workbench link sends `product/set-field`
- **THEN** the client gets the result in less than 1 second

### Requirement: A product construct process that does not end at a stop

When a product construct process does not end in 2 seconds after the construct manager tells it to stop, the construct manager SHALL end it with `SIGKILL` and SHALL report the status `stopped`.

#### Scenario: A process that does not end

- **WHEN** a handler of a script of `play` does not end, and an input subsystem sends `constructs/stop` with `play` before the construct manager finds that `play` does not answer
- **THEN** the process of `play` ended at most 3 seconds later, and the part holds `play` with the status `stopped`

### Requirement: The terminal shows the process and the output of each product construct

The construct manager SHALL print `wishem: construct <id> runs in the process <pid>` when a product construct process starts, before the line of its link. It SHALL print each line that the process writes to its standard output or its standard error, after the text `wishem: construct <id>: `.

#### Scenario: The line of the process

- **WHEN** an input subsystem starts `play`
- **THEN** the terminal shows `wishem: construct play runs in the process <pid>` and then `wishem: construct play runs, link at ws://127.0.0.1:<port>/link`, and `<pid>` is the ID of the process of `play`

#### Scenario: A line of the product code

- **WHEN** a handler of a script of `play` writes `hello` with `console.log`
- **THEN** the terminal shows `wishem: construct play: hello`

## REMOVED Requirements

### Requirement: Each product construct process loads the product code

**Reason**: A product has scripts in a folder in place of a module of product code.
**Migration**: See "Each product construct process loads the product scripts". Give `childProcessLauncher` the option `productScripts` in place of `productCode`.

## ADDED Requirements

### Requirement: Each product construct process loads the product scripts

Each product construct process SHALL load the scripts of the product scripts folder when it starts, and the process of the workbench SHALL NOT load them. A change of a file SHALL change no product construct that runs. A product construct that starts after the change SHALL run the changed code. When a script cannot be loaded or is not correct, the start SHALL fail with the reason.

#### Scenario: A new version of a script

- **WHEN** `play` runs the scripts, a person changes the handler of `Count` to add `10` at each tick, and an input subsystem sends `constructs/stop` and then `constructs/start` with `play`
- **THEN** the count of the new `play` grows by `10` at each tick

#### Scenario: A running construct keeps its code

- **WHEN** `play` runs the scripts, and a person changes the handler of `Count`
- **THEN** the count of `play` still grows by `1` at each tick

#### Scenario: A script that cannot be loaded

- **WHEN** a person changes `Count.ts` to a text that is not correct TypeScript, and an input subsystem starts `play`
- **THEN** the part holds `play` with the status `failed` and a message that names `Count.ts`, and the workbench continues

### Requirement: A product construct starts its scripts before the other inputs

A product construct SHALL apply `update/start` after its hub starts and before the first input of the clock, of the construct manager, or of a link, except an input that a test sends while the start is held. A test option of the product construct SHALL hold the start before `update/start`, so that a test can send an input at that point.

#### Scenario: The first input

- **WHEN** `play` starts with the scripts of the sample product, and a client reads the record of its hub
- **THEN** the input with the sequence number 1 is `update/start`

#### Scenario: An input during the hold

- **WHEN** a test starts a product construct with the hold option, sends `store/set-field` with a new count while the start is held, and then releases the hold
- **THEN** the record holds `store/set-field` before `update/start`, no handler ran for `store/set-field`, and the handler of `start` got the new count

### Requirement: Each process that loads product scripts runs with the permission model

`childProcessLauncher` and `checkProductScripts` SHALL start each process with `--permission`, one `--allow-fs-read` for the real folder of each package that the process can import, one for the folder of the scripts, and no other `--allow-*` flag and no variable in the environment, except as the next requirement says. A script that reads a file outside these folders, writes a file, or starts a process or a worker SHALL get `ERR_ACCESS_DENIED`.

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
- **THEN** `process.execArgv` of the process of `play` holds `--permission` and only `--allow-fs-read` flags on Node.js 24, and `process.permission.has('child')`, `process.permission.has('worker')`, and `process.permission.has('fs.write')` are `false` in that process

#### Scenario: A handler starts a worker thread

- **WHEN** the handler of `start` of a script calls `new Worker(...)` of `node:worker_threads`, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`

#### Scenario: A handler writes a file

- **WHEN** the handler of `start` of a script writes a file in the folder of the product scripts, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`, and the file does not exist

#### Scenario: The read paths are the real folders of the packages

- **WHEN** `scriptProcessOptions` makes the read paths in a checkout of the repository
- **THEN** each read path is the real path of a package folder or of the folder of the product scripts, and no read path is the model folder, the home folder, or the root of the repository

#### Scenario: The installed workbench grants its node_modules folder

- **WHEN** `scriptProcessOptions` makes the read paths and the `package.json` of `@thrashplay/wishem-construct-manager` is in a `node_modules` folder and has no `dependencies` field
- **THEN** the read paths hold the real path of that `node_modules` folder, and no read path is a folder above it

#### Scenario: A product construct process ends when its parent is killed

- **WHEN** a test runs `childProcessLauncher` in a child process with a script whose handler is `for (;;) {}`, the construct is running, and the test sends `SIGKILL` to that parent process
- **THEN** the product construct process ends within 5 seconds

### Requirement: The network flag and the Windows variable of a process that loads product scripts

On Node.js 25 or later, `scriptProcessOptions` SHALL add `--allow-net` for a product construct process, because the process serves its link, and SHALL NOT add it for a check. On Windows, the environment SHALL hold `SystemRoot` of the process that starts it, and no other variable.

#### Scenario: The flags for each version of Node.js

- **WHEN** `scriptProcessOptions` makes the flags for Node.js `24.16.0` and for Node.js `26.1.0`, for a product construct process and for a check
- **THEN** only the flags of a product construct process for `26.1.0` hold `--allow-net`, and each list holds `--permission` and only `--allow-fs-read` flags other than that

#### Scenario: The environment on Windows

- **WHEN** `scriptProcessOptions` makes the environment on Windows, and the parent environment has `SystemRoot` and `WISHEM_TEST_SECRET`
- **THEN** the environment holds only `SystemRoot`, and on Linux it holds no variable
