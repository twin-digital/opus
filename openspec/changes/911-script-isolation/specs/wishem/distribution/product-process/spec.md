# Spec Delta

## MODIFIED Requirements

### Requirement: The hub of the product runs in the construct process

The hub, the subsystems, and the clock of the product construct SHALL run in the construct process `construct.mjs`, a child process of the product process `run.mjs`. The scripts SHALL run in the script process of the build, a child process of the construct process. Each renderer SHALL reach the hub through the link. A client of the link SHALL get `welcome` with the parts `time`, `update`, and `store`.

#### Scenario: A client of the link

- **WHEN** a client opens the link of a running product process with one output subsystem
- **THEN** it gets `welcome` with the parts `time`, `update`, and `store`, and an `applied` event after each tick

### Requirement: The product process runs the construct in a child process

The product construct, the page server, and the link SHALL run in the construct process, and the scripts SHALL run in the script process of the build. `run.mjs` SHALL load no script and no module of the hub. `run.mjs` SHALL start the construct process with an IPC channel, and the construct process SHALL send `{ type: 'listening', linkUrl }` when it serves the link.

#### Scenario: Two processes

- **WHEN** the end user runs `node run.mjs` in a build of the sample product
- **THEN** the hub runs in a child process of `run.mjs`, `run.mjs` loads no script, and the construct process loads no script

#### Scenario: Three processes with scripts

- **WHEN** the end user runs `node run.mjs` in a build of the sample product with its scripts
- **THEN** the construct process has one child process that runs `script-host/process.js` of the build, and the terminal shows `wishem: product scripts run in the process <pid>` with the ID of that child process

### Requirement: The product process needs Node.js 26

When the version of Node.js is lower than 26, `run.mjs` SHALL print `wishem: this product needs Node.js 26 or later` and end with exit code 1.

#### Scenario: An old Node.js

- **WHEN** the end user runs `node run.mjs` with Node.js 25
- **THEN** the terminal shows `wishem: this product needs Node.js 26 or later`, and the process ends with exit code 1

## RENAMED Requirements

- FROM: `### Requirement: The product process needs Node.js 24`
- TO: `### Requirement: The product process needs Node.js 26`

## REMOVED Requirements

### Requirement: The construct process of a product build runs with the permission model

**Reason**: The construct process imports no script. The scripts run in the script process of the build, which has the permission model (see "The script process of a product build runs with the permission model").

**Migration**: None for an end user. A test that reads the flags of `construct.mjs` reads the flags of the script process of the build.

## ADDED Requirements

### Requirement: The script process of a product build runs with the permission model

The construct process SHALL start the script process of the build with the flags of `wishem/scripts/script-isolation` and the read paths `script-host/` and `scripts/` of the build, and an environment with no variable, except `SystemRoot` on Windows. A script that reads a file outside these folders, writes a file, starts a process or a worker, opens a connection, or reads a variable of the shell SHALL get `ERR_ACCESS_DENIED` or no value.

#### Scenario: A script reads a file of the end user

- **WHEN** a build has a script whose handler of `start` reads a file in a temporary folder outside the build, and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: the script <name> failed at the event start:` and a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A script reads the model of the build

- **WHEN** a build has a script whose handler of `start` reads `model/state.json` of the build, and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: the script <name> failed at the event start:` and a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A script writes a file

- **WHEN** a build has a script whose handler of `start` writes a file in the folder of the build, and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: the script <name> failed at the event start:` and a message that holds `ERR_ACCESS_DENIED`, and the file does not exist

#### Scenario: A script starts a child process

- **WHEN** a build has a script whose handler of `start` calls `spawnSync('node', ['--version'])`, and the end user runs `node run.mjs --godot <path>`
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`, and the Godot application starts

#### Scenario: A script opens a connection

- **WHEN** a build has a script whose handler of `start` calls `net.connect` with the port of a server of the test and adds no listener for `error`, and the end user runs `node run.mjs`
- **THEN** the terminal shows a text that holds `ERR_ACCESS_DENIED` and the line `wishem: the product scripts stopped: The product script process ended with the exit code 1.`, `run.mjs` ends with exit code 1, and the server gets no connection

#### Scenario: A script reads a variable of the shell

- **WHEN** the shell has the environment variable `WISHEM_TEST_SECRET`, and a script of the build writes `process.env.WISHEM_TEST_SECRET ?? 'none'` into a text field at `start`
- **THEN** a client of the link gets the field with `none`

#### Scenario: The flags

- **WHEN** the construct process makes the flags of the script process
- **THEN** the list holds `--permission`, `--disable-sigusr1`, `--no-experimental-sqlite`, `--allow-fs-read=<build folder>/script-host`, and `--allow-fs-read=<build folder>/scripts`, and no other flag

### Requirement: The construct process of a product build has no permission model

`run.mjs` SHALL start `construct.mjs` with `--disable-sigusr1` and no other flag, except the preload of a test, and with an environment with no variable of the shell of the end user, except `SystemRoot` on Windows.

#### Scenario: The flags

- **WHEN** `run.mjs` makes the flags of the construct process
- **THEN** the list is `['--disable-sigusr1']`

#### Scenario: The environment on Windows

- **WHEN** `run.mjs` makes the environment of the construct process on Windows, and the shell has `SystemRoot` and `WISHEM_TEST_SECRET`
- **THEN** the environment holds only `SystemRoot`, and on Linux it holds no variable

### Requirement: The construct process ends when its script process fails

When a call to the script process of the build does not end in 2 seconds, when the script process ends, or when it sends a message that is not correct, the construct process SHALL print `wishem: the product scripts stopped: <message>`, stop the clock, the hub, and the link, and end. Its exit code SHALL be the exit code of the script process when the script process ended with a code, and 1 in each other case.

#### Scenario: A handler that ends the script process

- **WHEN** a handler of a script of the build calls `process.exit(3)` while `node run.mjs` runs
- **THEN** the terminal shows `wishem: the product scripts stopped: The product script process ended with the exit code 3.`, and `run.mjs` ends with exit code 3

#### Scenario: A handler that does not end

- **WHEN** a handler of a script of the build runs `for (;;) {}` while `node run.mjs` runs
- **THEN** at most 5 seconds later the terminal shows `wishem: the product scripts stopped: The product script process did not answer in 2 seconds.`, `run.mjs` ends with exit code 1, the port is free, and no process of the build stays

### Requirement: A requested stop of a product build is not a failure of its scripts

When a stop is requested (`SIGINT`, `SIGTERM`, or the end of `run.mjs`), also during the start of the script process, the construct process SHALL print no line of a stop or of a failed start of the scripts, and its exit code SHALL be 0.

#### Scenario: A signal to the process group

- **WHEN** a test sends `SIGINT`, or `SIGTERM`, to the process group of `node run.mjs` with product scripts
- **THEN** `run.mjs` ends with exit code 0, the output holds no line `the product scripts stopped`, and no process of the build stays

#### Scenario: A signal during the start of the scripts

- **WHEN** the top level of a script of the build waits for a promise that does not resolve, and a test sends `SIGINT` to the process group of `node run.mjs`
- **THEN** `run.mjs` ends with exit code 0, the output holds no line `the product scripts are not correct`, and no process of the build stays
