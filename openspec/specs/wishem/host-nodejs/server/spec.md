# wishem/host-nodejs/server Specification

## Purpose

Defines the local server of the Node.js process that runs a construct. The server carries the link to the hub as a WebSocket for programs on the same computer, such as a page in a web browser.

## Requirements

### Requirement: The server is local

The server SHALL listen only on the loopback address `127.0.0.1`. A program on a different computer SHALL NOT be able to connect.

#### Scenario: A request from the same computer

- **WHEN** the server runs on port 4747 and a program on the same computer opens a WebSocket to `ws://127.0.0.1:4747/link`
- **THEN** the connection opens

#### Scenario: A request to a different address of the computer

- **WHEN** a program connects to port 4747 on a network address of the computer that is not the loopback address
- **THEN** the connection is refused

### Requirement: The server carries the link at /link

The server SHALL accept a WebSocket connection at the path `/link`. Each connection SHALL be one link to the hub of the construct, by the protocol of `wishem/hub/link`. More than one link SHALL be able to be open at the same time.

#### Scenario: A client opens a link

- **WHEN** the construct runs for the base workbench, and a client opens a link at `/link` with one output subsystem
- **THEN** the client gets `welcome`, and the part `store` of its state holds the component type `AppBar` and one entity

#### Scenario: Two links and one change

- **WHEN** two links are open, and the store applies an input
- **THEN** each client gets one `applied` message

#### Scenario: A link closes

- **WHEN** one of two links closes, and then the store applies an input
- **THEN** the server continues, and the other client gets the `applied` message

### Requirement: The server refuses a link from a page of a different site

The server SHALL refuse a WebSocket connection with HTTP status 403 when the request has an `Origin` header whose host name is not `127.0.0.1`, `localhost`, or `[::1]`, with any port. The server SHALL refuse an `Origin` header that is not a URL. The server SHALL accept a request with no `Origin` header. A web page of a different site SHALL NOT be able to read or change the model.

#### Scenario: A page of a different site

- **WHEN** a request to open a WebSocket at `/link` has the header `Origin: https://example.com`
- **THEN** the response has status 403, and no subsystem is attached to the hub

#### Scenario: The page of the workbench

- **WHEN** a request to open a WebSocket at `/link` has the header `Origin: http://127.0.0.1:5173`
- **THEN** the connection opens

#### Scenario: A program that is not a web browser

- **WHEN** a request to open a WebSocket at `/link` has no `Origin` header
- **THEN** the connection opens

#### Scenario: An origin that is not a URL

- **WHEN** a request to open a WebSocket at `/link` has the header `Origin: null`
- **THEN** the response has status 403

### Requirement: The server stops each link cleanly

When the server stops, it SHALL stop the hub, so that each open link gets the `stopping` event and then closes. Then it SHALL release the port.

#### Scenario: Stop with an open link

- **WHEN** a link is open and the server stops
- **THEN** the client gets the `stopping` event, the connection closes, and a new server can use the same port

#### Scenario: A connection during the stop

- **WHEN** the server stops, and a client sends `hello` after the hub stopped and before the port is released
- **THEN** the client gets `refused` with the reason `stopped`, or the connection is refused

### Requirement: Each other request gets status 404

When the program gives no request handler, each HTTP request that does not open a WebSocket at `/link` SHALL get status 404 and a JSON body with an `error` message. A request to open a WebSocket at a different path SHALL get status 404.

#### Scenario: A path that is not known

- **WHEN** a person runs `curl http://127.0.0.1:4747/snapshot`
- **THEN** the response has status 404 and a JSON body with an `error` message

#### Scenario: A plain request to the path of the link

- **WHEN** a request to `/link` uses the method `GET` and does not ask for a WebSocket
- **THEN** the response has status 404 and a JSON body with an `error` message

#### Scenario: A WebSocket at a different path

- **WHEN** a client asks for a WebSocket at `/links`
- **THEN** the response has status 404, and no subsystem is attached to the hub

### Requirement: A program serves the link of a hub that it made

The package `@thrashplay/wishem-host-nodejs` SHALL let a Node.js program serve the link of a hub that the program made, with no model folder and no storage subsystem, on a port that the program gives. The server SHALL obey each other requirement of this specification. The server SHALL NOT start the hub. When the port is in use, the start SHALL fail with the error of the port and SHALL hold no socket.

#### Scenario: A hub with a clock and no storage

- **WHEN** a program makes a hub with the `time` subsystem and the store, serves it on port 0, and starts it
- **THEN** a client of the link gets `welcome` with the parts `time` and `store`

#### Scenario: The port is in use

- **WHEN** a program serves a hub on a port that a different server uses
- **THEN** the start fails with the error `EADDRINUSE`, the hub is not started, and a later start on a free port works

#### Scenario: The stop of the server

- **WHEN** the program stops the server while a link is open and the hub runs
- **THEN** the client gets the `stopping` event, the connection closes, the hub is stopped, and a second stop does nothing

#### Scenario: The construct of a model folder

