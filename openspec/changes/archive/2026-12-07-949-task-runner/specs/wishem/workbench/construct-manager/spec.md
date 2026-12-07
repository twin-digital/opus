# Spec Delta

## MODIFIED Requirements

### Requirement: The network flag and the Windows variable of a process that loads product scripts

On Node.js 25 or later, `scriptProcessOptions` SHALL add `--allow-net` for a product construct process, because the process serves its link, and for a process with the option `net` (a task process), and SHALL NOT add it for a check or for the workbench script process. On Windows, the environment SHALL hold `SystemRoot` of the process that starts it, and no other variable.

#### Scenario: The flags for each version of Node.js

- **WHEN** `scriptProcessOptions` makes the flags for Node.js `24.16.0` and for Node.js `26.1.0`, for a product construct process and for a check
- **THEN** only the flags of a product construct process for `26.1.0` hold `--allow-net`, and each list holds `--permission` and only `--allow-fs-read` flags other than that

#### Scenario: The flags of a process with the option net

- **WHEN** `scriptProcessOptions` makes the flags with `link` `false` and `net` `true` for Node.js `26.1.0` and for Node.js `24.16.0`
- **THEN** only the flags for `26.1.0` hold `--allow-net`, and with `net` `false` neither list holds it

#### Scenario: The environment on Windows

- **WHEN** `scriptProcessOptions` makes the environment on Windows, and the parent environment has `SystemRoot` and `WISHEM_TEST_SECRET`
- **THEN** the environment holds only `SystemRoot`, and on Linux it holds no variable

## ADDED Requirements

### Requirement: A task runs only in a task process

Task code SHALL run only in a task process, never in a process that holds the hub or a link. A task process SHALL run with the options of `scriptProcessOptions(folder, { link: false, net: true })`: the permission model, the read paths of its scripts folder, no write, no child process, no worker thread, no variable, and `--allow-net` on Node.js 25 or later. It SHALL serve no link and SHALL have no connection to the hub. It SHALL get only the task request and a byte channel to its parent.

#### Scenario: A reference to a target store

- **WHEN** a task process starts with `targets` that name a target store, and a task calls `ref` for a reference into that store
- **THEN** `ref` gives the same result as in a task that runs in the construct itself

#### Scenario: A task uses the network

- **WHEN** a task process runs a task that fetches a PNG from the local service on Node.js 26
- **THEN** the service logs one request, and the outcome holds the hash of the put

#### Scenario: The network on Node.js 24

- **WHEN** the test of the network grant runs on Node.js 24
- **THEN** the test is skipped with the reason `Node.js 24 has no network permission.`

### Requirement: The parent of a task process starts it, ends it, and filters its warning

The parent SHALL start a task process at its first task and SHALL kill it when the parent closes. When the task process ends, each open task SHALL fail, and the next task SHALL start a new task process. The parent SHALL drop the `ExperimentalWarning` line of `--allow-net` and the line after it from the standard error of the task process.

#### Scenario: The warning of the flag

- **WHEN** a task process starts on Node.js 26
- **THEN** the lines of its standard error that the parent passes on hold no `ExperimentalWarning`

#### Scenario: The task process ends during a task

- **WHEN** a task works, and its task process ends with the signal `SIGKILL`
- **THEN** the outcome of the task is the error `The task process ended (SIGKILL).`, and the next task starts a new task process

### Requirement: A task process runs the code of the digest of the mark

A task process SHALL load its scripts folder with the loader of the scripts and SHALL keep each set by its digest. When the folder does not give the digest of the mark, the task SHALL fail.

#### Scenario: The code changed

- **WHEN** the digest of a mark is not the digest of the scripts folder that the task process loads
- **THEN** the task fails with `The code of the script <name> changed before the task ran.`

### Requirement: A product construct runs its tasks

A product construct SHALL have the part `tasks` and SHALL attach the task runner before `update/start`, in its own process. In the workbench, the launcher SHALL start one task process for each product construct process and SHALL pass the task messages between them. The launcher SHALL write the bytes of a put to the hidden store of the product model folder, with no input to the workbench construct. The product construct process SHALL then add the entry with `addBytes`.

#### Scenario: A product task stores a PNG

- **WHEN** a product script has a task that fetches a PNG from the local service and returns `{ image: hash }`, and the stage sends its custom event to the product construct `play`
- **THEN** the field of the product construct holds the hash, `/constructs/play/bytes/<hash>` gives the PNG, `.wishem/blobs/<hash>` of the product model folder exists, and the record of the workbench construct holds no input of the task

#### Scenario: A task on start

- **WHEN** a product script has `start: task(...)`, and the product construct `play` starts
- **THEN** the task runs one time, and its entry is `idle` after the result

#### Scenario: A put that is too large

- **WHEN** a product task puts more than 32 MiB
- **THEN** `bytes.put` rejects with `The bytes are larger than 32 MiB.`, and no file is written

#### Scenario: A step back in the stage

- **WHEN** the task of `play` changed `image` from `H1` to `H2`, and a person steps back in the stage to the `bytes/add` input of the task, after its mark and before its result, and then runs the time again
- **THEN** `image` is `H1`, the entry is `interrupted`, the record of `play` holds `tasks/interrupt`, and the local service gets no new request

### Requirement: The link refuses the inputs of the task runner

Each link that `serveHub` serves SHALL refuse `tasks/result`, `tasks/progress`, and `tasks/interrupt` from a client, with the reason `not-permitted` and the message `The link does not permit the input <type>.` The check SHALL use the type only, so it SHALL hold for each subsystem ID that a client picks, also `task-runner`. The hub SHALL get no input. `tasks/stop` SHALL stay permitted.

#### Scenario: A page sends a task result

- **WHEN** a page client of the link sends `tasks/result` for a working task of `C`
- **THEN** the client gets `not-permitted`, the record holds no input, and the entry of `C` stays `working`

#### Scenario: A client picks the ID task-runner

- **WHEN** a client of the link joins with the subsystem ID `task-runner` and sends `tasks/progress`
- **THEN** the client gets `not-permitted`, and the record holds no input

#### Scenario: A page stops a task

- **WHEN** a page client sends `tasks/stop` for a working task of `C`
- **THEN** the hub accepts the input, and the entry of `C` is `failed` with `The task was stopped.`
