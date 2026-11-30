# Spec Delta

## Purpose

Defines the isolation of a script: the script process is the only process that runs the code of a script, what that process can read, its flags, that it has no network, the process guard, and the checks of the messages that it sends.

## ADDED Requirements

### Requirement: Only a script process runs the code of a script

A script process SHALL be the only kind of process that imports the code file of a script. The script processes are the workbench script process, the product script process of each product construct, the script process of a product build, and the process of the check of the product scripts. A script process SHALL serve no link and SHALL open no port. A process that serves a link SHALL import no script.

#### Scenario: A product construct

- **WHEN** a product script writes `pid <process.pid>` with `console.log` when it loads, and an input subsystem starts `play`
- **THEN** the terminal shows `wishem: construct play: pid <pid>`, and `<pid>` is the ID of the product script process of `play`, not of the product construct process

#### Scenario: A product build

- **WHEN** the end user runs `node run.mjs` in a build of the sample product
- **THEN** the scripts run in a child process of `construct.mjs`, and that child process listens on no port

#### Scenario: The check

- **WHEN** the check of the product scripts loads a script that writes `pid <process.pid>` with `console.log` when it loads
- **THEN** the line of the check holds the ID of a process that is not the process of the caller, and that process ended

### Requirement: A script process reads only its bundle and its scripts folder

A script process SHALL have read access only to the folder of the bundle of the script process, the `package.json` file of that bundle, and the real path of its scripts folder. It SHALL have no read access to a `node_modules` folder, a package folder, a model folder, or a project folder.

#### Scenario: A file of a package

- **WHEN** a handler of a script reads `package.json` of `@thrashplay/wishem-construct-manager`
- **THEN** the read throws an error with the code `ERR_ACCESS_DENIED`, and the handler fails

#### Scenario: A package through a link of pnpm

- **WHEN** a handler of a script reads `node_modules/@thrashplay/wishem-sample-product/model/state.json` in the folder of `@thrashplay/wishem-construct-manager`
- **THEN** the read throws an error with the code `ERR_ACCESS_DENIED`

#### Scenario: A value import of a package

- **WHEN** the code file of a script imports a value of `@thrashplay/wishem-scripts`
- **THEN** the load of the folder fails with a message that names the code file

#### Scenario: A helper file of the folder

- **WHEN** a handler of a script reads a JSON file of its scripts folder
- **THEN** the read gives the content of the file

#### Scenario: The installed workbench

- **WHEN** a workbench script of an installed workbench reads a file of the `node_modules` folder of the installed workbench
- **THEN** the read throws an error with the code `ERR_ACCESS_DENIED`

### Requirement: The bundle of the script process imports no package

The bundle of the script process SHALL be self-contained: each import of each JavaScript file of the bundle SHALL be a built-in module of Node.js (`node:*`) or a file of the bundle.

#### Scenario: The imports of the bundle

- **WHEN** a test reads each JavaScript file of the bundle after a build
- **THEN** each import names a module that starts with `node:` or a relative path to a file of the bundle

### Requirement: The flags of a script process

Each script process SHALL start with `--permission`, `--disable-sigusr1`, and one `--allow-fs-read` for each read path, and with no other flag. It SHALL get no `--allow-net`, `--allow-child-process`, `--allow-worker`, `--allow-addons`, `--allow-wasi`, `--allow-inspector`, or `--allow-fs-write`. Its environment SHALL hold no variable, except `SystemRoot` on Windows.

#### Scenario: The flags

- **WHEN** the options of a script process are made
- **THEN** the list of flags holds `--permission`, `--disable-sigusr1`, and one `--allow-fs-read` for each read path, and no other flag

#### Scenario: The environment on Windows

- **WHEN** the options are made on Windows, and the parent environment has `SystemRoot` and `WISHEM_TEST_SECRET`
- **THEN** the environment holds only `SystemRoot`, and on Linux it holds no variable

#### Scenario: The options of Node.js in the environment of the parent

- **WHEN** `NODE_OPTIONS` of the process that starts a script process is `--experimental-transform-types`, which Node.js 26 refuses, and that process starts a script process
- **THEN** the script process starts, and its environment has no `NODE_OPTIONS`

### Requirement: A script has no network

The permission model of Node.js SHALL deny the network to each script process, because no script process gets `--allow-net`. A call that opens a connection, resolves a name, or sends a datagram SHALL fail with the code `ERR_ACCESS_DENIED`, as Node.js gives it: in an `error` event, in the error of a callback, or in the `cause` of a promise that rejects. A server that a script starts SHALL end the script process. An `error` event with no listener SHALL end the script process.

#### Scenario: Each network call

- **WHEN** the top level of a code file calls `net.connect` with a TCP port and with a Unix socket, `tls.connect`, `dgram.createSocket('udp4').send`, `dns.lookup`, `dns.resolve4`, `http.get`, `https.get`, `http2.connect`, `fetch`, and `WebSocket`, each with an address of a server of the test on loopback, and waits for the result of each call
- **THEN** `fetch` rejects with a `cause` with the code `ERR_ACCESS_DENIED`, `WebSocket` gives an `error` event, each other call gives an error with the code `ERR_ACCESS_DENIED`, and the servers get no connection and no datagram

