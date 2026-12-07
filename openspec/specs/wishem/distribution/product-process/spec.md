# wishem/distribution/product-process Specification

## Purpose

Defines the product process: the command `node run.mjs` of a product build, which runs the product construct with its hub in Node.js and serves the page and the link of the hub on one local port for the end user.

## Requirements

### Requirement: One command runs the product

The command `node run.mjs` in a product build SHALL read and check `model/`, start the product construct with the scripts of the build and a clock with the step of `product.json`, and serve the link at `/link`. With a page, it SHALL serve the files of `page/` on the same port. It SHALL print the name of the product, the counts of the model, the address of the page (with a page), and the address of the link. The time SHALL start as the requirement "The start of the time" gives.

#### Scenario: The sample product

- **WHEN** the end user runs `node run.mjs` in a build of the sample product with a page
- **THEN** the terminal shows `wishem: product sample-product`, `wishem: 4 component types, 1 entity`, `wishem: the game waits for Start on the page`, `wishem: page at http://127.0.0.1:4770/`, and `wishem: link at ws://127.0.0.1:4770/link`

#### Scenario: A build with no page

- **WHEN** the end user runs `node run.mjs` in a build with no `page/` folder
- **THEN** the terminal shows no line of a page, and a request to `/` gets status 404

### Requirement: The time of the product can start paused

With `--paused`, the part `time` SHALL start with `running` false, and the process SHALL print `wishem: the time of the product starts paused`. This SHALL apply to each build, also with `--godot` and with no page. A client of the link can then advance the time with `time/advance`, or start it with `time/set-running`.

#### Scenario: A paused start

- **WHEN** the end user runs `node run.mjs --paused` and no input arrives for 1500 milliseconds
- **THEN** the part `time` holds 0 ticks

#### Scenario: A paused start with Godot

- **WHEN** the end user runs `node run.mjs --paused --godot <path>` in a build with a Godot pack and no page, and no input arrives for 1500 milliseconds
- **THEN** the terminal shows `wishem: the time of the product starts paused`, and the part `time` holds 0 ticks with `running` `false`

### Requirement: The hub of the product runs in the construct process

The hub, the subsystems, the clock, and the scripts of the product construct SHALL run in the construct process `construct.mjs`, a child process of the product process `run.mjs`. Each renderer SHALL reach the hub through the link. A client of the link SHALL get `welcome` with the parts `time`, `update`, and `store`.

#### Scenario: A client of the link

- **WHEN** a client opens the link of a running product process with one output subsystem
- **THEN** it gets `welcome` with the parts `time`, `update`, and `store`, and an `applied` event after each tick

### Requirement: The product process is local and has one port

The product process SHALL listen only on `127.0.0.1`. The default port SHALL be 4770. The option `--port <number>` SHALL select a different port, and `--port 0` SHALL let the system select one. When the port is in use, the process SHALL print `wishem: port <port> is in use` and end with exit code 1.

#### Scenario: Port 0

- **WHEN** the end user runs `node run.mjs --port 0`
- **THEN** the address of the page and of the link have the same port, which is not 0

#### Scenario: The port is in use

- **WHEN** a different program listens on port 4770 and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: port 4770 is in use`, and the process ends with exit code 1

### Requirement: The product process serves only the files of the page

For a `GET` request, the product process SHALL send the file of `page/` that the path names, with the content type of its extension, and `page/index.html` for `/`. For a path that starts with `/bytes/`, it SHALL give the answer of the bytes handler for the bytes of the build. Each other request that does not open the link SHALL get status 404. A path that leaves `page/` SHALL get status 404.

#### Scenario: A path that leaves the page folder

- **WHEN** a client asks for `/../model/state.json` or `/%2e%2e/run.mjs`
- **THEN** the response has status 404

#### Scenario: A file of the page

- **WHEN** a client asks for `/`
- **THEN** the response has status 200, the content type `text/html`, and the content of `page/index.html`

#### Scenario: The bytes of a hash

- **WHEN** a client asks a product build whose model has an asset with `H1` for `/bytes/<H1>`
- **THEN** the response has status 200, the bytes of `H1`, and the headers of the bytes handler

### Requirement: The product process reads the model of the build at each start

The product process SHALL read `model/` at its start and SHALL write no file. When the model is not correct, it SHALL print each problem, start no server, and end with exit code 1.

#### Scenario: The end user edits the model and starts again

- **WHEN** the end user stops the process, sets the color of the sample entity in `model/state.json` to `#15803d`, and starts the process with `--paused`
- **THEN** the first picture has the color `#15803d`

