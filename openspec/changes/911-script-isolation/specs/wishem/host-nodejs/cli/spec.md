# Spec Delta

## MODIFIED Requirements

### Requirement: The command loads the product scripts in each product construct

The option `--product-scripts <folder>` of `wishem start` SHALL name the folder of the scripts of the product, relative to the folder of the command process. The command SHALL print `wishem: product scripts <absolute path>` after the line of the product folder. The product script process of each product construct SHALL load the scripts. No other process SHALL load them. With no option, a product construct SHALL run no script.

#### Scenario: The scripts run in a product construct

- **WHEN** the designer runs `wishem start ./model --product ./product --product-scripts ./scripts`, `./scripts` holds the scripts of the sample product, and a client sends `constructs/start` for `play`
- **THEN** the count of `play` grows at each tick

#### Scenario: The command process does not load a script

- **WHEN** the command runs with `--product-scripts` and a script that writes `pid <process.pid>` with `console.log` when it loads, and a client starts `play`
- **THEN** before the line of the link, the terminal shows `wishem: check: pid <pid>` with a `<pid>` that is not the ID of the command process, and after the start of `play`, the terminal shows `wishem: construct play: pid <pid>` with the process ID of the product script process of `play`, which is a child process of the process of `play`

#### Scenario: A new version of a script after a stop and a start

- **WHEN** `play` runs, a person changes a script, and a client sends `constructs/stop` and then `constructs/start` for `play`
- **THEN** `play` runs in a new process with a new product script process, and runs the new handlers

#### Scenario: No product scripts

- **WHEN** the command runs with `--product` and no `--product-scripts`, and a client starts `play`
- **THEN** `play` runs with no script, and its count does not change
