# Spec Delta

## ADDED Requirements

### Requirement: A failed check of the product scripts does not stop the start

When the check of `--product-scripts` fails, the start script SHALL print the line of the problem, then `wishem: the workbench starts with this problem; the problems panel shows it`, and SHALL start the workbench. A fault of the workbench scripts (`--scripts`) SHALL still stop the start.

#### Scenario: A sidecar with no prop map

- **WHEN** a person runs the script with `--product-scripts` and a folder in which `Count.script.json` has no prop map
- **THEN** the command prints `wishem: the product scripts are not correct: Count.script.json: the sidecar has no prop map. Run the generator to write it.`, then `wishem: the workbench starts with this problem; the problems panel shows it`, and then `wishem: workbench at <address>`

## MODIFIED Requirements

### Requirement: The option --product-scripts names the scripts of the product

The option `--product-scripts <folder>` SHALL name the folder of the scripts of a product. A relative path SHALL be relative to the folder in which the person runs the command. The script SHALL print `wishem: product scripts <absolute path>` after the line of the product folder. With no option, a product construct SHALL have the update subsystem with no script.

#### Scenario: The scripts of the sample product

- **WHEN** a person runs the script with `--product nodejs/wishem/sample-product/model --product-scripts nodejs/wishem/sample-product/scripts` from the root of the repository
- **THEN** the command prints `wishem: product scripts <absolute path of nodejs/wishem/sample-product/scripts>` after the line of the product folder, and the count of a product construct advances with its clock

#### Scenario: A folder that does not exist

- **WHEN** a person runs the script with `--product` and `--product-scripts ./missing`
- **THEN** the command prints `wishem: the product scripts folder <absolute path> does not exist`, serves no page, the port of the hub is free again, and the command stops with a non-zero exit code

#### Scenario: Scripts that are not correct

- **WHEN** a person runs the script with `--product-scripts` and a folder in which two scripts have one component type
- **THEN** the command prints `wishem: the product scripts are not correct: ` and the error that names the two sidecars, then `wishem: the workbench starts with this problem; the problems panel shows it`, and serves the page

#### Scenario: Product scripts with no product

- **WHEN** a person runs the script with `--product-scripts` and no `--product`
- **THEN** the command prints `wishem: --product-scripts needs --product`, serves no page, and stops with a non-zero exit code

### Requirement: The start script checks the product scripts in a child process

The `start` script SHALL load and check the scripts of `--product-scripts` in a child process before the construct of the workbench starts. The process of the script SHALL NOT load a script. The script SHALL print each line that the child process writes to its standard output or its standard error, after the text `wishem: check: `. A check SHALL fail when the child process does not start to load the scripts in 20 seconds, or gives no answer in 5 seconds after it starts to load them. The child process of a failed check SHALL end.

#### Scenario: The script does not load a script

- **WHEN** a person runs the script with `--product-scripts` and a folder with a script that writes `pid <process.pid>` with `console.log` when it loads
- **THEN** before the line `wishem: workbench at <address>`, the terminal shows one line `wishem: check: pid <pid>`, `<pid>` is not the ID of the process of the script, and the process `<pid>` ended

#### Scenario: A script that does not end at the check

- **WHEN** a person runs the script with `--product-scripts` and a folder with a script that does not end when it loads
- **THEN** at most 7 seconds after the check starts to load the scripts, the command prints `wishem: the product scripts <absolute path> cannot be loaded: The check did not end in 5 seconds.`, then `wishem: the workbench starts with this problem; the problems panel shows it`, serves the page, and the part `problems` holds the row `The check did not end in 5 seconds.`

#### Scenario: A script with a syntax error

- **WHEN** a person runs the script with `--product-scripts` and a folder in which `Count.ts` has a syntax error
- **THEN** the command prints `wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded: ` and the error, then `wishem: the workbench starts with this problem; the problems panel shows it`, and then `wishem: workbench at <address>`
