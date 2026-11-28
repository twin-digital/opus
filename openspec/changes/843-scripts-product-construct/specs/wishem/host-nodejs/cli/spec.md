## MODIFIED Requirements

### Requirement: The command mounts a product

The option `--product <folder>` of `wishem start` SHALL mount the model of that folder as the store `product`. The command SHALL print the absolute path of the product folder after the line of the model folder, and the counts of the product model after the counts of the model. The usage line SHALL name the option.

#### Scenario: A workbench with the sample product

- **WHEN** the designer runs `wishem start /tmp/a4-model --product /tmp/a4-product`, and the two folders are correct
- **THEN** the command prints `wishem: model /tmp/a4-model`, `wishem: product /tmp/a4-product`, `wishem: 1 component type, 1 entity`, `wishem: product: 2 component types, 1 entity`, and the address of the link, in this order

#### Scenario: The usage line

- **WHEN** the designer runs `wishem start` with no folder
- **THEN** the command prints `usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]` and stops with exit code 2

### Requirement: A fault of a product construct does not stop the command

When a product construct process ends or does not answer, the command SHALL continue to run and SHALL serve its link. The construct manager SHALL report the status `failed` with the message.

#### Scenario: A behavior ends its process

- **WHEN** a handler of a script of `play` calls `process.exit(3)`
- **THEN** the terminal shows `wishem: construct play failed: The process of the construct ended with the exit code 3.`, the entry `play` has the status `failed`, a new client of the link of the command gets a `welcome`, and a stop and a start of `play` give the status `running` again

## REMOVED Requirements

### Requirement: The command loads the product code in each product construct

**Reason**: A product has scripts in a folder in place of a module of product code.
**Migration**: Use `wishem start <folder> --product <folder> --product-scripts <folder>`. See "The command loads the product scripts in each product construct".

### Requirement: The command does not start with product code that cannot be used

**Reason**: The command checks the product scripts in place of the product code.
**Migration**: See "The command does not start with product scripts that cannot be used".

## ADDED Requirements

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

When the product scripts cannot be used, the command SHALL print the reason, SHALL start no server, and SHALL stop with a non-zero exit code. The check SHALL run in a child process, and it SHALL fail when it gives no answer in 5 seconds. The command SHALL print each line that the child process of the check writes, after the text `wishem: check: `.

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
- **THEN** at most 7 seconds later the command prints `wishem: the product scripts <absolute path> cannot be loaded: The check did not end in 5 seconds.`, starts no server, stops with exit code 1, and no child process stays
