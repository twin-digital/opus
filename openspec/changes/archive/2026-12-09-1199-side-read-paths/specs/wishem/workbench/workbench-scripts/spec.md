# Spec Delta

## ADDED Requirements

### Requirement: The workbench script process starts again after an install

At a load of the scripts, the workbench SHALL start a new workbench script process and a new task process when its side has a package whose slot folder the read paths of the process do not hold, no task of the task process runs, and the part `update` holds no fault. The hub, its record, and its parts SHALL stay. The workbench SHALL print `wishem: the workbench scripts started again in the process <pid> to load <names>.`

#### Scenario: A package added to the workbench

- **WHEN** the workbench runs with the version 3 of the scripts, the add of `png` ends, and a person changes `AppBar.ts` to import `bonus` of `png`
- **THEN** the terminal shows the line with the new process id and `png`, the record gets one `update/reload` with the version 4, the part `update` has the version 4, and the next rename adds `bonus`

#### Scenario: The next change after the restart

- **WHEN** a person then changes `AppBar.ts` again
- **THEN** the record gets `update/reload` with the version 5, and the process id does not change

#### Scenario: A changed version of a workbench package

- **WHEN** the workbench script process loaded `png` 1.0.0 at its start, an install changes `png` to 2.0.0, and a person then saves `AppBar.ts`
- **THEN** the workbench script process has a new process id, the terminal shows the line with `png`, and the scripts import `png` 2.0.0

#### Scenario: A task runs at the load

- **WHEN** a task of the task process runs, the add of `png` ends, and a person changes `AppBar.ts` to import `png`
- **THEN** the process id does not change, and the part `update` holds `reloadError` with `AppBar.ts: the code file cannot be loaded: The package png was installed after the start of the workbench scripts. Restart the workbench to load png.`

#### Scenario: The first load after the task

- **WHEN** the task then ends, and a person saves `AppBar.ts` again
- **THEN** the workbench script process has a new process id, and the next rename adds `bonus`

#### Scenario: The new process does not load the scripts

- **WHEN** the add of `png` ends, and a person changes `AppBar.ts` to a text that is not correct TypeScript
- **THEN** the terminal shows `wishem: the workbench scripts did not start again: <message>. The earlier process runs.`, the process id does not change, and the part `update` holds `reloadError`

### Requirement: A rewind across a restart of the workbench script process

After a restart, the proxy SHALL give the kept answer for each replayed input from before the restart, and SHALL refuse a replayed input with no kept answer, so that the hub keeps its state. An input at a version of the earlier process SHALL go to the new process, which applies only `update/reload` at such a version (see `wishem/update/update-subsystem`). When an input leaves the part `update` at such a version, the workbench SHALL submit `update/reload` of the set of the new process.

#### Scenario: An undo across the restart

- **WHEN** the restart gave the version 4, a rename gives `renames` `12`, and a client rewinds to the position before the change of `AppBar.ts`
- **THEN** `renames` has the value of that position, the part `update` has the version 3 and then the version 4 of the reload of the set of the new process, the code storage writes the earlier `AppBar.ts`, and the reload of that code gives the version 5

#### Scenario: An input before the reload of the restored code

- **WHEN** after that rewind, and before the reload of the set of the new process, a client renames the title
- **THEN** the result is `invalid` with the problem `The version 3 of the scripts is not loaded in this process.`, and the parts do not change

#### Scenario: A rewind to a position with the code of the disk

- **WHEN** a task ran at the load of `AppBar.ts` with the import of `png` (the part `update` holds `reloadError` at the version 3), the task ended, a save of `AppBar.ts` gave the restart and the version 4, a rename gives `renames` `12`, and a client rewinds to a position between the failed load and the restart
- **THEN** `renames` has the value of that position, the code storage writes no file, the record gets `update/reload` with the version 4 of the set of the new process, and the next rename applies and adds `bonus`
