## ADDED Requirements

### Requirement: startConstruct can wrap the store

`startConstruct` SHALL take the optional `wrapStore(store)`, which gives the model subsystems that the hub gets in place of the store `store`; the last one has the ID `store`.

#### Scenario: A wrapped store

- **WHEN** `wrapStore` gives `[update, wrappedStore]`
- **THEN** the hub has the model subsystems `update` and `store` in this order, followed by the other subsystems, and the storage subsystem writes the part `store`

#### Scenario: No option

- **WHEN** `startConstruct` runs with neither option
- **THEN** the hub has the store `store` as its first model subsystem, followed by the other subsystems, and the link serves before the hub starts

### Requirement: startConstruct serves the link after onStart

`startConstruct` SHALL take the optional `onStart(hub)`. When it is given, `startConstruct` SHALL start the hub, call `onStart(hub)` in the same task, and wait for it. Only after `onStart` ends SHALL it serve the link and start the watch of each storage subsystem. With no `onStart`, it SHALL serve the link, start the hub, and start the watch, in this order.

#### Scenario: The input of onStart is first

- **WHEN** `onStart` submits an input, and a client sends an input as soon as the link accepts its connection
- **THEN** the hub has the status `running` in `onStart`, and the record holds the input of `onStart` before the input of the client

#### Scenario: No link while onStart runs

- **WHEN** `onStart` returns a promise that the test holds, and a client tries to connect to the port of the link
- **THEN** the connection is refused, and after the promise resolves, `startConstruct` resolves and a client of the link gets `welcome`

#### Scenario: A hand edit while onStart runs

- **WHEN** `onStart` submits an input and returns a promise that the test holds, a person saves `state.json` with a new title while it is pending, and the promise resolves
- **THEN** the record holds the input of `onStart` before the `store/replace-model` of that edit

### Requirement: A failed onStart stops the start

A rejection of `onStart`, or a failure to serve the link after it, SHALL stop the hub, close each storage subsystem and each server that the start opened, and reject `startConstruct` with that error.

#### Scenario: A rejection of onStart

- **WHEN** `onStart` rejects with an error
- **THEN** `startConstruct` rejects with that error, the port of the link is free, and a file change after the failure sends no input