#### Scenario: A connection with no listener

- **WHEN** a handler calls `net.connect` with the port of a server of the test, and adds no listener for `error`
- **THEN** the script process ends with exit code 1, its standard error holds `ERR_ACCESS_DENIED`, and the server gets no connection

#### Scenario: A server

- **WHEN** a handler calls `net.createServer().listen(0)`
- **THEN** the script process ends with exit code 1, and its standard error holds `ERR_ACCESS_DENIED`

### Requirement: A script cannot send a signal or start an inspector

Before a script process loads a script, it SHALL install the process guard. `process.kill`, `process._kill`, `process._debugProcess`, `process._debugEnd`, and `os.setPriority` SHALL throw an error with the code `ERR_ACCESS_DENIED`. A script SHALL NOT be able to replace a guarded function.

#### Scenario: A signal to the parent

- **WHEN** a handler calls `process.kill(process.ppid, 'SIGTERM')`
- **THEN** the call throws an error with the code `ERR_ACCESS_DENIED` and the message `A script cannot send a signal to a process.`, and the parent process still runs

#### Scenario: The inspector of the parent

- **WHEN** a handler calls `process._debugProcess(process.ppid)`
- **THEN** the call throws an error with the code `ERR_ACCESS_DENIED` and the message `A script cannot start an inspector.`, and no process writes `Debugger listening`

### Requirement: A script cannot use the IPC channel through process

Before a script process loads a script, it SHALL keep its own reference to the IPC channel, and SHALL remove `process.send` and `process.disconnect` from the view of a script. `process.channel` stays, because the script process receives its messages through it.

#### Scenario: The send function

- **WHEN** a handler writes `typeof process.send` and `typeof process.disconnect` into a text field
- **THEN** the field holds `undefined undefined`, and the script process still receives each call of the host

### Requirement: The parent of a product script process ignores SIGUSR1

The product construct process and the construct process of a product build SHALL start with `--disable-sigusr1`, so that a signal `SIGUSR1` does not start their inspector.

#### Scenario: SIGUSR1 to a product construct process

- **WHEN** a test sends `SIGUSR1` to the product construct process of `play`
- **THEN** no process writes `Debugger listening`, and `play` still answers an input

### Requirement: The parent checks each message of a script process

The process that starts a script process SHALL check each message that comes on the IPC channel against the protocol of the script process. When a message is not correct, it SHALL stop the script process with `SIGKILL`, as for a call that does not end, with the message `The <kind> script process sent a message that is not correct.` `<kind>` is `workbench` or `product`.

#### Scenario: A message that is not correct

- **WHEN** a handler of a product script writes `{"type":"evil"}` and a newline to the file descriptor 3 with `fs.writeSync`
- **THEN** the part holds `play` with the status `failed` and the message `The product script process sent a message that is not correct.`

#### Scenario: An answer with a part that is not correct

- **WHEN** a handler of a workbench script writes an answer with the `id` of the call and a part `update` that has no `writes` to the file descriptor 3
- **THEN** the workbench scripts stop with the message `The workbench script process sent a message that is not correct.`, and the hub applies no write of that answer

### Requirement: A line of a script holds no control character

The process that starts a script process SHALL replace each control character (U+0000 to U+001F except U+0009, and U+007F to U+009F) in the text of a line of a script with `?`, and SHALL cut a text that is longer than 2000 characters to 2000 characters, before it prints the line.

#### Scenario: An escape sequence

- **WHEN** a handler writes `\u001b[2Jhello` with `console.log`
- **THEN** the terminal shows `?[2Jhello` after the prefix of the line

### Requirement: A scripts folder holds no symbolic link

The loader SHALL refuse a scripts folder that holds a symbolic link at any level, with the message `<path>: the scripts folder cannot hold a symbolic link.` `<path>` is the path of the link, relative to the folder. The scripts folder itself can be a symbolic link: its real path is the read path.

#### Scenario: A link at the start

- **WHEN** the scripts folder holds `link.json`, a symbolic link to a file outside the folder, and an input subsystem starts `play`
- **THEN** the part holds `play` with the status `failed` and a message that holds `link.json: the scripts folder cannot hold a symbolic link.`

#### Scenario: A link while a construct runs

- **WHEN** `play` runs, and a person adds the symbolic link `link.json` to the scripts folder
- **THEN** the part `update` of `play` holds `reloadError` with a message that holds `link.json: the scripts folder cannot hold a symbolic link.`, and the earlier code runs

#### Scenario: A scripts folder that is a link

- **WHEN** the scripts folder is a symbolic link to a folder of scripts with no link in it
- **THEN** the scripts load, and the read path is the real path of the folder
