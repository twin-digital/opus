## MODIFIED Requirements

### Requirement: Each process that loads product scripts runs with the permission model

`childProcessLauncher` and `checkProductScripts` SHALL start each process with `--permission`, one `--allow-fs-read` for the real folder of each package that the process can import, one for the folder of the scripts, the package read paths of a project, and no other `--allow-*` flag and no variable in the environment, except as the next requirement says. A script that reads a file outside these folders, writes a file, or starts a process or a worker SHALL get `ERR_ACCESS_DENIED`.

#### Scenario: A handler reads a file

- **WHEN** a test writes a secret text to a file in a new temporary folder, the handler of `start` of a script reads that file, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`, and no field of the store holds the secret text

#### Scenario: A handler starts a child process

- **WHEN** the handler of `start` of a script calls `spawnSync('node', ['--version'])`, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`

#### Scenario: A handler reads an inherited secret

- **WHEN** the workbench process has the environment variable `WISHEM_TEST_SECRET`, the handler of `start` of a script writes `process.env.WISHEM_TEST_SECRET ?? 'none'` into a text field, and an input subsystem starts `play`
- **THEN** the field holds `none`

#### Scenario: A script reads a file when the check loads it

- **WHEN** a script reads the secret file of a test at the top level of its code file, and the check of the product scripts runs
- **THEN** the result of the check is `ok: false` with the reason `scripts` and a message that names the code file and holds `ERR_ACCESS_DENIED`

#### Scenario: The flags of a product construct process

- **WHEN** the construct manager starts `play`
- **THEN** `process.execArgv` of the process of `play` holds `--permission`, `--allow-net`, and `--allow-fs-read` flags and no other flag, and `process.permission.has('child')`, `process.permission.has('worker')`, and `process.permission.has('fs.write')` are `false` in that process

#### Scenario: A handler starts a worker thread

- **WHEN** the handler of `start` of a script calls `new Worker(...)` of `node:worker_threads`, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`

#### Scenario: A handler writes a file

- **WHEN** the handler of `start` of a script writes a file in the folder of the product scripts, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`, and the file does not exist

#### Scenario: The read paths are the real folders of the packages

- **WHEN** `scriptProcessOptions` makes the read paths in a checkout of the repository
- **THEN** each read path is the real path of a package folder or of the folder of the product scripts, and no read path is the model folder, the home folder, or the root of the repository

#### Scenario: The installed workbench grants its node_modules folder

- **WHEN** `scriptProcessOptions` makes the read paths and the `package.json` of `@thrashplay/wishem-construct-manager` is in a `node_modules` folder and has no `dependencies` field
- **THEN** the read paths hold the real path of that `node_modules` folder, and no read path is a folder above it

#### Scenario: A product construct process ends when its parent is killed

- **WHEN** a test runs `childProcessLauncher` in a child process with a script whose handler is `for (;;) {}`, the construct is running, and the test sends `SIGKILL` to that parent process
- **THEN** the product construct process ends within 5 seconds
