## MODIFIED Requirements

### Requirement: The option --product-views names the React views of the product

The option `--product-views <folder>` SHALL name a folder of React views and sidecars of the product. A relative path SHALL be relative to the folder in which the person runs the command. The script SHALL print the line `wishem: product views <absolute path>` after the line of the product scripts, or after the line of the product folder. The page server SHALL give the page the pairs of a sidecar and a view file of that folder. With no option, the page SHALL get no view of the product.

#### Scenario: The views of the sample product

- **WHEN** a person runs the script with `--product nodejs/wishem/sample-product/model --product-scripts nodejs/wishem/sample-product/scripts --product-views nodejs/wishem/sample-product/views/react` from the root of the repository
- **THEN** the command prints `wishem: product views <absolute path of nodejs/wishem/sample-product/views/react>` after the line of the product scripts, and the page gets the views `ClearColor` and `Count`

#### Scenario: A folder that does not exist

- **WHEN** a person runs the script with `--product` and `--product-views ./missing`
- **THEN** the command prints `wishem: the product views folder <absolute path> does not exist`, serves no page, the port of the hub is free again, and the command stops with a non-zero exit code

#### Scenario: Product views with no product

- **WHEN** a person runs the script with `--product-views` and no `--product`
- **THEN** the command prints `wishem: --product-views needs --product`, serves no page, and stops with a non-zero exit code

#### Scenario: A new view file

- **WHEN** the workbench runs with `--product-views`, the page is open, and a person adds a sidecar and its view file to the folder
- **THEN** the page loads again and gets the new view

## REMOVED Requirements

### Requirement: The option --product-code names the rules of the product

**Reason**: The rules of a product are scripts in a folder, and the native behaviors are removed.
**Migration**: Use `--product-scripts <folder>`. For the sample product, give `--product-scripts nodejs/wishem/sample-product/scripts` in place of `--product-code @thrashplay/wishem-sample-product`.

### Requirement: The start script checks the product code in a child process

**Reason**: The start script checks the product scripts in place of the product code.
**Migration**: See "The start script checks the product scripts in a child process".

## ADDED Requirements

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
- **THEN** the command prints `wishem: the product scripts are not correct: ` and the error that names the two sidecars, serves no page, and stops with a non-zero exit code

#### Scenario: Product scripts with no product

- **WHEN** a person runs the script with `--product-scripts` and no `--product`
- **THEN** the command prints `wishem: --product-scripts needs --product`, serves no page, and stops with a non-zero exit code

### Requirement: The start script checks the product scripts in a child process

The `start` script SHALL load and check the scripts of `--product-scripts` in a child process before the construct of the workbench starts. The process of the script SHALL NOT load a script. The script SHALL print each line that the child process writes to its standard output or its standard error, after the text `wishem: check: `. A check that gives no answer in 5 seconds SHALL fail, and its child process SHALL end.

#### Scenario: The script does not load a script

- **WHEN** a person runs the script with `--product-scripts` and a folder with a script that writes `pid <process.pid>` with `console.log` when it loads
- **THEN** before the line `wishem: workbench at <address>`, the terminal shows one line `wishem: check: pid <pid>`, `<pid>` is not the ID of the process of the script, and the process `<pid>` ended

#### Scenario: A script that does not end at the check

- **WHEN** a person runs the script with `--product-scripts` and a folder with a script that does not end when it loads
- **THEN** at most 7 seconds later the command prints `wishem: the product scripts <absolute path> cannot be loaded: The check did not end in 5 seconds.`, serves no page, and stops with a non-zero exit code