#### Scenario: A model that is not correct

- **WHEN** `model/state.json` is not valid JSON
- **THEN** the process prints a problem that names `state.json`, starts no server, and ends with exit code 1

### Requirement: The product process stops cleanly

On `SIGINT` or `SIGTERM` to `run.mjs`, also when the signal arrives during the start, the product process SHALL send `SIGTERM` to the construct process, stop the Godot application that it started, and end with exit code 0 when the construct process ends, with each exit code or signal of the construct process. The exception is a construct process that does not end in 5 seconds (see the requirement of the kill): `run.mjs` then ends with exit code 1.

#### Scenario: Ctrl+C

- **WHEN** the product process runs with an open link and the end user presses Ctrl+C
- **THEN** the client gets the `stopping` event, `run.mjs` ends with exit code 0, no process of the build stays, and the port is free

#### Scenario: A signal during the start

- **WHEN** `run.mjs` gets `SIGTERM` before its first line of the link
- **THEN** `run.mjs` ends with exit code 0, no process of the build stays, and no port listens

#### Scenario: A signal before the listeners of the construct process

- **WHEN** a preload with a top-level `await` holds `construct.mjs` before its listeners, and the process group gets `SIGINT`
- **THEN** the construct process ends, `run.mjs` ends with exit code 0, no process of the build stays, and no port listens

#### Scenario: A signal to run.mjs only

- **WHEN** a different process sends `SIGTERM` to `run.mjs` only, while the product process runs
- **THEN** the construct process ends, `run.mjs` ends with exit code 0, and the port is free

### Requirement: The product process can start the Godot application

With `--godot <path>`, the product process SHALL start the program at `<path>` with the pack `godot/product.pck` and the address of its link, after the construct process serves the link, and SHALL pass each argument after `--` to it. It SHALL show each line of the application. When the application ends, the product process SHALL stop the construct process and end with exit code 0. A build with no pack SHALL refuse `--godot` with exit code 2.

#### Scenario: Godot draws the sample product

- **WHEN** the end user runs `node run.mjs --godot godot` in a build of the sample product with a Godot pack, on a computer with a display
- **THEN** the terminal shows `wishem-godot: connected (link 1)` and a line `wishem-godot: picture 1 seq <seq> color <color>`

#### Scenario: A build with no pack

- **WHEN** the end user runs `node run.mjs --godot godot` in a build with no `godot/` folder
- **THEN** the terminal shows `wishem: this build has no Godot application`, and the process ends with exit code 2

#### Scenario: The end user closes Godot

- **WHEN** the Godot application ends while the product process runs
- **THEN** the terminal shows `wishem: the Godot application ended (exit code <code>)`, the construct process ends, `run.mjs` ends with exit code 0, and the port is free

### Requirement: The product process needs Node.js 24

When the version of Node.js is lower than 24, `run.mjs` SHALL print `wishem: this product needs Node.js 24 or later` and end with exit code 1.

#### Scenario: An old Node.js

- **WHEN** the end user runs `node run.mjs` with Node.js 22
- **THEN** the terminal shows `wishem: this product needs Node.js 24 or later`, and the process ends with exit code 1

### Requirement: A fault of a script pauses the construct process

When a handler of a script of the build throws, the construct process SHALL record the fault in the part `update`, pause the time, print `wishem: the script <name> failed at the event <event>: <message>`, and continue to serve the link. The construct process SHALL write its lines to the terminal of `run.mjs`.

