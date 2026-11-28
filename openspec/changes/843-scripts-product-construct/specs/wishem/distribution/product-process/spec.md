## MODIFIED Requirements

### Requirement: One command runs the product

The command `node run.mjs` in a product build SHALL read and check `model/`, start the product construct with the scripts of the build and a clock with the step of `product.json`, and serve the link at `/link`. With a page, it SHALL serve the files of `page/` on the same port. It SHALL print the name of the product, the counts of the model, the address of the page (with a page), and the address of the link. The time SHALL run from the start.

#### Scenario: The sample product

- **WHEN** the end user runs `node run.mjs` in a build of the sample product with a page
- **THEN** the terminal shows `wishem: product sample-product`, `wishem: 2 component types, 1 entity`, `wishem: page at http://127.0.0.1:4770/`, and `wishem: link at ws://127.0.0.1:4770/link`

#### Scenario: A build with no page

- **WHEN** the end user runs `node run.mjs` in a build with no `page/` folder
- **THEN** the terminal shows no line of a page, and a request to `/` gets status 404

### Requirement: The hub of the product runs in the product process

The hub, the subsystems, and the clock of the product construct SHALL run in the product process. Each renderer SHALL reach the hub through the link. A client of the link SHALL get `welcome` with the parts `time`, `update`, and `store`.

#### Scenario: A client of the link

- **WHEN** a client opens the link of a running product process with one output subsystem
- **THEN** it gets `welcome` with the parts `time`, `update`, and `store`, and an `applied` event after each tick

## ADDED Requirements

### Requirement: A fault of a script pauses the product process

When a handler of a script of the build throws, the product process SHALL record the fault in the part `update`, pause the time, print `wishem: the script <name> failed at the event <event>: <message>`, and continue to serve the link.

#### Scenario: A handler throws

- **WHEN** a build has a script whose handler of `time/advance` throws `Error('boom')`, and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: the script <name> failed at the event time/advance: boom`, the part `time` has `running` `false`, and a client of the link gets `welcome`

### Requirement: The construct process of a product build runs with the permission model

`run.mjs` SHALL start `construct.mjs` with `--permission`, one `--allow-fs-read` for the folder of the build, no other `--allow-*` flag, and an environment with no variable of the shell of the end user. A script that reads a file outside the build, writes a file, starts a child process, or reads an environment variable of the shell SHALL get the error `ERR_ACCESS_DENIED` or no value.

#### Scenario: A script reads a file of the end user

- **WHEN** a build has a script whose handler of `start` reads a file in a temporary folder outside the build, and the end user runs `node run.mjs`
- **THEN** the terminal shows `wishem: the script <name> failed at the event start:` and a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A script starts a child process

- **WHEN** a build has a script whose handler of `start` calls `spawnSync('node', ['--version'])`, and the end user runs `node run.mjs --godot <path>`
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`, and the Godot application starts

#### Scenario: A script reads a variable of the shell

- **WHEN** the shell has the environment variable `WISHEM_TEST_SECRET`, and a script of the build writes `process.env.WISHEM_TEST_SECRET ?? 'none'` into a text field at `start`
- **THEN** a client of the link gets the field with `none`

### Requirement: The product process runs the construct in a child process

The product construct, the scripts, the page server, and the link SHALL run in a child process of `run.mjs`, the construct process (`construct.mjs`). `run.mjs` SHALL load no script, and SHALL start the Godot application with `--godot`. `run.mjs` SHALL send each signal that it gets to the construct process, stop the Godot application, and end when the construct process ends.

#### Scenario: Two processes

- **WHEN** the end user runs `node run.mjs` in a build of the sample product
- **THEN** the hub runs in a child process of `run.mjs`, and `run.mjs` loads no script

#### Scenario: A signal

- **WHEN** the end user presses Ctrl+C while `node run.mjs` runs
- **THEN** the construct process and `run.mjs` end, and no process of the build stays
