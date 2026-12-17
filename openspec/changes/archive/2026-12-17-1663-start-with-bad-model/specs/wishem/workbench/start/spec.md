# Spec Delta

## MODIFIED Requirements

### Requirement: The start script mounts a product

The option `--product <folder>` of the `start` script of the workbench page SHALL mount the model of that folder in the construct of the workbench. A relative path SHALL be relative to the folder in which the person runs the command. The script SHALL print the absolute path of the product folder after the line of the model folder. With no option, the script SHALL mount no product.

#### Scenario: Start the workbench with the sample product

- **WHEN** a person runs `pnpm --filter @thrashplay/wishem-workbench-app start --product nodejs/wishem/sample-product/model` from the root of the repository
- **THEN** the command prints `wishem: model <path>`, `wishem: product <absolute path of nodejs/wishem/sample-product/model>`, the address of the link, and the address of the page, and a client of the link at the address of the page gets a `welcome` message with the parts `store` and `product`

#### Scenario: The page with a mounted product

- **WHEN** the workbench runs with a mounted product, and a web browser opens the address of the page
- **THEN** the page shows the app bar and the product panel with the entities of the product

#### Scenario: A product that is not correct

- **WHEN** a person runs the script with `--product` and a product folder whose `state.json` is not valid JSON
- **THEN** the command prints a problem that names the absolute path of that `state.json`, then `wishem: product: the model is not correct, so the product is empty until its files are correct`, then `wishem: the workbench starts with this problem; the problems panel shows it`, and then `wishem: workbench at <address>`; the part `product` holds an empty model, and the part `product-load` is `{ "loaded": false }`

#### Scenario: A definition file that is not correct

- **WHEN** a person runs the script with `--product` and a product folder in which a definition file has a field type that does not exist
- **THEN** the command prints the problem with the absolute path of that definition file and the same two lines, and serves the page

#### Scenario: A product folder that does not exist

- **WHEN** a person runs the script with `--product ./missing`
- **THEN** the command prints the problem of the folder and `wishem: the model is not correct, so the workbench did not start`, serves no page, the port of the hub is free again, and the command stops with a non-zero exit code

#### Scenario: The workbench model is not correct

- **WHEN** a person runs the script with `--product` and a correct product folder, and `state.json` of the model folder of the workbench is not valid JSON
- **THEN** the command prints the problem and `wishem: the model is not correct, so the workbench did not start`, serves no page, and stops with a non-zero exit code

## ADDED Requirements

### Requirement: A product model that is not correct does not stop the start

When the product model is not correct at the start, the script SHALL print each problem, then `wishem: product: the model is not correct, so the product is empty until its files are correct`, then `wishem: the workbench starts with this problem; the problems panel shows it`, and SHALL serve the page. A product folder that does not exist, and a workbench model that is not correct, SHALL stop the start.

#### Scenario: The lines of the start

- **WHEN** a person runs the script with `--product` and a product folder whose `state.json` is not valid JSON
- **THEN** the line `wishem: the workbench starts with this problem; the problems panel shows it` comes after the problem and before `wishem: workbench at <address>`

### Requirement: The product loads after a repair with no restart

While the workbench runs with a product model that is not correct, a save that makes the product model folder correct SHALL load the model in 5 seconds, with no restart and no reload of the page. The script SHALL print `wishem: product: the model is correct: <counts>`. The run of the product SHALL then work.

#### Scenario: A repair of state.json

- **WHEN** the workbench started with a `state.json` of the product that is not valid JSON, and the person saves a correct `state.json`
- **THEN** in 5 seconds the part `product` holds the entities of the file, the part `product-load` is `{ "loaded": true }`, the part `problems` has no key `model`, and `constructs/start` with `play` gives a running product construct

### Requirement: A wish cannot change a product that is not loaded

While the part `product-load` is `{ "loaded": false }`, a tool call of the agent that changes the product model SHALL get an error whose text starts with `The store refused the change.` and holds `The model of the product on the disk is not correct, so the product cannot change. Repair the file that the problems panel names.` No file of the product model folder SHALL change.

#### Scenario: addEntity with call-tools

- **WHEN** a person runs `call-tools.ts` with a product whose `state.json` is not valid JSON and a file with one call of `addEntity` with the target `product`
- **THEN** the line of the result starts with `wishem: call 1 addEntity: error: The store refused the change.` and holds that text, and the bytes of each file of the product model folder are the same as before the start

#### Scenario: A play test of a held product

- **WHEN** the part `product-load` is `{ "loaded": false }` and the agent calls `playTest`, `keepPlayTest`, or `runPlayTests`
- **THEN** the result is an error with the text `The model of the product on the disk is not correct. Repair the file, then press Run.`, no construct starts, and no file of the product model folder changes
