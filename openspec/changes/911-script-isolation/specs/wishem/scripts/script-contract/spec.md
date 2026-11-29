# Spec Delta

## MODIFIED Requirements

### Requirement: A reloaded script reaches no file, no process, and no secret

A script that a script process loads again while it runs SHALL run in the same script process as the scripts of its start, under the same permission model, with the same network and process guards, and with the same environment. The reload SHALL add no `--allow-*` flag and no variable. Each scenario of "A script reaches no file, no process, and no secret" SHALL also be true for the code of a reload. The script process of a product construct is its product script process.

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

- **WHEN** the product script process of a product construct loads its scripts again
- **THEN** `process.execArgv` of the product script process is the same as at its start, and `process.permission.has('child')`, `process.permission.has('worker')`, and `process.permission.has('fs.write')` are `false`

#### Scenario: A reloaded handler opens a connection

- **WHEN** a product construct runs, and a person changes a script so that its handler of `reload` calls `net.connect` with the port of a server of the test
- **THEN** the part `update` holds a fault of the event `reload` whose message is `ERR_ACCESS_DENIED: A script has no network.`, and the server gets no connection
