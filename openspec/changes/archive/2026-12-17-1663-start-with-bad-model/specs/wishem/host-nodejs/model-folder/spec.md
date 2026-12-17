# Spec Delta

## MODIFIED Requirements

### Requirement: The warnings of the workbench model use the product model

When a construct has a product, the validation of the model folder of the store `store` SHALL get the product model in `targets`: at the start, the first correct product model, and at each later read of the folder, the part `product` of that time. A reference of the workbench to a component of the product SHALL then give no warning when it is valid. The validation of the product folder SHALL get no `targets`. While the product is held, the validation of the workbench folder SHALL get no targets.

#### Scenario: A valid reference at the start

- **WHEN** `wishem start` gets a workbench model with a `component` field that names the `Sprite` component of an asset of the product, and the target meets the requirement
- **THEN** the terminal shows no warning line for the field

#### Scenario: A reference that is not valid at the start

- **WHEN** the same field names `c_00000000-0000-4000-8000-000000000000`
- **THEN** the terminal shows one line that starts with `wishem: warning in state.json:` and names the entity, the field, and the ID, and the construct starts

#### Scenario: A hand edit of the workbench folder

- **WHEN** the construct runs, and a person writes a new `state.json` of the workbench in which the field names a component of the product that does not meet the requirement
- **THEN** the store accepts the new model, and the terminal shows one warning line that names `state.json`, the field, and the item of the requirement

#### Scenario: A product reference to the workbench

- **WHEN** a `component` field of the product model names a component of the workbench model
- **THEN** the terminal shows one warning line that names the product file and the ID, because the product refers to nothing of the workbench

### Requirement: The workbench construct reports the problems of the product

With the option `problems`, the workbench construct SHALL mount the subsystem `problems`, attach the problem list, and give the problems of the storage subsystem of the product to the key `model`. It SHALL give the problem list to the caller. The storage subsystem of the store `store` SHALL give no problem to the list. While the product is held, the product loader SHALL give the rows of the key `model` (see "The problems of a held product").

#### Scenario: A fault in the product

- **WHEN** the workbench construct runs with a product and the option `problems`, and a person saves a definition file of the product with a field type that does not exist
- **THEN** the part `problems` holds under `model` the error with that file, and the message of the last correct model

#### Scenario: A fault in the model of the workbench

- **WHEN** a person saves a `state.json` of the model folder of the workbench that is not valid JSON
- **THEN** the part `problems` does not change

## ADDED Requirements

### Requirement: The workbench construct can hold a product that is not correct

With the option `holdProduct`, the workbench construct SHALL mount the part `product-load`, which holds the store `product`. A product model that is not correct at the start SHALL NOT stop the start: the construct SHALL print each problem with the absolute path of its file, and SHALL start with an empty product model, empty parts `product-bytes` and `product-asset-files`, and `product-load` at `{ "loaded": false }`.

#### Scenario: state.json is not valid JSON

- **WHEN** the workbench construct starts with `holdProduct` and a product whose `state.json` is not valid JSON
- **THEN** the construct starts, the part `product` has no definitions, no entities, and no assets, and the part `product-load` is `{ "loaded": false }`

#### Scenario: A correct product

- **WHEN** the workbench construct starts with `holdProduct` and a correct product
- **THEN** the part `product-load` is `{ "loaded": true }`, and the part `product` holds the model of the folder

#### Scenario: A product folder that does not exist still stops the start

- **WHEN** the workbench construct starts with `holdProduct` and a product folder that does not exist
- **THEN** the start fails with the problem of the folder

#### Scenario: A workbench model that is not correct still stops the start

- **WHEN** the workbench construct starts with `holdProduct`, a correct product, and a workbench `state.json` that is not valid JSON
- **THEN** the start fails with the problem of that file

#### Scenario: No option

- **WHEN** a construct starts with a product whose `state.json` is not valid JSON and no option `holdProduct`
- **THEN** the start fails with the problem, as before

### Requirement: No file of a held product is written

While the part `product-load` is `{ "loaded": false }`, the workbench process SHALL NOT write, move, or remove a file of the product model folder or of its hidden byte store. The bytes of each file of the folder SHALL stay the same.

#### Scenario: An input during the hold

- **WHEN** the construct holds a product whose `state.json` is not valid JSON, and a client sends `product/add-entity` and `store/add-entity`
- **THEN** after 2 seconds, each file of the product model folder has the same bytes as before the start, and no file was added to it

### Requirement: The problems of a held product

While the part `product-load` is `{ "loaded": false }`, the problem list SHALL hold under the key `model` the rows of the problems of the last read of the product model folder, in the form of the rows of the storage subsystem, and one row of the severity `message` with the text `The model on the disk is not correct, so the product is empty. It loads when the files are correct.` The rows SHALL follow each save of a file of the folder in 5 seconds.

#### Scenario: The rows at the start

- **WHEN** the construct holds a product whose `state.json` is not valid JSON at line 18, column 5
- **THEN** the key `model` holds the row `error`, `the text is not valid JSON`, `state.json`, line 18, column 5, and the message row

#### Scenario: A different fault

- **WHEN** the construct holds a product, and the person saves a correct `state.json` and a definition file with a field type that does not exist
- **THEN** in 5 seconds the key `model` holds the row of that definition file and the message row, and the part `product-load` stays `{ "loaded": false }`

### Requirement: The held product loads when its files are correct

When a read of the held product folder gives a correct model, the workbench process SHALL send the entries of its bytes to `product-bytes`, the model from the source `product-loader`, and the paths of its asset files. It SHALL then keep the folder with the model folder storage, as for a product that was correct at the start, and SHALL print `wishem: product: the model is correct: <counts>`. The key `model` SHALL then hold only the warnings.

#### Scenario: A repair

- **WHEN** the construct holds a product, and the person saves a correct `state.json`
- **THEN** in 5 seconds the part `product-load` is `{ "loaded": true }`, the part `product` holds the entities of the file, and the key `model` has no row

#### Scenario: A save after the load

- **WHEN** the product loaded after a repair, and a client sets a field of an entity of the product
- **THEN** `state.json` holds the new value

#### Scenario: An image asset

- **WHEN** the held product has an image asset with its asset file, and the person repairs `state.json`
- **THEN** the part `product-bytes` holds the entry of the hash of the asset, and the part `product-asset-files` holds the path of its asset file

### Requirement: A rewind across the load holds the product again

When a rewind restores the part `product-load` to `{ "loaded": false }`, the model folder storage of the product SHALL write no file and SHALL send no input while the part stays so. The workbench process SHALL read the folder again and load it as at a repair.

#### Scenario: A rewind to before the load

- **WHEN** the product loaded at the input 9, and a rewind goes to the input 8
- **THEN** no file of the product model folder changes, and in 5 seconds the part `product-load` is `{ "loaded": true }` and the part `product` holds the model of the folder
