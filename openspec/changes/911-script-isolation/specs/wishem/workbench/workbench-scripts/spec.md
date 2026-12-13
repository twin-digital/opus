# Spec Delta

## REMOVED Requirements

### Requirement: The workbench script process runs with the permission model

**Reason**: "The workbench script process has the isolation of a script process" replaces it. The flags and the network of a script process do not depend on the version of Node.js, and the names of two scenarios of this requirement do.

**Migration**: None. The new requirement holds each scenario of this requirement, with the read paths of `wishem/scripts/script-isolation`.

## ADDED Requirements

### Requirement: The workbench script process has the isolation of a script process

The workbench script process SHALL run with the options of `scriptProcessOptions(folder)`: the flags, the read paths, and the process guard of `wishem/scripts/script-isolation`, no write, no child process, no worker thread, and no variable of the workbench process. It SHALL get no `--allow-net`, so it has no network.

#### Scenario: A script reads a file of the model folder

- **WHEN** a workbench script reads the `state.json` of the model folder of the workbench
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`, and the part `update` holds the fault

#### Scenario: A script reads a secret file

- **WHEN** a workbench script reads a file in a temporary folder that the test made, outside the read paths
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A script writes a file

- **WHEN** a workbench script writes a file in the scripts folder
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`, and the file does not exist

#### Scenario: A script starts a process or a worker

- **WHEN** a workbench script calls `spawnSync` or creates a `Worker`
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A script reads a variable of the workbench process

- **WHEN** the workbench process has the variable `WISHEM_TEST_SECRET`, and a workbench script copies `process.env.WISHEM_TEST_SECRET` into a field
- **THEN** the field has no value

#### Scenario: A script opens a connection

- **WHEN** the top level of a workbench script waits for the result of a TCP connection to a server of the test on loopback, and a handler writes the code of the error into a text field
- **THEN** the field holds `ERR_ACCESS_DENIED`, and the server gets no connection

#### Scenario: A script opens a connection with no listener

- **WHEN** a handler of `changed` of a workbench script calls `net.connect` with the port of a server of the test on loopback, and adds no listener for `error`
- **THEN** the workbench scripts stop with the message `The workbench script process ended with the exit code 1.`, the terminal shows a text that holds `ERR_ACCESS_DENIED`, the workbench continues, and the server gets no connection

#### Scenario: A script reads a package of the workbench

- **WHEN** a workbench script reads `package.json` of `@thrashplay/wishem-construct-manager`
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`

#### Scenario: The flags

- **WHEN** `scriptProcessOptions` makes the flags
- **THEN** the list holds `--permission`, `--disable-sigusr1`, and `--no-experimental-sqlite`, and it has no `--allow-net`
