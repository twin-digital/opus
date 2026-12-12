# wishem/host-nodejs/cli Specification

## Purpose

Defines the `wishem` command line, which runs a construct in a Node.js process: its commands, its options, its exit codes, and what it prints in the terminal.

## Requirements

### Requirement: One command starts a construct for a model folder

The command `wishem start <folder>` SHALL read the model folder, start one construct with that model, start the server, and print the address of the link. The command SHALL NOT need a web browser. The command SHALL run until it gets an interrupt signal, and then it SHALL stop the construct and the server and stop with exit code 0.

#### Scenario: A correct model

- **WHEN** the designer runs `wishem start ./model` and the model is correct
- **THEN** the command prints the number of component types, the number of entities, and the address of the link, and it continues to run

#### Scenario: The designer stops the command

- **WHEN** the designer sends an interrupt signal to the running command
- **THEN** the server stops and the command stops with exit code 0

#### Scenario: No folder is given

- **WHEN** the designer runs `wishem start` with no folder
- **THEN** the command prints how to use it and stops with a non-zero exit code

### Requirement: The command does not start with a model that is not correct

When the model folder does not exist or the model is not correct at the start, the command SHALL print each problem and SHALL stop with a non-zero exit code. The command SHALL NOT start the server.

#### Scenario: A problem at the start

- **WHEN** the designer runs `wishem start ./model` and `state.json` is not valid JSON
- **THEN** the command prints a problem that names `state.json`, starts no server, and stops with a non-zero exit code

### Requirement: The port can be selected

The default port SHALL be 4747. The option `--port <number>` SHALL select a different port. When the port is in use, the command SHALL print the reason and SHALL stop with a non-zero exit code.

#### Scenario: The default port

- **WHEN** the designer runs `wishem start ./model`
- **THEN** the command prints the address `ws://127.0.0.1:4747/link`

#### Scenario: A selected port

- **WHEN** the designer runs `wishem start ./model --port 5000`
- **THEN** the command prints the address `ws://127.0.0.1:5000/link`

#### Scenario: The port is in use

- **WHEN** a different process uses the port
- **THEN** the command prints that the port is in use and stops with a non-zero exit code

### Requirement: The terminal shows each problem during a run

When the model files are not correct during a run, the command SHALL print each problem, with the file that has the problem, and SHALL continue to run. When the files are correct again, the command SHALL print that the model is correct. The command SHALL print each warning.

#### Scenario: A file that is saved in part

- **WHEN** the command runs and `state.json` is saved with text that is not valid JSON
- **THEN** the terminal shows a problem that names `state.json`, and the command continues to run

#### Scenario: The file is corrected

- **WHEN** `state.json` was not correct, and a person saves a correct `state.json`
- **THEN** the terminal shows that the model is correct

#### Scenario: A warning

- **WHEN** two component types have the same label
- **THEN** the terminal shows the warning

### Requirement: The base workbench starts with one command

The package of the base workbench SHALL have a `start` script that runs `wishem start` on its model folder. The model SHALL hold one component type with the label `AppBar`, which has one string field with the label `title`, and one entity with an `AppBar` component.

#### Scenario: Start the base workbench

- **WHEN** a person runs `pnpm --filter @thrashplay/wishem-workbench start`, and a client opens a link at the printed address
- **THEN** the part `store` of the `welcome` message holds one component type with the label `AppBar` and one entity

### Requirement: The command mounts a product

The option `--product <folder>` of `wishem start` SHALL mount the model of that folder as the store `product`. The command SHALL print the absolute path of the product folder after the line of the model folder, and the counts of the product model after the counts of the model. The usage line SHALL name the option.

#### Scenario: A workbench with the sample product

- **WHEN** the designer runs `wishem start /tmp/a4-model --product /tmp/a4-product`, and the two folders are correct
- **THEN** the command prints `wishem: model /tmp/a4-model`, `wishem: product /tmp/a4-product`, `wishem: 1 component type, 1 entity`, `wishem: product: 4 component types, 1 entity`, and the address of the link, in this order

#### Scenario: The usage line

- **WHEN** the designer runs `wishem start` with no folder
- **THEN** the command prints `usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]` and stops with exit code 2