#### Scenario: A handler throws

- **WHEN** a build with no page has a script whose handler of `time/advance` throws `Error('boom')`, and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: the script <name> failed at the event time/advance: boom`, the part `time` has `running` `false`, and a client of the link gets `welcome`

#### Scenario: A handler throws after the start of a page

- **WHEN** a build with a page has a script whose handler of `time/advance` throws `Error('boom')`, and a page link sends `time/set-running` with `running` `true`
- **THEN** the terminal shows `wishem: the script <name> failed at the event time/advance: boom`, and the part `time` has `running` `false`

### Requirement: The construct process of a product build runs with the permission model

`run.mjs` SHALL start `construct.mjs` with `--permission`, one `--allow-fs-read` for the folder of the build, `--allow-net` when the major version of Node.js is 25 or more, no other `--allow-*` flag, and an environment with no variable of the shell of the end user, except `SystemRoot` on Windows. A script that reads a file outside the build, writes a file, starts a child process or a worker thread, or reads an environment variable of the shell SHALL get the error `ERR_ACCESS_DENIED` or no value.

#### Scenario: A script reads a file of the end user

- **WHEN** a build has a script whose handler of `start` reads a file in a temporary folder outside the build, and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: the script <name> failed at the event start:` and a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A script writes a file

- **WHEN** a build has a script whose handler of `start` writes a file in the folder of the build, and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: the script <name> failed at the event start:` and a message that holds `ERR_ACCESS_DENIED`, and the file does not exist

#### Scenario: A script starts a child process

- **WHEN** a build has a script whose handler of `start` calls `spawnSync('node', ['--version'])`, and the end user runs `node run.mjs --godot <path>`
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`, and the Godot application starts

#### Scenario: A script reads a variable of the shell

- **WHEN** the shell has the environment variable `WISHEM_TEST_SECRET`, and a script of the build writes `process.env.WISHEM_TEST_SECRET ?? 'none'` into a text field at `start`
- **THEN** a client of the link gets the field with `none`

#### Scenario: The flags for each version of Node.js

- **WHEN** `run.mjs` makes the flags of the construct process for Node.js `24.16.0` and for Node.js `26.1.0`
- **THEN** both hold `--permission` and `--allow-fs-read=<build folder>`, only the flags for `26.1.0` hold `--allow-net`, and neither holds a different `--allow-*` flag

#### Scenario: The environment on Windows

- **WHEN** `run.mjs` makes the environment of the construct process on Windows, and the shell has `SystemRoot` and `WISHEM_TEST_SECRET`
- **THEN** the environment holds only `SystemRoot`, and on Linux it holds no variable

### Requirement: The product process runs the construct in a child process

The product construct, the scripts, the page server, and the link SHALL run in the construct process. `run.mjs` SHALL load no script and no module of the hub. `run.mjs` SHALL start the construct process with an IPC channel, and the construct process SHALL send `{ type: 'listening', linkUrl }` when it serves the link.

#### Scenario: Two processes

- **WHEN** the end user runs `node run.mjs` in a build of the sample product
- **THEN** the hub runs in a child process of `run.mjs`, and `run.mjs` loads no script

### Requirement: The product process ends when the construct process ends

When the construct process ends after the start for a different reason than a stop of `run.mjs`, `run.mjs` SHALL stop the Godot application and end with the exit code of the construct process (1 for a signal).

#### Scenario: The construct process ends

- **WHEN** a handler of a script calls `process.exit(3)` while `node run.mjs --godot <path>` runs
- **THEN** the Godot application stops, and `run.mjs` ends with exit code 3

### Requirement: The product process ends when the construct process does not start

When the construct process ends before it sends `listening` for a different reason than a stop of `run.mjs`, `run.mjs` SHALL end with the exit code of the construct process (1 for a signal). When the construct process does not send `listening` before the limit of the start (20 seconds; only a test sets a smaller limit), `run.mjs` SHALL send `SIGKILL` to it, print `wishem: the construct process did not start in <n> seconds`, and end with exit code 1.

