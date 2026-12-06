# Spec Delta

## MODIFIED Requirements

### Requirement: The product process gives the byte index of the build

When the product build holds `bytes.json`, the construct process `construct.mjs` SHALL read it and SHALL give its entries to the product construct, so that the product construct has the byte index `bytes` and its store checks each hash. With no `bytes.json`, the construct process SHALL start the product construct with no byte index, except for a build whose scripts have a task: for that build it SHALL start the product construct with an empty byte index, so that a put can add its entry. No process of the build SHALL write a file of bytes.

#### Scenario: A build of a product with an asset

- **WHEN** an end user runs `node run.mjs --port 0` in a build that holds `bytes.json` with the entry of `H1`, and `model/state.json` names `H1`
- **THEN** the process starts, and a client of the link gets a `welcome` with the parts `time`, `bytes`, `update`, and `store`, and the part `bytes` holds the entry of `H1`

#### Scenario: A build with no bytes value

- **WHEN** an end user runs `node run.mjs --port 0` in a build of the sample product
- **THEN** a client of the link gets a `welcome` with no part `bytes`

#### Scenario: A build with no bytes value and a task

- **WHEN** an end user runs `node run.mjs --port 0` in a build with no `bytes.json` whose scripts have a task
- **THEN** a client of the link gets a `welcome` with the part `bytes`, and the part `bytes` holds no entry

### Requirement: The construct process serves only the bytes of the build

The construct process SHALL serve the bytes of a hash that `bytes.json` has an entry for, from the asset file of `model/assets/` that the map of the asset files ties to the hash, or else from `bytes/<hash>` of the build, and the bytes that a task put, from memory. It SHALL read a file again at each request, and SHALL serve it only when its bytes have the hash of the path. It SHALL serve the bytes also in a build with no page. It SHALL keep its flags of the permission model.

#### Scenario: A build with no page

- **WHEN** a product build with no `page/` runs, and a client asks for `/bytes/<H1>` and for `/`
- **THEN** the first response has status 200 and the bytes of `H1`, and the second response has status 404

#### Scenario: A changed asset file

- **WHEN** a person writes other bytes in the asset file of `H1` while the product process runs
- **THEN** a request for `/bytes/<H1>` gets status 404

#### Scenario: A build with no bytes

- **WHEN** a product build with no `bytes.json` runs
- **THEN** a request for `/bytes/<H1>` gets status 404 with `Cache-Control: no-store`, and the page and the link work

#### Scenario: A hash of an entity

- **WHEN** an entity of the model has the only `bytes` value with `H2`
- **THEN** a request for `/bytes/<H2>` gets status 200 and the bytes of `H2` from `bytes/<H2>` of the build

#### Scenario: The bytes of a task

- **WHEN** a task of the build puts a PNG with the hash `H3`, which no file of the build holds
- **THEN** a request for `/bytes/<H3>` gets status 200 and the PNG, and after the end of the process no file of the build holds `H3`

## ADDED Requirements

### Requirement: A product build runs its tasks in a task process

`run.mjs` SHALL start `construct.mjs --tasks` as the task process of the build at the first task, with the flags of the construct process, and SHALL kill it when `run.mjs` ends. The task process SHALL serve no link and SHALL load only the scripts that `construct.mjs` bundles. The construct process SHALL attach the task runner before `update/start`, and `run.mjs` SHALL pass the task messages between the two processes.

#### Scenario: A build with a task

- **WHEN** the end user runs `node run.mjs` of a build whose product script has a task that fetches a PNG from the local service, and a client sends its custom event through the link
- **THEN** the service logs one request, the field holds the hash, `/bytes/<hash>` gives the PNG, and the build folder has no new file

#### Scenario: No task process with no task

- **WHEN** a build has no task, and the end user runs `node run.mjs`
- **THEN** no process `construct.mjs --tasks` starts

### Requirement: The bytes of a task of a build stay in memory

`bytes.put` of a task of a build SHALL keep the bytes in the memory of the construct process for the life of the process, add the entry to the byte index, and write no file. A build with no `bytes.json` whose scripts have a task SHALL start its construct with an empty byte index, so a put can add its entry.

#### Scenario: A build with a task and no asset

- **WHEN** the product of the build has a task that puts a PNG and no asset, so the build has no `bytes.json`
- **THEN** the task result applies, and the field holds the hash