### Requirement: The command does not start with a product that is not correct

When the product folder does not exist or its model is not correct at the start, the command SHALL print each problem with the absolute path of its file, SHALL start no server, and SHALL stop with a non-zero exit code. When the product folder is the model folder, the command SHALL print that the two folders are the same folder and SHALL stop with exit code 1.

#### Scenario: A product file that is not valid JSON

- **WHEN** the designer runs `wishem start /tmp/a4-model --product /tmp/a4-product`, and `/tmp/a4-product/state.json` is not valid JSON
- **THEN** the command prints a line that starts with `wishem: problem in /tmp/a4-product/state.json:1:` and ends with `: the text is not valid JSON`, and the line `wishem: the model is not correct, so the hub did not start`, and stops with exit code 1

#### Scenario: The same folder

- **WHEN** the designer runs `wishem start /tmp/a4-model --product /tmp/a4-model`
- **THEN** the command prints `wishem: the product folder and the model folder are the same folder`, starts no server, and stops with exit code 1

#### Scenario: An empty value

- **WHEN** the designer runs `wishem start /tmp/a4-model --product ""`
- **THEN** the command prints the usage line and stops with exit code 2

### Requirement: The command runs the product constructs of the construct list

With `--product`, the construct of `wishem start` SHALL hold the construct list as the part `constructs`, and the command SHALL attach the construct manager to its hub. Each requirement of `wishem/workbench/construct-list` and `wishem/workbench/construct-manager` SHALL apply to the command as to the workbench. The command SHALL print each line of the construct manager. With no `--product`, the joined state SHALL have no part `constructs`.

#### Scenario: A start through the link of the command

- **WHEN** the command runs with `--product`, and a client of its link sends `constructs/start` for `play`
- **THEN** the terminal shows `wishem: construct play runs in the process <pid>` and `wishem: construct play runs, link at ws://127.0.0.1:<port>/link`, the entry `play` of the part `constructs` has the status `running` and that address, and a client of that address gets a `welcome` with the parts `time` and `store`

#### Scenario: A pause, a step, and a step back through the link of the command

- **WHEN** `play` runs, and a client of the link of the command sends `constructs/send` with `time/set-running` `false`, then `constructs/send` with `time/advance`, then `constructs/rewind` with 1 tick
- **THEN** the part `time` of `play` has `running` `false` and the tick count from before the step

#### Scenario: A hand edit of the product folder reaches a product construct

- **WHEN** `play` runs, and a person saves the `state.json` of the product folder with a new color
- **THEN** the store of `play` has the new color, and the store `product` of the command has the new color

#### Scenario: No product

- **WHEN** the designer runs `wishem start ./model` with no `--product`, and a client sends `constructs/start`
- **THEN** the `welcome` of the link has no part `constructs`, and the input is refused

### Requirement: A fault of a product construct does not stop the command

When a product construct process ends or does not answer, the command SHALL continue to run and SHALL serve its link. The construct manager SHALL report the status `failed` with the message.

#### Scenario: A behavior ends its process

- **WHEN** a handler of a script of `play` calls `process.exit(3)`
- **THEN** the terminal shows `wishem: construct play failed: The process of the construct ended with the exit code 3.`, the entry `play` has the status `failed`, a new client of the link of the command gets a `welcome`, and a stop and a start of `play` give the status `running` again

### Requirement: The command stops each product construct

When the command gets an interrupt signal, it SHALL stop each product construct before it stops its own construct, and then stop with exit code 0. When the command process ends for each other cause, also `SIGKILL`, no product construct process SHALL stay.

#### Scenario: An interrupt signal

- **WHEN** `play` runs, and the designer sends an interrupt signal to the command
- **THEN** the terminal shows `wishem: construct play stopped`, the command stops with exit code 0, and the process of `play` ended

#### Scenario: The command process gets SIGKILL

- **WHEN** `play` runs, and the command process gets `SIGKILL`
- **THEN** 2 seconds later the process of `play` ended, and its address refuses a connection

### Requirement: The command has the subcommand build

The `wishem` command SHALL have three subcommands: `start`, `build`, and `test`. The usage lines SHALL name all three. The specification `wishem/distribution/product-build` gives the behavior of `build`. A different subcommand, or no subcommand, SHALL print the usage lines and end with exit code 2.

