# Spec Delta

## MODIFIED Requirements

### Requirement: The sample construct runs in its own Node.js process

The sample construct SHALL be a product construct of the sample product, in a Node.js process of its own. It SHALL NOT use the hub or the process of the workbench. It SHALL have the model subsystems `time`, `bytes`, and `store`, the clock as an input subsystem, and no storage subsystem. The process SHALL serve the link at `/link` on `127.0.0.1`, with the rules of `wishem/host-nodejs/server`.

#### Scenario: A client of the link

- **WHEN** the process runs and a client opens a link at `ws://127.0.0.1:4750/link` with one output subsystem
- **THEN** the client gets `welcome`, and the joined state has the parts `time`, `bytes`, and `store`

#### Scenario: Three clients at the same time

- **WHEN** three clients open a link to the process at the same time
- **THEN** each client gets `welcome`, and after one tick each client gets the same `applied` event with the same `seq`

#### Scenario: The workbench runs at the same time

- **WHEN** the workbench runs on its ports and the process of the sample construct starts
- **THEN** both start, and the link of each one gives its own joined state

## ADDED Requirements

### Requirement: The sample construct serves the bytes of its model folder

The sample construct SHALL have the part `bytes` with the entries of the hashes of its model, and SHALL serve their bytes at `/bytes/<hash>` on the port of its link. It SHALL NOT start when an asset file of the model folder does not agree with the model. A model with no `bytes` value SHALL give a part `bytes` with no entry.

#### Scenario: A model folder with an asset

- **WHEN** the sample construct starts for a model folder with an asset that has `H1`
- **THEN** `/bytes/<H1>` at its address gets status 200 and the bytes of `H1`

#### Scenario: The sample product

- **WHEN** the sample construct starts for the sample product, which has no asset
- **THEN** it starts, and `/bytes/<H1>` gets status 404

#### Scenario: A changed asset file

- **WHEN** an asset file of the model folder does not have the hash of its value, and the sample construct starts
- **THEN** the start fails with a message, and no file changes