- **WHEN** a person runs `wishem start <folder>`
- **THEN** the link at `/link`, the Origin check, the 404 answers, and the stop behave as before

### Requirement: A program can answer the other requests

A program that serves the link of a hub SHALL be able to give a request handler. The server SHALL give the handler each HTTP request that does not open a WebSocket. A request to open a WebSocket at a path other than `/link` SHALL still get status 404. The link and the check of the origin SHALL not change.

#### Scenario: A handler of the program

- **WHEN** a program serves a hub with a handler that answers `GET /` with status 200 and the text `ok`
- **THEN** `GET /` gets status 200 and `ok`, and a client of `/link` gets `welcome`

#### Scenario: A WebSocket at a different path with a handler

- **WHEN** a program gives a handler and a client asks for a WebSocket at `/links`
- **THEN** the response has status 404, the handler gets no request, and no subsystem is attached to the hub

### Requirement: startConstruct can wrap the store

`startConstruct` SHALL take the optional `wrapStore(store)`, which gives the model subsystems that the hub gets in place of the store `store`; the last one has the ID `store`. The store that `wrapStore` gets SHALL have the byte index `bytes`, and each subsystem of the list SHALL be after the byte index `bytes` in the order of the hub.

#### Scenario: A wrapped store

- **WHEN** `wrapStore` gives `[update, wrappedStore]`
- **THEN** the hub has the model subsystems `bytes`, `update`, `store`, and `asset-files` in this order, followed by the byte index `product-bytes`, the store `product`, and the part `product-asset-files` when a product is mounted, and then the other subsystems, and the storage subsystem writes the part `store`

#### Scenario: No option

- **WHEN** `startConstruct` runs with neither option
- **THEN** the hub has the byte index `bytes`, the store `store`, and the part `asset-files` as its first model subsystems, followed by the byte index `product-bytes`, the store `product`, and the part `product-asset-files` when a product is mounted, and then the other subsystems, and the link serves before the hub starts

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

### Requirement: startConstruct can wrap the store product

`startConstruct` SHALL take the optional `wrapProduct(store)`, which gives the model subsystem that the hub gets in place of the store `product`. The result SHALL have the ID `product`. The option SHALL have no effect when no product is mounted. The storage subsystem of the product SHALL write the part `product`.

#### Scenario: A wrapped product store

- **WHEN** `startConstruct` runs with a product and `wrapProduct` gives a wrapped store with the ID `product`
- **THEN** the hub has that subsystem at the place of the store `product`, after the subsystems of the store `store`, and a change of the part `product` gives a write of the `state.json` of the product folder

#### Scenario: No product

- **WHEN** `startConstruct` runs with `wrapProduct` and no product
- **THEN** `wrapProduct` is not called, and the joined state has no part `product`

#### Scenario: A result with a different ID

- **WHEN** `wrapProduct` gives a subsystem with the ID `store`
- **THEN** `startConstruct` rejects with an error that names the ID `product`, and opens no server

### Requirement: startConstruct can keep code

`startConstruct` SHALL take the code folders of the model and of the product: a scripts folder, a views folder, or both. It SHALL add the part `code` for the folders of the model and `product-code` for the folders of the product, and SHALL keep each one with a code storage. It SHALL repair the folders before it reads them. With no code folder, it SHALL add no code part. Code folders of a product with no product SHALL fail the start.

#### Scenario: Both targets

- **WHEN** a test starts a construct with a product and the code folders of both targets
- **THEN** the hub has the parts `code` and `product-code` with the texts of the files

#### Scenario: No code folder

- **WHEN** a test starts a construct with no code folder
- **THEN** the hub has no code part, and no code folder is watched

#### Scenario: A start after a crash

- **WHEN** a construct starts with a scripts folder in which a write of `Color.ts` was cut after the move
- **THEN** `Color.ts` is at its path, and the part has it

#### Scenario: A failed start

- **WHEN** a start with code folders fails because the port is in use
- **THEN** no watch, no port, and no temporary file of the code storage remains

### Requirement: startConstruct can keep a folder that is only read

The caller of `startConstruct` MAY name code folders that are only read (`wishem/host-nodejs/code-storage`). The start, the run, and the stop of the construct SHALL change nothing in them.

#### Scenario: A folder that is only read

- **WHEN** a test starts a construct with a views folder that is only read, a person edits a view, and a rewind returns to the state before
- **THEN** the part `code` has the text of the folder, and the file keeps the edit

### Requirement: The link of a construct with code refuses the inputs that change code

The link of a construct with code SHALL refuse the input `set-files` of each of its code parts for each client.

#### Scenario: A real link

- **WHEN** a WebSocket client of a construct with code sends `code/set-files` with a new text of a file
- **THEN** the result has the reason `not-permitted`, the record does not change, and the file on the disk does not change

#### Scenario: A rewind of code through the link

- **WHEN** a hand edit changed a file, and a WebSocket client sends `hub/rewind` to the position before it
- **THEN** the result is accepted, and the file has the earlier text