#### Scenario: A construct process that ends at the start

- **WHEN** a different program listens on port 4770 and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: port 4770 is in use`, and `run.mjs` ends with exit code 1

#### Scenario: A construct process that does not start

- **WHEN** the construct process sends no `listening` before the limit of the start
- **THEN** `run.mjs` sends `SIGKILL` to it, prints `wishem: the construct process did not start in <n> seconds`, and ends with exit code 1, and no process of the build stays

### Requirement: The construct process stops on a signal

The construct process SHALL register its listeners of `SIGINT` and `SIGTERM` before it reads the model and before it listens. On a signal, the construct process SHALL stop the clock and the hub, close each link, release the port, and end.

#### Scenario: Ctrl+C at the start of the construct process

- **WHEN** the end user presses Ctrl+C while the construct process holds its start before it listens
- **THEN** the construct process ends, `run.mjs` ends with exit code 0, and no port listens

### Requirement: The product process kills a construct process that does not stop

When the construct process does not end in 5 seconds after `run.mjs` sends it a signal, `run.mjs` SHALL send `SIGKILL` to it, print `wishem: the construct process did not stop in 5 seconds`, and end with exit code 1.

#### Scenario: A construct process that does not stop

- **WHEN** the construct process does not end after the signal
- **THEN** after 5 seconds `run.mjs` sends `SIGKILL` to it, prints `wishem: the construct process did not stop in 5 seconds`, and ends with exit code 1, and the port is free

### Requirement: The construct process ends when run.mjs ends

When the IPC channel to `run.mjs` closes, the construct process SHALL stop the clock and the hub, close each link, release the port, and end, so that no process of the build holds the port after `run.mjs` ends. A reaper process that `run.mjs` starts ends a construct process that a handler blocks.

#### Scenario: run.mjs is killed

- **WHEN** a different process sends `SIGKILL` to `run.mjs` only, while the product process runs
- **THEN** the construct process ends, and the port is free

#### Scenario: A handler that blocks

- **WHEN** a handler of a script of the build runs `for (;;) {}`, and a different process sends `SIGKILL` to `run.mjs`
- **THEN** the construct process ends, and the port is free

### Requirement: The product process gives the byte index of the build

When the product build holds `bytes.json`, the construct process `construct.mjs` SHALL read it and SHALL give its entries to the product construct, so that the product construct has the byte index `bytes` and its store checks each hash. With no `bytes.json`, it SHALL start the product construct with no byte index, or with an empty byte index when the scripts of the build have a task. No process of the build SHALL write a file of bytes.

#### Scenario: A build of a product with an asset

- **WHEN** an end user runs `node run.mjs --port 0` in a build that holds `bytes.json` with the entry of `H1`, and `model/state.json` names `H1`
- **THEN** the process starts, and a client of the link gets a `welcome` with the parts `time`, `bytes`, `update`, and `store`, and the part `bytes` holds the entry of `H1`

#### Scenario: A build with no bytes value

- **WHEN** an end user runs `node run.mjs --port 0` in a build of the sample product
- **THEN** a client of the link gets a `welcome` with no part `bytes`

#### Scenario: A build with no bytes value and a task

- **WHEN** an end user runs `node run.mjs --port 0` in a build with no `bytes.json` whose scripts have a task
- **THEN** a client of the link gets a `welcome` with the part `bytes`, and the part `bytes` holds no entry

### Requirement: The construct process serves only the bytes of the build

The construct process SHALL serve the bytes of a hash that `bytes.json` has an entry for, from the asset file of `model/assets/` that the map of the asset files ties to the hash, or else from `bytes/<hash>` of the build, and the bytes that a task put, from memory. It SHALL read a file again at each request, and SHALL serve it only when its bytes have the hash of the path. It SHALL serve the bytes also in a build with no page. It SHALL keep its flags of the permission model.

#### Scenario: A build with no page

- **WHEN** a product build with no `page/` runs, and a client asks for `/bytes/<H1>` and for `/`
- **THEN** the first response has status 200 and the bytes of `H1`, and the second response has status 404

#### Scenario: A changed asset file

- **WHEN** a person writes other bytes in the asset file of `H1` while the product process runs
- **THEN** a request for `/bytes/<H1>` gets status 404

#### Scenario: A build with no bytes

- **WHEN** a product build with no `bytes.json` runs
- **THEN** a request for `/bytes/<H1>` gets status 404 with `Cache-Control: no-store`, and the page and the link work

#### Scenario: A hash of an entity

- **WHEN** an entity of the model has the only `bytes` value with `H2`
- **THEN** a request for `/bytes/<H2>` gets status 200 and the bytes of `H2` from `bytes/<H2>` of the build

#### Scenario: The bytes of a task

- **WHEN** a task of the build puts a PNG with the hash `H3`, which no file of the build holds
- **THEN** a request for `/bytes/<H3>` gets status 200 and the PNG, and after the end of the process no file of the build holds `H3`

### Requirement: The construct process checks the load of the scripts

`node construct.mjs --check` SHALL load the scripts of the build, check them with `checkScripts`, and end. It SHALL read no file of `model/`, start no product construct, and listen on no port. When the scripts load, it SHALL send `{ type: 'loaded' }` over its IPC channel (when it has one), print `wishem: the scripts of the build are loaded`, and end with exit code 0 after the callback of `process.send` ran (also when a package keeps the event loop alive).

#### Scenario: The check of a build of the sample product

- **WHEN** a person runs `node construct.mjs --check` in a build of the sample product
- **THEN** the terminal shows `wishem: the scripts of the build are loaded`, the process ends with exit code 0, and no port listens

#### Scenario: A package that keeps the loop alive

- **WHEN** a script of the build imports a package that starts an interval when it loads, and a parent runs `construct.mjs --check` with an IPC channel
- **THEN** the parent gets `loaded` and the process ends with exit code 0

### Requirement: A failed load check gives the error and its stack

When the load of `construct.mjs --check` fails, the process SHALL send `{ type: 'load-failed', text, stack }` over its IPC channel (when it has one), print `wishem: the scripts of the build cannot be loaded: <text>`, and end with exit code 1. `text` SHALL be `errorText` of the error. `stack` SHALL be the `stack` string of the error, or an empty string when it is not a string or when its read throws.

#### Scenario: A script that fails at the load

- **WHEN** a script of the build throws `Error('boom')` when it loads, and a parent process runs `construct.mjs --check` with an IPC channel
- **THEN** the parent gets `load-failed` with the text `boom` and a stack that names `construct.mjs`, and the process ends with exit code 1

#### Scenario: A thrown value with a stack that throws

- **WHEN** a script of the build throws a value whose `stack` getter throws
- **THEN** the parent gets `load-failed` with an empty `stack`, and the process ends with exit code 1

### Requirement: The start of the time

A run of a build with a page and with no `--godot` SHALL wait for the player: the part `time` SHALL start with `running` `false`, and the process SHALL print `wishem: the game waits for Start on the page` before the line of the page. A run of a build with no page, and a run with `--godot`, SHALL start with `running` `true` when `--paused` is not given.

#### Scenario: A build with a page

- **WHEN** the end user runs `node run.mjs --port 0` in a build with a page, and no input arrives for 1500 milliseconds
- **THEN** the part `time` holds 0 ticks with `running` `false`

#### Scenario: A build with no page

- **WHEN** the end user runs `node run.mjs --port 0` in a build with no page
- **THEN** the terminal shows no line `wishem: the game waits for Start on the page`, and a client of the link gets an `applied` event of `time/advance` with no input of its own

#### Scenario: A build with a page and Godot

- **WHEN** the end user runs `node run.mjs --godot <path>` in a build with a page and a Godot pack
- **THEN** the terminal shows no line `wishem: the game waits for Start on the page`, and the part `time` has `running` `true`

#### Scenario: Start through the link

- **WHEN** a build with a page waits for the player, and a client of the link sends `time/set-running` with `running` `true`
- **THEN** the hub accepts the input, and the clock sends ticks

### Requirement: The time pauses when the last page closes

A run that waits for the player SHALL count the links whose output subsystem has an ID of the form `product-page-<16 hexadecimal digits>-view`. When that count becomes 0 and `running` is `true`, the construct process SHALL send `time/set-running` with `running` `false` from its input subsystem `product-process`. A link of a different client SHALL NOT change the count.

#### Scenario: The only page closes

- **WHEN** a page link started the time, and that link closes
- **THEN** the part `time` gets `running` `false` from the source `product-process`, and the count of ticks stops

#### Scenario: Two pages

- **WHEN** two page links are open, the time runs, and one of them closes
- **THEN** the time still runs

#### Scenario: A client that is not a page

- **WHEN** a page link started the time, a client with the output subsystem `test-viewer` is open, and the page link closes
- **THEN** the part `time` gets `running` `false`

#### Scenario: A refused hello

- **WHEN** a page link is not open, and the hub refuses a hello after it attached the view subsystem of that hello
- **THEN** the construct process sends no `time/set-running` input, and a time that a client with another ID started stays `running` `true`

#### Scenario: No pause with Godot

- **WHEN** `node run.mjs --godot <path>` runs a build with a page, a page link opens, and that link closes
- **THEN** the time still runs

### Requirement: A page during the start

A page link that the hub accepts before `update/start` SHALL count like each other page link. A `time/set-running` from it SHALL apply in the order of arrival, and the scripts SHALL get `start` one time.

#### Scenario: Start before update/start

- **WHEN** a test holds the start of the scripts, a page link sends `time/set-running` with `running` `true`, and the test then releases the hold
- **THEN** the handler of `start` runs one time, and the clock sends ticks

#### Scenario: A page that closes before update/start

- **WHEN** a test holds the start of the scripts, a page link sends `time/set-running` with `running` `true` and then closes, and the test then releases the hold
- **THEN** the part `time` has `running` `false`, and the handler of `start` runs one time

### Requirement: The construct process knows the Godot application

`run.mjs` SHALL pass the flag `--godot` to `construct.mjs` when the end user gives `--godot <path>`, and SHALL NOT pass it otherwise.

#### Scenario: The arguments of the construct process

- **WHEN** the end user runs `node run.mjs --port 0 --godot <path>`
- **THEN** `construct.mjs` gets the arguments `--port 0 --godot`, and with no `--godot` it gets `--port 0`

### Requirement: A product build runs its tasks in a task process

`run.mjs` SHALL start `construct.mjs --tasks` as the task process of the build at the first task, with the flags of the construct process, and SHALL kill it when `run.mjs` ends. The task process SHALL serve no link and SHALL load only the scripts that `construct.mjs` bundles. The construct process SHALL attach the task runner before `update/start`, and `run.mjs` SHALL pass the task messages between the two processes.

#### Scenario: A build with a task

- **WHEN** the end user runs `node run.mjs` of a build whose product script has a task that fetches a PNG from the local service, and a client sends its custom event through the link
- **THEN** the service logs one request, the field holds the hash, `/bytes/<hash>` gives the PNG, and the build folder has no new file

#### Scenario: No task process with no task

- **WHEN** a build has no task, and the end user runs `node run.mjs`
- **THEN** no process `construct.mjs --tasks` starts

### Requirement: The bytes of a task of a build stay in memory

`bytes.put` of a task of a build SHALL keep the bytes in the memory of the construct process for the life of the process, add the entry to the byte index, and write no file. A build with no `bytes.json` whose scripts have a task SHALL start its construct with an empty byte index, so a put can add its entry.

#### Scenario: A build with a task and no asset

- **WHEN** the product of the build has a task that puts a PNG and no asset, so the build has no `bytes.json`
- **THEN** the task result applies, and the field holds the hash