#### Scenario: The usage line

- **WHEN** the designer runs `wishem` with no argument
- **THEN** the command prints usage lines that name `wishem start`, `wishem build`, and `wishem test`, and ends with exit code 2

#### Scenario: A subcommand that is not known

- **WHEN** the designer runs `wishem run ./model`
- **THEN** the command prints the usage lines and ends with exit code 2

### Requirement: The count line names the assets

The line of the counts of a model SHALL give the number of component types and the number of entities. When the model has one asset or more, the line SHALL also give the number of assets, after the number of entities. A model with no asset SHALL give the line with no assets in it.

#### Scenario: A product with one asset

- **WHEN** the designer runs `wishem start ./model --product ./product`, and the product model has 4 component types, 1 entity, and 1 asset
- **THEN** the command prints `wishem: product: 4 component types, 1 entity, 1 asset`

#### Scenario: Two assets

- **WHEN** the model has 1 component type, 1 entity, and 2 assets
- **THEN** the count line is `wishem: 1 component type, 1 entity, 2 assets`

#### Scenario: No asset

- **WHEN** the product model is the model of the sample product
- **THEN** the command prints `wishem: product: 4 component types, 1 entity`

### Requirement: The command loads the product scripts in each product construct

The option `--product-scripts <folder>` of `wishem start` SHALL name the folder of the scripts of the product, relative to the folder of the command process. The command SHALL print `wishem: product scripts <absolute path>` after the line of the product folder. Each product construct process SHALL load the scripts at its start. The command process SHALL NOT load them. With no option, a product construct SHALL run no script.

#### Scenario: The scripts run in a product construct

- **WHEN** the designer runs `wishem start ./model --product ./product --product-scripts ./scripts`, `./scripts` holds the scripts of the sample product, and a client sends `constructs/start` for `play`
- **THEN** the count of `play` grows at each tick

#### Scenario: The command process does not load a script

- **WHEN** the command runs with `--product-scripts` and a script that writes `pid <process.pid>` with `console.log` when it loads, and a client starts `play`
- **THEN** before the line of the link, the terminal shows `wishem: check: pid <pid>` with a `<pid>` that is not the ID of the command process, and after the start of `play`, the terminal shows `wishem: construct play: pid <pid>` with the process ID of `play`

#### Scenario: A new version of a script after a stop and a start

- **WHEN** `play` runs, a person changes a script, and a client sends `constructs/stop` and then `constructs/start` for `play`
- **THEN** `play` runs in a new process and runs the new handlers

#### Scenario: No product scripts

- **WHEN** the command runs with `--product` and no `--product-scripts`, and a client starts `play`
- **THEN** `play` runs with no script, and its count does not change

### Requirement: The command does not start with product scripts that cannot be used

When the product scripts cannot be used, the command SHALL print the reason, SHALL start no server, and SHALL stop with a non-zero exit code. The check SHALL run in a child process. It SHALL fail when the child process does not start to load the scripts in 20 seconds, or gives no answer in 5 seconds after it starts to load them. The command SHALL print each line that the child process of the check writes, after the text `wishem: check: `.

#### Scenario: No product folder

- **WHEN** the designer runs `wishem start ./model --product-scripts ./scripts`
- **THEN** the command prints `wishem: --product-scripts needs --product` and the usage line, and stops with exit code 2

#### Scenario: An empty value

- **WHEN** the designer runs `wishem start ./model --product ./product --product-scripts ""`
- **THEN** the command prints the usage line and stops with exit code 2

#### Scenario: A folder that does not exist

- **WHEN** the designer runs the command with `--product-scripts ./missing`, and the folder does not exist
- **THEN** the command prints `wishem: the product scripts folder <absolute path> does not exist` and stops with exit code 1

#### Scenario: Scripts that are not correct

- **WHEN** a sidecar of `--product-scripts` has no prop map
- **THEN** the command prints `wishem: the product scripts are not correct: Count.script.json: the sidecar has no prop map. Run the generator to write it.` and stops with exit code 1

#### Scenario: A script that does not end at the check

