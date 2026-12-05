# Spec Delta

## MODIFIED Requirements

### Requirement: The network flag and the Windows variable of a process that loads product scripts

On Node.js 25 or later, `scriptProcessOptions` SHALL add `--allow-net` for a product construct process, because the process serves its link and runs tasks, and for a process with the option `net` (the workbench script process), and SHALL NOT add it for a check. On Windows, the environment SHALL hold `SystemRoot` of the process that starts it, and no other variable.

#### Scenario: The flags for each version of Node.js

- **WHEN** `scriptProcessOptions` makes the flags for Node.js `24.16.0` and for Node.js `26.1.0`, for a product construct process and for a check
- **THEN** only the flags of a product construct process for `26.1.0` hold `--allow-net`, and each list holds `--permission` and only `--allow-fs-read` flags other than that

#### Scenario: The flags of a process with the option net

- **WHEN** `scriptProcessOptions` makes the flags with `link` `false` and `net` `true` for Node.js `26.1.0`
- **THEN** the flags hold `--allow-net`, and with `net` `false` they do not

#### Scenario: The environment on Windows

- **WHEN** `scriptProcessOptions` makes the environment on Windows, and the parent environment has `SystemRoot` and `WISHEM_TEST_SECRET`
- **THEN** the environment holds only `SystemRoot`, and on Linux it holds no variable

## ADDED Requirements

### Requirement: A product construct runs its tasks

A product construct SHALL have the part `tasks` and SHALL attach the task runner after `update/start`, in its own process. In a product construct process of the workbench, `bytes.put` SHALL send the bytes to the workbench process over the IPC channel, which writes them to the hidden store of the product model folder and sends no input to the workbench construct. Then it SHALL add the entry to the byte index of the product construct.

#### Scenario: A product task stores a PNG

- **WHEN** a product script has a task that fetches a PNG from the local service and returns `{ image: hash }`, and the stage sends its custom event to the product construct `play`
- **THEN** the field of the product construct holds the hash, `/constructs/play/bytes/<hash>` gives the PNG, `.wishem/blobs/<hash>` of the product model folder exists, and the record of the workbench construct holds no input of the task

#### Scenario: A put that is too large

- **WHEN** a product task puts more than 32 MiB
- **THEN** `bytes.put` rejects with `The bytes are larger than 32 MiB.`, and no file is written

#### Scenario: A step back in the stage

- **WHEN** the task of `play` ended, and a person steps back in the stage to before its mark and then runs the time again
- **THEN** the local service gets no new request
