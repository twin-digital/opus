# Spec Delta

## MODIFIED Requirements

### Requirement: The workbench script process runs with the permission model

The workbench script process SHALL run with the options of `scriptProcessOptions(folder, { link: false, net: true })`: the read paths of "Each process that loads product scripts runs with the permission model" (`wishem/workbench/construct-manager`) with the scripts folder, no write, no child process, no worker thread, and no variable of the workbench process. On Node.js 25 or later, the process SHALL get `--allow-net`, so a workbench task can use the network.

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

- **WHEN** a workbench script opens a TCP connection to a server of the test on loopback and listens to the event `error` of the socket
- **THEN** the server gets the connection on Node.js 24 and on Node.js 25 or later, and the socket has no `ERR_ACCESS_DENIED`

#### Scenario: A task opens a connection

- **WHEN** a workbench task fetches a URL of a server of the test on loopback
- **THEN** the server gets the request, and the task result holds the answer

#### Scenario: The flags for each version of Node.js

- **WHEN** `scriptProcessOptions` runs with `link` `false` and `net` `true` for the version `24.16.0` and for the version `26.1.0`
- **THEN** only the flags for `26.1.0` have `--allow-net`

## ADDED Requirements

### Requirement: A workbench task runs in the workbench script process

The task runner of the workbench construct SHALL run each workbench task in the workbench script process, with the code of the version of its mark, and SHALL NOT load the code in the workbench process. `bytes.put` SHALL store the bytes in the hidden store and the byte index of each store of the workbench construct (`store`, and with a product also `product`). `bytes.get` SHALL read the hidden stores. The terminal SHALL show one line when a task starts and one when it ends.

#### Scenario: A workbench task with the network

- **WHEN** a workbench script has `generate: task(...)` that fetches a PNG from the local service, puts it, and returns `{ image: hash }`, and a view sends `update/send` with `generate`
- **THEN** the service logs one request, `.wishem/blobs/<hash>` of the workbench model folder exists, the field holds the hash, and the terminal shows `wishem: the task generate of <component> started` and `wishem: the task generate of <component> ended`

#### Scenario: A handler call during a task

- **WHEN** a task waits for the service, and the clock sends ticks
- **THEN** each tick applies in its call limit, and the task result applies later

### Requirement: A task of a script process that stops fails

When the workbench script process goes down while a task works, the runner SHALL send a task result with the error of the failure of the process for each task that it runs.

#### Scenario: The script process ends during a task

- **WHEN** a task works, and the workbench script process ends with a signal
- **THEN** the entry of the task is `failed`, and its error names the end of the workbench script process
