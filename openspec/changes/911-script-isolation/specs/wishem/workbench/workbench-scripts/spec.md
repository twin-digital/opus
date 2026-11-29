# Spec Delta

## MODIFIED Requirements

### Requirement: The workbench script process runs with the permission model

The workbench script process SHALL run with the options of `scriptProcessOptions(folder)`: the flags, the read paths, and the guards of `wishem/scripts/script-isolation`, no write, no child process, no worker thread, and no variable of the workbench process. It SHALL get no `--allow-net`, so on Node.js 25 or later it has no network.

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

#### Scenario: A script opens a connection on Node.js 25 or later

- **WHEN** the workbench runs on Node.js 25 or later, and a workbench script opens a TCP connection to a server of the test on loopback
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`, and the server gets no connection

#### Scenario: A script opens a connection on Node.js 24

- **WHEN** the workbench runs on Node.js 24, and a handler of `changed` of a workbench script calls `net.connect` with the port of a server of the test on loopback
- **THEN** the part `update` holds a fault whose message is `ERR_ACCESS_DENIED: A script has no network.`, and the server gets no connection

#### Scenario: A script reads a package of the workbench

- **WHEN** a workbench script reads `package.json` of `@thrashplay/wishem-construct-manager`
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`

#### Scenario: The flags for each version of Node.js

- **WHEN** `scriptProcessOptions` runs for the version `24.16.0` and for the version `26.1.0`
- **THEN** the two lists of flags are equal, hold `--permission` and `--disable-sigusr1`, and have no `--allow-net`
