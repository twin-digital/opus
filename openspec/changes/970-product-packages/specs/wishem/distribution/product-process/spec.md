## ADDED Requirements

### Requirement: The construct process checks the load of the scripts

`node construct.mjs --check` SHALL load the scripts of the build, check them with `checkScripts`, and end. It SHALL read no file of `model/`, start no product construct, and listen on no port. When the scripts load, it SHALL send `{ type: 'loaded' }` over its IPC channel (when it has one), print `wishem: the scripts of the build are loaded`, and end with exit code 0 after the callback of `process.send` ran (also when a package keeps the event loop alive).

#### Scenario: The check of a build of the sample product

- **WHEN** a person runs `node construct.mjs --check` in a build of the sample product
- **THEN** the terminal shows `wishem: the scripts of the build are loaded`, the process ends with exit code 0, and no port listens

### Requirement: A failed load check gives the error and its stack

When the load of `construct.mjs --check` fails, the process SHALL send `{ type: 'load-failed', text, stack }` over its IPC channel (when it has one), print `wishem: the scripts of the build cannot be loaded: <text>`, and end with exit code 1. `text` SHALL be `errorText` of the error. `stack` SHALL be the `stack` string of the error, or an empty string when it is not a string or when its read throws.

#### Scenario: A package that keeps the loop alive

- **WHEN** a script of the build imports a package that starts an interval when it loads, and a parent runs `construct.mjs --check` with an IPC channel
- **THEN** the parent gets `loaded` and the process ends with exit code 0

#### Scenario: A script that fails at the load

- **WHEN** a script of the build throws `Error('boom')` when it loads, and a parent process runs `construct.mjs --check` with an IPC channel
- **THEN** the parent gets `load-failed` with the text `boom` and a stack that names `construct.mjs`, and the process ends with exit code 1

#### Scenario: A thrown value with a stack that throws

- **WHEN** a script of the build throws a value whose `stack` getter throws
- **THEN** the parent gets `load-failed` with an empty `stack`, and the process ends with exit code 1
