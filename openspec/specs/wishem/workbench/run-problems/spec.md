# wishem/workbench/run-problems Specification

## Purpose

Defines the problems of the run in the problems panel of the workbench page: the rows that the page makes from the stage link and from the run state, their values, when they leave, and the rules that keep them free of paths and stacks.

## Requirements

### Requirement: The page makes the rows of the run

The page SHALL make the rows of the run from the parts `update` and `tasks` of the stage link and from the part `product` of the workbench, and SHALL add them to the problems panel. The workbench process SHALL NOT keep them. With no stage link, or with the stage state `off`, the page SHALL make no row of the stage link. With the stage state `down`, the rows of the last parts SHALL stay.

#### Scenario: No run

- **WHEN** the product does not run
- **THEN** the panel holds no row of the source `run` and no row of the source `task`

### Requirement: A fault of a script is a row

While the part `update` holds a fault, the panel SHALL show one row with the severity `error`, the source `run`, the message `The script <script> failed at the event <event>: <message>`, and the line of the fault when it has one. When the fault has an entity, the row SHALL have the file `<script>.ts` and the thing of the kind `component` with the label `Entity <short ID> · <label of the type>`. The row SHALL leave when the fault is cleared, and when the product stops.

#### Scenario: A script throws at a custom event

- **WHEN** the product runs, and the handler of the custom event `boom` of the script `Bomb` throws `new Error('boom')` at line 4 of `Bomb.ts`
- **THEN** the panel shows a row with `Error`, `The script Bomb failed at the event boom: boom`, `Bomb.ts`, `4`, and `Entity <short ID> · Bomb`, and the tab counts one more error

#### Scenario: Resume after a repair

- **WHEN** the panel shows the row of the fault, the person saves a repaired `Bomb.ts`, and presses Resume
- **THEN** the row leaves, and the tab counts one error less

#### Scenario: Stop while a fault is held

- **WHEN** the panel shows the row of the fault, and the person presses Stop
- **THEN** the row leaves

#### Scenario: A fault with no entity

- **WHEN** the script host of the product gives a fault with the entity `''`
- **THEN** the panel shows the row with `Error` and the message, with no file and no thing

### Requirement: A script that waits is a row

For each script that waits for a field, the panel SHALL show one row with the severity `warning`, the source `run`, the text of the callout `Script waits`, the file `<script>.script.json`, no line, and the thing of the kind `component-type` with the label of the component type. The row SHALL leave when the script no longer waits.

#### Scenario: A field that the component type does not have

- **WHEN** the product runs, and the sidecar of the script `Wait` names a field that the component type `Wait` does not have
- **THEN** the panel shows a row with `Warning`, the text that names the field, `Wait.script.json`, and `Wait`; the code check adds its own warning row for the same sidecar, so the tab counts two warnings

#### Scenario: The field comes back

- **WHEN** the panel shows the row of `Wait`, and the person adds the field to the definition of `Wait`
- **THEN** the row leaves

### Requirement: A task that fails is a row

For each entry of the part `tasks` with the status `failed`, the panel SHALL show one row with the severity `error`, the source `task`, the message `The task of the script <script> failed: <error>` (or `The task of the script <script> failed.` with no error), the file `<script>.ts`, and the thing of the kind `component`. The row SHALL leave when the entry has a different status, and when the product stops. The status `interrupted`, and a task that its view stopped, SHALL give no row.

#### Scenario: A task throws

- **WHEN** the task of the script `Job` throws `new Error('The task failed on purpose.')`
- **THEN** the panel shows a row with `Error`, `The task of the script Job failed: The task failed on purpose.`, `Job.ts`, and `Entity <short ID> · Job`

#### Scenario: Stop after a failed task

- **WHEN** the panel shows the row of the failed task, and the person presses Stop
- **THEN** the row leaves

#### Scenario: A task that its view stops

- **WHEN** the task of the script `Job` runs, and the view of `Job` stops it
- **THEN** the panel shows no row for the task, and the tab count does not change

### Requirement: The run state Failed is a row

When the entry `play` of the part `constructs` has the status `failed` and a message, the panel SHALL show one row with the severity `error`, the source `run`, and that message, with no file and no thing, except when a different row holds the same fault: after each path in the two texts becomes its last name, its message is in the message of the entry, and its file, when it has one, is also in it. The row SHALL leave when the entry leaves the status `failed`.

#### Scenario: A product that cannot start

- **WHEN** the start of the product construct fails with a message that no other row holds
- **THEN** the panel shows one row `Error` with that message, and the run tool shows `Failed` with the same message

#### Scenario: A fault that a different row holds

- **WHEN** the run state is `Failed` with the message `Count.ts: the code file cannot be loaded: X`, and a row of the file `Count.ts` has the message `the code file cannot be loaded: X`
- **THEN** the panel shows no second row for the run state

### Requirement: No row of the run holds a path or a stack

No row of the run SHALL hold an absolute path, a `file://` URL, the query `?load=`, or the text of a stack. Each absolute path in a message SHALL become its last name. The page SHALL add no row for `reloadError` of the part `update`.

#### Scenario: A message with a path

- **WHEN** a handler throws an error with the message `cannot open /home/designer/game/data.txt`
- **THEN** the row has the message `The script <script> failed at the event <event>: cannot open data.txt`

#### Scenario: A failed reload

- **WHEN** the product runs, and a save gives `reloadError` in the part `update`
- **THEN** the page adds no row for it, and the run tool shows the callout `The scripts cannot be loaded again: ...` as before

### Requirement: The callouts of the run stay

The callout of a fault, the badge `Script error`, Resume, and the callout `Script waits` SHALL stay as they are with the rows of the run.

#### Scenario: A fault

- **WHEN** a script throws while the product runs
- **THEN** the run tool shows the callout of the fault and Resume, the inspector shows the badge `Script error`, and the panel shows the row

### Requirement: The style guide shows the rows of the run

The group `problems` of the style guide SHALL have the specimen "Problems, rows of the run": a fault with a line, a failed task, a script that waits, and the row of the run state `Failed`, in the light theme and in the dark theme.

#### Scenario: The specimen

- **WHEN** a person opens the group `problems` of the style guide
- **THEN** the specimen "Problems, rows of the run" shows four rows, with the line `4` in the row of the fault
