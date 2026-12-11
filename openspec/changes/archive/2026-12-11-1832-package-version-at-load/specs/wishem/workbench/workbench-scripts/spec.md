## ADDED Requirements

### Requirement: The base version of a package added after the start of the workbench scripts

For a package that `workbench/node_modules` did not link at the start of the workbench script process, the base version of the restart check SHALL be the version that `workbench/node_modules` links when the workbench handles the first scan of the process after the install. A scan while a task runs, or while the part `update` holds a fault, SHALL also set the base. A new process SHALL have its own base versions.

#### Scenario: A package added after the start changes after a load in a task

- **WHEN** the read paths of the process hold `node_modules/.pnpm`, an install adds `crc` 1.0.0, a task of the task process runs, a person changes `AppBar.ts` to import `crc`, the task ends, an install changes `crc` to 2.0.0, and a person then saves `AppBar.ts`
- **THEN** the workbench script process has a new process id, the terminal shows `wishem: the workbench scripts started again in the process <pid> to load crc.`, and the scripts import `crc` 2.0.0

#### Scenario: A package added after the start that does not change

- **WHEN** the read paths of the process hold `node_modules/.pnpm`, an install adds `crc` 1.0.0, a person changes `AppBar.ts` to import `crc`, and a person then saves `AppBar.ts` again
- **THEN** the process id does not change

#### Scenario: The new process after a restart

- **WHEN** the workbench script process started again to load `crc` 2.0.0, and a person then saves `AppBar.ts`
- **THEN** the process id does not change