- **WHEN** a script of `--product-scripts` does not end when it loads
- **THEN** at most 7 seconds after the check starts to load the scripts, the command prints `wishem: the product scripts <absolute path> cannot be loaded: The check did not end in 5 seconds.`, starts no server, stops with exit code 1, and no child process stays

### Requirement: wishem start loads a changed script again

With `--product-scripts`, each product construct of `wishem start` SHALL load a changed script while it runs, as the construct manager of the workbench does. The command process SHALL NOT load the scripts.

#### Scenario: A change while play runs

- **WHEN** `wishem start ./model --product ./product --product-scripts ./product/scripts` runs `play`, and a person changes the handler of `Count` to add `10`
- **THEN** the terminal shows `wishem: construct play: the scripts are loaded again (version 2): Count`, the ID in the line `wishem: construct play: pid <pid>` of a script that prints its process ID when it loads is not the ID of the command process, and the count grows by `10` at each tick from the count that it had

### Requirement: wishem test runs each kept play-test

`wishem test --product <folder> [--product-scripts <folder>] [--tests <folder>]` SHALL run each file `*.playtest.json` of the tests folder (default: the folder `tests` next to the product model folder), in the order of the names, one after the other. Each run SHALL use a new product construct with no clock and the product scripts. The command SHALL print one `pass` line for each play-test that passes, one `FAIL` line for each failure of a play-test that fails, and one count line.

#### Scenario: A kept play-test that passes

- **WHEN** the project of the sample product has the kept play-test `count-adds-three` (3 ticks add 3 to `count`), and the designer runs `wishem test`
- **THEN** the terminal shows `pass count-adds-three` and `wishem: 1 passed, 0 failed`, and the exit code is 0

#### Scenario: A script that changed

- **WHEN** the script `Count` adds 2 at each tick, and the designer runs `wishem test`
- **THEN** the terminal shows a line that starts with `FAIL count-adds-three:` and names the step, the component, the field, the expected value `3`, and the value `6`, and the exit code is 1

#### Scenario: One play-test passes and one fails

- **WHEN** the tests folder has a play-test that passes and one that fails
- **THEN** the terminal shows a `pass` line and a `FAIL` line, and the exit code is 1

#### Scenario: A file that is not correct

- **WHEN** the tests folder has a file that is not JSON and a play-test that passes
- **THEN** the terminal shows a `FAIL` line that names the file and the problem, and a `pass` line for the other play-test, and the exit code is 1

### Requirement: wishem test with no kept play-test

When the tests folder holds no file `*.playtest.json`, or does not exist, `wishem test` SHALL print `wishem: no kept play-test in <folder>` and end with exit code 0.

#### Scenario: A new project

- **WHEN** the designer runs `wishem test` in a new project
- **THEN** the terminal shows `wishem: no kept play-test in <absolute path>/product/tests`, and the exit code is 0

### Requirement: wishem test changes nothing

`wishem test` SHALL change no file of the project, start no browser, run no task, and serve no port. It SHALL run when no workbench runs. When a workbench runs for the same project, the command SHALL NOT change the construct `play`.

#### Scenario: The files of the project

- **WHEN** the designer runs `wishem test` with two kept play-tests
- **THEN** the sha256 of each file of the project, also each file of `.wishem/`, is the same before and after the run

#### Scenario: A workbench that runs

- **WHEN** a workbench runs the construct `play` of the project, paused, and the designer runs `wishem test`
- **THEN** the record and the values of `play` are the same before and after the run

#### Scenario: Ctrl+C during a run

- **WHEN** the designer presses Ctrl+C while a kept play-test runs
- **THEN** each construct process of the command ends, no `pass` line, no `FAIL` line, and no count line shows for the run that stopped, no file of the project changes, and the exit code is 130

### Requirement: wishem test refuses a usage that is not correct

`wishem test` with no `--product`, with an option of a different subcommand, or with a product model folder that does not exist SHALL print the problem and the usage lines and end with exit code 2. A product model that is not correct SHALL print its problems and end with exit code 1.

#### Scenario: No product

- **WHEN** the designer runs `wishem test` of the command of a checkout with no option
- **THEN** the terminal shows the usage lines, and the exit code is 2
