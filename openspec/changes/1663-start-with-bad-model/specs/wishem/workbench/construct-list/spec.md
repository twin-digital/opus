# Spec Delta

## MODIFIED Requirements

### Requirement: An input starts a product construct

The input `constructs/start` SHALL hold the ID of a construct and an optional `running` value, which is `true` by default. The ID SHALL have the form of the ID of a subsystem. The construct list SHALL set the wanted state of that construct to `running`, SHALL keep the `running` value as the time state at the start. While the part named by the option `load` is `{ "loaded": false }`, the construct list SHALL refuse the input (see "A start waits for the product model").

#### Scenario: A new construct

- **WHEN** an input subsystem sends `constructs/start` with the construct `play`
- **THEN** the part `constructs` holds `play` with the wanted state `running`, the status `pending`, and the time state `running` at the start

#### Scenario: A start in a pause

- **WHEN** an input subsystem sends `constructs/start` with the construct `check` and `running` set to `false`
- **THEN** the part holds `check` with the time state `paused` at the start

#### Scenario: A second start

- **WHEN** the construct `play` is wanted to run, and an input subsystem sends `constructs/start` with `play`
- **THEN** the part `constructs` is the same object as before

#### Scenario: The start number

- **WHEN** the workbench record holds 6 inputs, and an input subsystem sends `constructs/start` with the construct `play`
- **THEN** the part holds `play` with the start number `7`

#### Scenario: A stop and a start

- **WHEN** `play` was started by the input 7, and an input subsystem sends `constructs/stop` with `play` as the input 9 and `constructs/start` with `play` as the input 10
- **THEN** the part holds `play` with the wanted state `running`, the status `pending`, and the start number `10`

#### Scenario: An ID that is not correct

- **WHEN** an input subsystem sends `constructs/start` with the construct `Play 1`
- **THEN** the hub refuses the input with the reason `invalid` and a problem at the path `payload.construct`

## ADDED Requirements

### Requirement: A start waits for the product model

When the workbench construct has the part `product-load`, the construct list SHALL refuse `constructs/start` while that part is `{ "loaded": false }`. The refusal SHALL have one problem with the text `The model of the product on the disk is not correct. Repair the file, then press Run.` A stop and a report SHALL work as before.

#### Scenario: Run while the model is not correct

- **WHEN** the part `product-load` is `{ "loaded": false }`, and the page sends `constructs/start` with `play`
- **THEN** the hub refuses the input with that problem, and the part `constructs` does not change

#### Scenario: Run after the load

- **WHEN** the part `product-load` changed to `{ "loaded": true }`, and the page sends `constructs/start` with `play`
- **THEN** the part `constructs` holds `play` with the wanted state `running`

#### Scenario: No load part

- **WHEN** the workbench construct has no part `product-load`, and the page sends `constructs/start` with `play`
- **THEN** the part `constructs` holds `play` with the wanted state `running`, as before

### Requirement: A second start keeps the part

A start of a construct that is wanted to run SHALL keep the same part. The construct list SHALL keep the sequence number of the input in the workbench record as the start number.

#### Scenario: A start of a construct that runs

- **WHEN** the construct `play` is wanted to run, and an input subsystem sends `constructs/start` with `play` again
- **THEN** the part `constructs` is the same object as before
