## MODIFIED Requirements

### Requirement: A package that an install adds after the start of a script process does not load in it

A process with the slot read paths SHALL read only the slot folders of its start. When the load of a script fails because it reads a package folder of its own side that is not in its read paths, the message of the load SHALL be `<file>: the code file cannot be loaded: ` and a text that names the package and what happens next.

#### Scenario: A workbench script and a new package

- **WHEN** the workbench script process cannot start again (see `wishem/workbench/workbench-scripts`), and a workbench script `AppBar.ts` imports `png`, which an install added after the start of the process
- **THEN** the message of the load is `AppBar.ts: the code file cannot be loaded: The package png was installed after the start of the workbench scripts. Restart the workbench to load png.`

#### Scenario: A product script and a new package while a task runs

- **WHEN** a task of `play` runs, and a product script `Count.ts` imports `noise`, which an install added after the start of `play`
- **THEN** the message of the load is `Count.ts: the code file cannot be loaded: The package noise was installed after the start of play. Play starts again to load noise when no task runs and no fault is held.`

#### Scenario: A product script and a new package in a play-test

- **WHEN** a play-test launch loads a product script `Count.ts` that imports `noise`, and the read paths of the launch do not include the package folder of `noise`
- **THEN** the launch fails with the message `Count.ts: the code file cannot be loaded: The package noise was installed after the start of the play-test. Start the play-test again to load noise.`, and the message does not contain `Play starts again`

#### Scenario: A product script and a new package in the check of the product scripts

- **WHEN** the check of the product scripts loads a product script `Count.ts` that imports `noise`, and the read paths of the check do not include the package folder of `noise`
- **THEN** the check gives `reason: 'scripts'` with the message `Count.ts: the code file cannot be loaded: The package noise was installed after the start of the check. Check the scripts again to load noise.`, and the message does not contain `Play starts again`
