# wishem/workbench/construct-manager Specification

## Purpose

Defines the construct manager of the workbench construct: how it starts and stops each product construct that the construct list names, what a product construct holds, how it gives the product model to a product construct, how it passes inputs, how it reports a status, and how it stops with the workbench.

## Requirements

### Requirement: The construct manager attaches two subsystems to the workbench

The construct manager SHALL attach the input subsystem `construct-manager` and the output subsystem `construct-manager-reader` to the workbench hub. It SHALL communicate with the workbench construct only through these two ports. It SHALL send no input to a store of the workbench construct.

#### Scenario: The subsystems of the workbench

- **WHEN** the workbench starts with a mounted product
- **THEN** the subsystems `construct-manager` and `construct-manager-reader` are attached to the workbench hub, and each report in the record has the source `construct-manager`

### Requirement: The construct manager starts each construct that is wanted to run

For each construct of the list that is wanted to run and has no product construct, the construct manager SHALL start one product construct in a Node.js child process of its own, the product construct process. When the product construct serves its link, the construct manager SHALL report the status `running` with the address of the link and the time state. When the start fails, it SHALL report the status `failed` with a message, and no process of the start SHALL stay.

#### Scenario: A start

- **WHEN** an input subsystem sends `constructs/start` with the construct `play`
- **THEN** the part `constructs` holds `play` with the status `running` and an address `ws://127.0.0.1:<port>/link`, and a client of that address gets a `welcome` message

#### Scenario: Two constructs

- **WHEN** an input subsystem starts the constructs `play` and `check`
- **THEN** each one has its own address, and an input to one changes only that one

#### Scenario: A start that fails

- **WHEN** two scripts of the product scripts have the same component type, and the construct manager makes the hub of `play`
- **THEN** the part holds `play` with the status `failed` and the text of the error, the process of `play` ended, and the workbench continues

#### Scenario: A process of its own

- **WHEN** an input subsystem starts the constructs `play` and `check`
- **THEN** each one runs in a different process, and neither process is the process of the workbench

### Requirement: A product construct holds the product and no storage

A product construct SHALL have the model subsystems `time`, `update`, and `store`, in this order, and MAY have the byte index `bytes` directly after `time`. The model subsystems `update` and `store` SHALL be the update of a store that starts from the product model at the start, with the scripts of the product, or with no script when the workbench has no product scripts. A product construct SHALL have a clock and SHALL have no storage subsystem. A product construct SHALL write no file.

#### Scenario: The sample product with its rules

- **WHEN** the workbench has the product scripts of the sample product, a construct runs for 500 milliseconds of real time, and a client reads it
- **THEN** the part `store` holds the entity of the product with a count larger than `0`, the part `update` has `begun` `true`, and the part `time` has `running` set to `true`

#### Scenario: A product with no rules

- **WHEN** the workbench has no product scripts, and a construct runs for 500 milliseconds
- **THEN** the part `time` has more than 0 ticks, and the count is the count of the product model

#### Scenario: A behavior that throws

- **WHEN** the product scripts have a handler of `time/advance` that throws, and an input subsystem sends `constructs/send` with `time/advance` to `play`
- **THEN** the part `constructs` holds the result of the pass with `"ok":true`, the part `update` of `play` holds the fault that names the script, and the part `time` of `play` has `running` set to `false`

#### Scenario: No file changes

- **WHEN** a construct runs, gets inputs, and is rewound
- **THEN** the `state.json` of the product folder does not change

#### Scenario: The code runs in the product construct process

- **WHEN** a script of the product scripts writes `pid <process.pid>` with `console.log` when it loads, and an input subsystem starts `play`
- **THEN** the terminal shows `wishem: construct play: pid <pid>`, `<pid>` is the ID of the process of `play`, and it is not the ID of the process of the workbench

#### Scenario: A product with an asset

- **WHEN** the product folder holds an asset with the hash `H1`, and an input subsystem starts `play`
- **THEN** a client of the link of `play` gets a `welcome` with the parts `time`, `bytes`, `update`, and `store`, and the part `bytes` holds the entry of `H1`

#### Scenario: A workbench construct with no byte index

- **WHEN** the workbench construct of a test has the part `product` and no part `product-bytes`, and the construct manager starts `play`
- **THEN** `play` has the parts `time`, `update`, and `store` only, and its store does not check its hashes

### Requirement: The construct manager sends each change of the product model

After each input that changes the part `product`, the construct manager SHALL send the change to each running product construct, with the source `construct-manager`. A changed, added, or removed value SHALL go as one `store/set-field` or `store/clear-field`, and each other value SHALL keep its live value. Each other change SHALL go as the requirements for a change of the definitions, an added or removed component, an added or removed entity, and a change that cannot keep the live values give.

#### Scenario: A hand edit of a value

- **WHEN** a construct of the sample product runs with a count of `25`, and a person changes the color in the `state.json` of the product folder to `#b91c1c`
- **THEN** the store of the construct holds `#b91c1c`, its record holds one `store/set-field` with the source `construct-manager`, and the count continues from its live value

#### Scenario: An input to the product

- **WHEN** a construct runs, and an input subsystem sends `product/set-field` that sets the count to `100` in the workbench
- **THEN** the store of the construct holds the count `100` or a count that the ticks added to `100`

#### Scenario: A cleared value

- **WHEN** a construct of the sample product is paused with a count of `25`, and an input subsystem sends `product/clear-field` for the color in the workbench
- **THEN** the construct gets one `store/clear-field` for the color with the source `construct-manager`, its store holds no color, and it still holds the count `25`

#### Scenario: A hand edit removes a value

- **WHEN** a construct of the sample product runs, and a person removes the color from the `Color` component in the `state.json` of the product folder and keeps the empty component
- **THEN** the construct gets one `store/clear-field` for the color, and no `store/replace-model`

#### Scenario: A hand edit removes a component

- **WHEN** a construct of the sample product is paused with a count of `25`, and a person removes the `Color` component of the sample entity in the `state.json` of the product folder
- **THEN** the construct gets one `store/remove-component` for the `Color` component and no `store/replace-model`, and it still holds the count `25`

#### Scenario: A change of a definition

- **WHEN** a construct of the sample product is paused with a count of `25`, and the label of a component type of the product model changes
- **THEN** the construct gets one `store/replace-definitions` and no `store/replace-model`, its definitions are the definitions of the product model, and it still holds the count `25`

#### Scenario: A rewind of the workbench

- **WHEN** an input changed a value of the product, and `hub/rewind` of the workbench returns the part `product` to the value before that input
- **THEN** the construct gets one `store/set-field` with the earlier value, and its record holds no rewind

#### Scenario: A rewind of the workbench after a clear

- **WHEN** an input cleared a value of the product, and `hub/rewind` of the workbench returns the part `product` to the value before that input
- **THEN** the construct gets one `store/set-field` with the earlier value

#### Scenario: A rewind of the workbench after a set of a new value

- **WHEN** an input set a value for a field that had no value, and `hub/rewind` of the workbench returns the part `product` to the state before that input
- **THEN** the construct gets one `store/clear-field` for that field

#### Scenario: A change that the construct refuses

- **WHEN** the construct refuses an input of a change
- **THEN** the construct manager reports the message of the refusal for that construct, and it sends the next change

### Requirement: The construct manager passes inputs

After the workbench hub applies `constructs/send`, the construct manager SHALL send its input to the product construct with the source `construct-manager`. It SHALL report the result with the sequence number of the `constructs/send` in the workbench record. A rewind or a replay of the workbench SHALL NOT send an input again.

#### Scenario: A pause

- **WHEN** an input subsystem sends `constructs/send` with `play` and `time/set-running` with `false`
- **THEN** the part `time` of `play` has `running` set to `false`, the clock of `play` sends no tick, and the part `constructs` holds `play` with the time state `paused` and the result `ok`

#### Scenario: A step

- **WHEN** `play` is paused, and an input subsystem sends `constructs/send` with `time/advance` of 50 milliseconds
- **THEN** the count of `play` is one more than before

#### Scenario: A rewind of a product construct

- **WHEN** `play` accepted 40 inputs, and an input subsystem sends `constructs/send` with `hub/rewind` to the sequence number 10
- **THEN** the joined state of `play` is equal to its state after the input 10, and no file changes

#### Scenario: An input that the product construct refuses

- **WHEN** an input subsystem sends `constructs/send` with the input `sound/play`
- **THEN** the part holds `play` with a result that has the reason `unknown-type`

#### Scenario: A rewind of the workbench past a send

- **WHEN** an input subsystem sent `constructs/send` that paused `play`, and `hub/rewind` of the workbench returns to the state before it
- **THEN** the construct manager sends no input to `play`

### Requirement: Only the construct manager rewinds a product construct

A product construct SHALL accept `hub/rewind` only from the source `construct-manager`. It SHALL refuse `hub/rewind` from each other subsystem with the reason `not-permitted`. Each other input type SHALL be accepted from each input subsystem of the product link.

#### Scenario: A rewind through the product link

- **WHEN** a client of the link of `play` sends `hub/rewind`
- **THEN** the result is a rejection with the reason `not-permitted`, and the joined state of `play` does not change

#### Scenario: A step through the product link

- **WHEN** a client of the link of `play` sends `time/advance`
- **THEN** the product construct accepts the input

### Requirement: The construct manager stops a construct that is not wanted

When a construct of the list is not wanted to run and has a product construct, the construct manager SHALL stop its clock and its hub, close its link, release its port, end its product construct process, and report the status `stopped`. A new start of the same ID SHALL start a new product construct from the product model at that time, with a new record. This SHALL also be true when the workbench hub applies the stop and the new start before the construct manager handles the stop.

#### Scenario: A stop

- **WHEN** `play` runs, and an input subsystem sends `constructs/stop` with `play`
- **THEN** each client of the link of `play` gets the `stopping` event, the address of `play` accepts no connection, the process of `play` ended, and the part holds `play` with the status `stopped`

#### Scenario: A stop and a start

- **WHEN** `play` ran with ticks and was stopped, and an input subsystem sends `constructs/start` with `play`
- **THEN** the store of the new `play` starts from the product model, its record starts at the sequence number 0, and it runs in a new process

#### Scenario: A stop and a start in one pass

- **WHEN** `play` runs with ticks, and the workbench hub applies `constructs/stop` with `play` and then `constructs/start` with `play` and `running` set to `false` before the construct manager handles the stop
- **THEN** each client of the old link gets the `stopping` event, the old address accepts no connection, the terminal shows the line of the stop and then a line of a start, and the part holds `play` with the status `running`, a new address, and the time state `paused`, and the new `play` has 0 ticks and a record that starts at the sequence number 0

### Requirement: The construct manager follows the list after a rewind

After each applied input of the workbench, the construct manager SHALL compare the construct list with the product constructs that run. It SHALL start each construct that is wanted to run and does not run, stop each product construct that is not wanted, and report the real status of each construct whose reported status is not true. It SHALL stop and start again each product construct whose start number differs from the start number of its entry.

#### Scenario: A rewind of the workbench before a start

- **WHEN** `play` runs, and `hub/rewind` of the workbench returns to the state before `constructs/start` of `play`
- **THEN** the construct manager stops the product construct of `play`

#### Scenario: A rewind to a status that is not true

- **WHEN** `play` was stopped, and `hub/rewind` of the workbench returns to a state in which `play` is wanted to stop and has the status `running`
- **THEN** the construct manager reports the status `stopped` for `play`

#### Scenario: A rewind to a different start

- **WHEN** `play` was started, stopped, and started again, and `hub/rewind` of the workbench returns to a state after the first start and before the stop
- **THEN** the construct manager stops the product construct of the second start and starts a new product construct of `play` from the product model, with a new address

### Requirement: The product constructs stop with the workbench

When the workbench stops, the construct manager SHALL stop each product construct before the workbench hub stops, and SHALL close its two ports. The product constructs and the construct list SHALL NOT be kept. A new start of the workbench SHALL have no product construct. When the process of the workbench ends for each other cause, each product construct process SHALL end in at most 2 seconds.

#### Scenario: The person stops the workbench

- **WHEN** `play` runs, and the person sends an interrupt signal to the `start` script of the workbench page
- **THEN** a client of the link of `play` gets the `stopping` event, the address of `play` accepts no connection, the process of `play` ended, and `node scripts/start.ts` stops with exit code 0

#### Scenario: The process of the workbench is killed

- **WHEN** `play` runs, and the process of the workbench gets `SIGKILL`
- **THEN** the process of `play` ended at most 2 seconds later, and the address of `play` accepts no connection

### Requirement: The terminal shows each change of a product construct

The construct manager SHALL print one line when a product construct starts, with its ID and the address of its link, one line when it stops, one line when its start fails, with the reason, and one line when it refuses a change of the product model, with the reason.

#### Scenario: A start and a stop

- **WHEN** an input subsystem starts `play` and then stops it
- **THEN** the terminal shows `wishem: construct play runs, link at ws://127.0.0.1:<port>/link` and then `wishem: construct play stopped`

### Requirement: A product construct can serve its link on a given port

The function that starts a product construct SHALL take an optional port for its link. With no port, or with 0, the system SHALL select the port. The construct manager SHALL start each product construct with no port. When the port is in use, the start SHALL fail with the error of the server, and no hub, no clock, and no port SHALL stay.

#### Scenario: A given port

- **WHEN** a program starts a product construct with the port 4750 and that port is free
- **THEN** the address of the link is `ws://127.0.0.1:4750/link`

#### Scenario: The port is in use

- **WHEN** a program starts a product construct with a port that a different program uses
- **THEN** the start rejects with an error with the code `EADDRINUSE`, and no timer of the clock runs

#### Scenario: The construct manager

- **WHEN** an input subsystem starts the constructs `play` and `check`
- **THEN** the system selects the port of each one, and the two addresses are different

### Requirement: The part time of a product construct holds its step length

The part `time` of a product construct SHALL hold the step length of its clock as `stepMs`. The default step length SHALL be 50 milliseconds.

#### Scenario: A product construct of the workbench

- **WHEN** an input subsystem starts `play`, and a client of the link of `play` reads the joined state
- **THEN** the part `time` has `stepMs` 50

#### Scenario: A different step length

- **WHEN** a program starts a product construct with the step length 500
- **THEN** the part `time` has `stepMs` 500, and the clock sends ticks of 500 milliseconds

### Requirement: The construct manager steps a product construct back

After the workbench hub applies `constructs/rewind`, the construct manager SHALL send `hub/rewind` to the product construct, with the source `construct-manager` and the target before the tick that is `ticks` ticks back in the history of the construct. A history of fewer ticks SHALL give the target before its first tick.

#### Scenario: One tick back

- **WHEN** `play` is paused after 12 ticks, and an input subsystem sends `constructs/rewind` with `play` and `ticks` set to `1`
- **THEN** the part `time` of `play` has 11 ticks, and the part `constructs` holds the result `ok` under the sequence number of the `constructs/rewind`

#### Scenario: More ticks than the history

- **WHEN** `play` is paused after 3 ticks, and an input subsystem sends `constructs/rewind` with `play` and `ticks` set to `10`
- **THEN** the part `time` of `play` has 0 ticks

#### Scenario: Two step backs

- **WHEN** `play` is paused after 12 ticks, and an input subsystem sends `constructs/rewind` with `ticks` set to `1` two times
- **THEN** the part `time` of `play` has 10 ticks

#### Scenario: A step back after a step

- **WHEN** `play` is paused after 12 ticks, an input subsystem sends one step and then `constructs/rewind` with `ticks` set to `1`
- **THEN** the part `time` of `play` has 12 ticks

#### Scenario: No tick

- **WHEN** `play` started paused and has 0 ticks, and an input subsystem sends `constructs/rewind` with `play`
- **THEN** the joined state of `play` does not change, and the part `constructs` holds a result with `"ok":false` and the reason `invalid`

### Requirement: The construct manager reports the result of a step back

The construct manager SHALL report the result of the `hub/rewind` of a step back as the last pass, with the sequence number of the `constructs/rewind` in the workbench record. A rewind or a replay of the workbench SHALL NOT send a step back again.

#### Scenario: A rewind of the workbench past a step back

- **WHEN** an input subsystem sent `constructs/rewind` to `play`, and `hub/rewind` of the workbench returns to the state before it
- **THEN** the construct manager sends no input to `play`

### Requirement: A step back keeps the time state and the authored changes

A step back SHALL keep the `running` value that the product construct had before it. It SHALL keep each change of the product model that the construct manager sent after the target. The construct manager SHALL send the rewind and the inputs that keep these values with no tick of the clock between them.

#### Scenario: A step back during a pause

- **WHEN** `play` ran, was paused, and an input subsystem sends `constructs/rewind` with `ticks` set to `1`
- **THEN** the part `time` of `play` has `running` set to `false`, and the clock sends no tick for 1 second

#### Scenario: A change of the product before a step back

- **WHEN** `play` is paused, an input subsystem sends `product/set-field` that sets the color to `#b91c1c`, and then `constructs/rewind` with `ticks` set to `1`
- **THEN** the store of `play` holds `#b91c1c`, and its count is the count before the last tick

#### Scenario: A step back while the construct runs

- **WHEN** `play` runs, and an input subsystem sends `constructs/rewind` with `ticks` set to `1`
- **THEN** the part `time` of `play` has `running` set to `true` after the rewind

#### Scenario: An added entity before a step back

- **WHEN** `play` is paused after a step, an input subsystem sends `product/add-entity` with a second entity, and then `constructs/rewind` with `ticks` set to `1`
- **THEN** the store of `play` holds the second entity after the sample entity, `play` gets `store/add-entity` after the `hub/rewind`, and the count of the sample entity is the count before the last tick

#### Scenario: An added entity before a step back across the processes

- **WHEN** `play` runs in a product construct process, is paused after 12 ticks, an input subsystem sends `product/add-entity` with a second entity, and then `constructs/rewind` with `ticks` set to `1`
- **THEN** the part `time` of `play` has 11 ticks, the store of `play` holds the second entity after the sample entity, and the record of `play` has no `time/advance` between the `hub/rewind` and the `store/add-entity` of the step back

#### Scenario: An added field before a step back across the processes

- **WHEN** `play` runs in a product construct process, is paused after 12 ticks, an input subsystem sends `product/add-field` with a field `step` for `Counter`, and then `constructs/rewind` with `ticks` set to `1`
- **THEN** the part `time` of `play` has 11 ticks, the definition of `Counter` in `play` holds `step`, the count is the count after 11 ticks and not `0`, and `play` got no `store/replace-model`

### Requirement: The construct manager reaches each product construct through a link

The construct manager SHALL attach the subsystems `construct-manager` and `construct-manager-reader` to the hub of a product construct through a link with the link protocol, on the IPC channel of the product construct process. The IDs `construct-manager` and `construct-manager-reader` SHALL be in use for the full life of the process, so a client of the WebSocket link gets `id-in-use` for them. The clock SHALL start only after this link is open.

#### Scenario: The first ticks are in the history

- **WHEN** `play` runs with its clock for 1 second, is paused with `n` ticks, and an input subsystem sends `constructs/rewind` with `play` and `ticks` set to `n - 1`
- **THEN** the part `time` of `play` has 1 tick

#### Scenario: A client with the ID of the construct manager

- **WHEN** `play` runs, and a client of the link of `play` sends `hello` with the input subsystem `construct-manager`
- **THEN** the client gets `refused` with the reason `id-in-use`, and no link opens

#### Scenario: A step back across the processes

- **WHEN** `play` is paused after 12 ticks, an input subsystem sends `product/set-field` that sets the color to `#b91c1c`, and then `constructs/rewind` with `ticks` set to `1`
- **THEN** the part `time` of `play` has 11 ticks, the store of `play` holds `#b91c1c`, and the record of `play` has no `time/advance` between the `hub/rewind` and the `store/set-field` of the step back

### Requirement: A product construct process that ends is a failed construct

When a product construct process ends while its construct is wanted to run, the construct manager SHALL report the status `failed` with the message `The process of the construct ended with the exit code <code>.` or `The process of the construct ended with the signal <signal>.` The workbench SHALL continue. The construct SHALL stay `failed` until a client sends `constructs/stop` and then `constructs/start`.

#### Scenario: A behavior that ends the process

- **WHEN** a handler of a script of `play` calls `process.exit(3)` at a tick
- **THEN** the part holds `play` with the status `failed` and the message `The process of the construct ended with the exit code 3.`, the address of `play` accepts no connection, and a client of the workbench link still gets a `welcome` message

#### Scenario: A start after the failure

- **WHEN** `play` failed, and an input subsystem sends `constructs/stop` and then `constructs/start` with `play`
- **THEN** `play` runs in a new process with the status `running`

#### Scenario: A stop and a start while the end is reported

- **WHEN** the process of `play` ends, and an input subsystem sends `constructs/stop` and then `constructs/start` with `play` before the construct manager reports the end
- **THEN** the construct manager starts a new process for `play`, and the part holds `play` with the status `running`, not `failed`

### Requirement: A product construct process that does not answer is a failed construct

The construct manager SHALL end a product construct process with `SIGKILL` and report `failed` when the process does not start in 20 seconds, does not start its link 10 seconds after it starts the construct, or does not answer a check or an input in 5 seconds. The message SHALL be `The process of the construct did not start in 20 seconds.`, `The construct did not start in 10 seconds.`, or `The construct did not answer in 5 seconds.` The workbench and other constructs SHALL continue.

#### Scenario: A behavior that does not end

- **WHEN** a handler of a script of `play` does not end at a tick
- **THEN** at most 7 seconds later the part holds `play` with the status `failed` and the message `The construct did not answer in 5 seconds.`, the process of `play` ended, and an input to `check` gives its result

#### Scenario: The workbench answers during the fault

- **WHEN** a handler of a script of `play` does not end at a tick, and a client of the workbench link sends `product/set-field`
- **THEN** the client gets the result in less than 1 second

#### Scenario: A slow start of the process

- **WHEN** the process of `play` needs more than 10 seconds and less than 20 seconds to start, and then starts the construct at once
- **THEN** the part holds `play` with the status `running`

### Requirement: A product construct process that does not end at a stop

When a product construct process does not end in 2 seconds after the construct manager tells it to stop, the construct manager SHALL end it with `SIGKILL` and SHALL report the status `stopped`.

#### Scenario: A process that does not end

- **WHEN** a handler of a script of `play` does not end, and an input subsystem sends `constructs/stop` with `play` before the construct manager finds that `play` does not answer
- **THEN** the process of `play` ended at most 3 seconds later, and the part holds `play` with the status `stopped`

### Requirement: The terminal shows the process and the output of each product construct

The construct manager SHALL print `wishem: construct <id> runs in the process <pid>` when a product construct process starts, before the line of its link. It SHALL print each line that the process writes to its standard output or its standard error, after the text `wishem: construct <id>: `.

#### Scenario: The line of the process

- **WHEN** an input subsystem starts `play`
- **THEN** the terminal shows `wishem: construct play runs in the process <pid>` and then `wishem: construct play runs, link at ws://127.0.0.1:<port>/link`, and `<pid>` is the ID of the process of `play`

#### Scenario: A line of the product code

- **WHEN** a handler of a script of `play` writes `hello` with `console.log`
- **THEN** the terminal shows `wishem: construct play: hello`

### Requirement: The construct manager sends an added or removed entity

When a change of the product model needs no `store/replace-model` (see "A change that cannot keep the live values replaces the model"), the construct manager SHALL send one `store/add-entity` for each added entity, with its position in the new model, and one `store/remove-entity` for each removed entity. The entities that the two models both hold SHALL keep their live values, except the values that the change changes.

#### Scenario: An added entity

- **WHEN** a construct of the sample product is paused with a count of `25`, and an input subsystem sends `product/add-entity` with a second entity that has a `Counter` component with the count `1000`
- **THEN** the construct gets one `store/add-entity` with the source `construct-manager` and no `store/replace-model`, its store holds the sample entity with the count `25` and then the second entity with the count `1000`

#### Scenario: A removed entity

- **WHEN** a construct of the sample product is paused with a count of `25` and holds a second entity, and a person removes the second entity from the `state.json` of the product folder
- **THEN** the construct gets one `store/remove-entity` for the second entity and no `store/replace-model`, and it still holds the count `25`

#### Scenario: An entity at the start of the list

- **WHEN** a construct runs, and a person adds an entity before the sample entity in the `state.json` of the product folder
- **THEN** the construct gets one `store/add-entity` with the `index` 0, and the order of the entities in its store is the order of the product model

#### Scenario: A rewind of the workbench after a removal

- **WHEN** the product holds three entities, an input removes the second one, and `hub/rewind` of the workbench returns the part `product` to the state before that input
- **THEN** the construct gets one `store/add-entity` with the `index` 1 and the authored values of that entity, and the other two entities keep their live values

#### Scenario: A rewind of the workbench after an addition

- **WHEN** an input added an entity to the product, and `hub/rewind` of the workbench returns the part `product` to the state before that input
- **THEN** the construct gets one `store/remove-entity` for that entity

#### Scenario: An addition, a removal, and a value in one change

- **WHEN** a person adds one entity, removes a different entity, and changes the color of the sample entity in one write of the `state.json` of the product folder
- **THEN** the construct gets one `store/add-entity`, one `store/set-field`, and one `store/remove-entity`, no `store/replace-model`, and the count of the sample entity keeps its live value

### Requirement: The inputs of an entity change are accepted in order

The construct manager SHALL send the inputs of a change that adds or removes entities in an order in which a store that holds the earlier product model accepts each input, and after the last input holds the new product model. A reference or a list of references that names an entity that is not yet in the store SHALL go in a `store/set-field` after the `store/add-entity` of that entity. A reference or a list between two removed entities SHALL be cleared before their removal.

#### Scenario: A new entity that refers to an entity of the store

- **WHEN** one change adds an entity whose reference field names the sample entity
- **THEN** the construct gets one `store/add-entity` with the reference, and the store accepts it

#### Scenario: An entity of the store that refers to a new entity

- **WHEN** one change adds an entity and sets a reference field of an entity of the store to it
- **THEN** the construct gets the `store/add-entity` first and then the `store/set-field` of the reference, and the store accepts each one

#### Scenario: Two new entities that refer to each other

- **WHEN** one change adds the entities `a` and `b`, the reference field of `a` names `b`, and the reference field of `b` names `a`
- **THEN** the construct gets `store/add-entity` of `a` with no value for the field, `store/add-entity` of `b` with its reference, and then `store/set-field` of the reference of `a`, and the store accepts each one

#### Scenario: Two removed entities that refer to each other

- **WHEN** one change removes the entities `a` and `b`, and each one has a reference field that names the other
- **THEN** the construct gets `store/clear-field` of each of the two references, and then `store/remove-entity` of `a` and of `b`, and the store accepts each one

#### Scenario: A reference that moves from a removed entity to a new entity

- **WHEN** a reference field of the sample entity names the entity `a`, and one change removes `a`, adds the entity `b`, and sets the reference to `b`
- **THEN** the construct gets `store/add-entity` of `b`, then `store/set-field` of the reference, and then `store/remove-entity` of `a`, and the store accepts each one

#### Scenario: A list that holds a removed entity

- **WHEN** a `reference-list` field of an entity of the store holds the IDs of `a` and `b`, and one change removes `a` and removes its ID from the list
- **THEN** the construct gets one `store/set-field` of the full list with only the ID of `b`, and then `store/remove-entity` of `a`, and the store accepts each one

#### Scenario: Two new entities in the lists of each other

- **WHEN** one change adds the entities `a` and `b`, the `reference-list` field of `a` holds the ID of `b`, and the `reference-list` field of `b` holds the ID of `a`
- **THEN** the construct gets `store/add-entity` of `a` with no value for the list, `store/add-entity` of `b` with its list, and then `store/set-field` of the list of `a`, and the store accepts each one

#### Scenario: Two removed entities in the lists of each other

- **WHEN** one change removes the entities `a` and `b`, and the `reference-list` field of each one holds the ID of the other
- **THEN** the construct gets `store/clear-field` of each of the two lists, and then `store/remove-entity` of `a` and of `b`, and the store accepts each one

#### Scenario: An entity that refers to itself

- **WHEN** one change adds an entity whose reference field names that same entity
- **THEN** the construct gets one `store/add-entity` with the reference, and the store accepts it

### Requirement: A change that cannot keep the live values replaces the model

The construct manager SHALL send one `store/replace-model` with the new model to each running product construct when a change of the product model changes the order of the entities, of the assets, or of the components of a kept owner, gives a kept component ID a different type, or adds a component whose ID the earlier model holds. Another change SHALL NOT send it.

#### Scenario: A new order of the entities

- **WHEN** a construct runs with two entities, and a person changes the order of the two entities in the `state.json` of the product folder
- **THEN** the construct gets one `store/replace-model` with the product model

#### Scenario: A new order of the components

- **WHEN** a construct runs, and a person changes the order of the `Counter` component and the `Color` component of the sample entity in the `state.json` of the product folder
- **THEN** the construct gets one `store/replace-model` with the product model

#### Scenario: A component with a new type

- **WHEN** a construct runs, and a person changes the type of the `Color` component of the sample entity to a different component type in the `state.json` of the product folder, and keeps its ID
- **THEN** the construct gets one `store/replace-model` with the product model

#### Scenario: A second component of one type

- **WHEN** a construct runs, and a person adds a second `Color` component to the sample entity in the `state.json` of the product folder
- **THEN** the construct gets one `store/add-component` and no `store/replace-model`, and its store holds the two `Color` components

#### Scenario: An added entity and a change of a definition

- **WHEN** a construct of the sample product is paused with a count of `25`, and one change of the product model adds an entity and changes the label of a component type
- **THEN** the construct gets one `store/replace-definitions` and then one `store/add-entity`, no `store/replace-model`, and it still holds the count `25`

#### Scenario: A new component of an asset

- **WHEN** a construct runs, and a person adds a component to an asset in the `state.json` of the product folder
- **THEN** the construct gets one `store/add-component` and no `store/replace-model`

#### Scenario: A new order of the assets

- **WHEN** a construct runs with two assets, and a person changes the order of the two assets in the `state.json` of the product folder
- **THEN** the construct gets one `store/replace-model` with the product model

#### Scenario: A component that moves to a different entity

- **WHEN** a construct runs with two entities, and a person moves the `Color` component from the sample entity to the second entity in the `state.json` of the product folder, and keeps its ID
- **THEN** the construct gets one `store/replace-model` with the product model

#### Scenario: An added asset with the component ID of a removed entity

- **WHEN** one change removes an entity and adds an asset whose component has the ID of a component of that entity
- **THEN** the construct gets one `store/replace-model` with the product model

### Requirement: A product construct can serve other requests on the port of its link

The function that starts a product construct SHALL take an optional request handler, and SHALL give it to the server of its link. The product construct SHALL give the HTTP address of that server. The construct manager SHALL start each product construct with no handler except the bytes handler.

#### Scenario: A handler

- **WHEN** a program starts a product construct on port 0 with a handler that answers `GET /` with status 200
- **THEN** `GET /` at the HTTP address of the construct gets status 200, and the link at the same port gives `welcome`

#### Scenario: The construct manager

- **WHEN** the construct manager starts the construct `play`
- **THEN** `GET /` at the address of its link gets status 404

### Requirement: The construct manager sends each change of a flag enabled

For a changed flag `enabled` of an entity, of an asset, or of a component, the construct manager SHALL send one `store/set-entity-enabled`, `store/set-asset-enabled`, or `store/set-component-enabled` to each running product construct, with the source `construct-manager`. Each other flag and each value SHALL keep its live value. A field input SHALL hold the ID of its component.

#### Scenario: A disabled component

- **WHEN** a construct of the sample product is paused with a count of `25`, and an input subsystem sends `product/set-component-enabled` with the ID of the `Counter` component and `false` in the workbench
- **THEN** the construct gets one `store/set-component-enabled` with the source `construct-manager` and no `store/replace-model`, and its store still holds the count `25`

#### Scenario: A hand edit of the flag of an entity

- **WHEN** a construct of the sample product runs, and a person changes `enabled` of the sample entity to `false` in the `state.json` of the product folder
- **THEN** the construct gets one `store/set-entity-enabled` with `false`, and its count stops at its live value

#### Scenario: A rewind of the workbench after a change of a flag

- **WHEN** an input set `enabled` of a component to `false`, and `hub/rewind` of the workbench returns the part `product` to the state before that input
- **THEN** the construct gets one `store/set-component-enabled` with `true`

#### Scenario: A disabled asset

- **WHEN** a construct runs with one asset, and an input subsystem sends `product/set-asset-enabled` with the ID of the asset and `false` in the workbench
- **THEN** the construct gets one `store/set-asset-enabled` with `false` and no `store/replace-model`

### Requirement: The construct manager sends each change of the assets

When a change of the product model needs no `store/replace-model` (see "A change that cannot keep the live values replaces the model"), the construct manager SHALL send one `store/add-asset` for each added asset, with its position, one `store/remove-asset` for each removed asset, and `store/set-field` and `store/clear-field` for each changed value of a component of an asset. The live values of the entities SHALL stay.

#### Scenario: A new hash

- **WHEN** a construct of a product with one asset is paused with a count of `25`, and an input subsystem sends `product/set-field` with a new hash for the `bytes` field of the asset in the workbench
- **THEN** the construct gets one `store/set-field` with the source `construct-manager` and no `store/replace-model`, its asset holds the new hash, and its store still holds the count `25`

#### Scenario: An added asset

- **WHEN** a construct runs, and an input subsystem sends `product/add-asset` in the workbench
- **THEN** the construct gets one `store/add-asset` and no `store/replace-model`

#### Scenario: A removed asset

- **WHEN** a construct runs with an asset that no field names, and a person removes the asset from the `state.json` of the product folder
- **THEN** the construct gets one `store/remove-asset` and no `store/replace-model`

#### Scenario: A rewind of the workbench after a change of a hash

- **WHEN** an input set the hash of an asset from `H1` to `H2` in the workbench, and `hub/rewind` of the workbench returns the part `product` to the state before that input
- **THEN** the construct gets one `store/set-field` with `H1`

### Requirement: The inputs of a change of the assets are accepted in order

The construct manager SHALL send the inputs of a change in an order in which a store that holds the earlier product model accepts each input. Each `store/add-asset` SHALL come before each `store/add-entity`, and each `store/remove-entity` before each `store/remove-asset`. A value that names a thing that is not yet in the store SHALL go in a later `store/set-field`. A value between two removed things SHALL be cleared before the removals.

#### Scenario: A new entity that uses a new asset

- **WHEN** one change adds the asset `ring` and the entity `hero`, and an `asset` field of `hero` names `ring`
- **THEN** the construct gets `store/add-asset` of `ring` and then `store/add-entity` of `hero` with the value, and the store accepts each one

#### Scenario: An entity of the store that uses a new asset

- **WHEN** one change adds the asset `gem` and sets an `asset` field of the sample entity to `gem`
- **THEN** the construct gets `store/add-asset` first and then the `store/set-field`, and the store accepts each one

#### Scenario: A use that moves from a removed asset to a new asset

- **WHEN** an `asset` field of the sample entity names the asset `ring`, and one change removes `ring`, adds the asset `gem`, and sets the field to `gem`
- **THEN** the construct gets `store/add-asset` of `gem`, then `store/set-field` of the field, and then `store/remove-asset` of `ring`, and the store accepts each one

#### Scenario: A removed entity that uses a removed asset

- **WHEN** one change removes the entity `hero` and the asset `ring`, and an `asset` field of `hero` names `ring`
- **THEN** the construct gets `store/remove-entity` of `hero` and then `store/remove-asset` of `ring`, and the store accepts each one

#### Scenario: A new asset that refers to a new entity

- **WHEN** one change adds the entity `room` and the asset `map`, and a `reference` field of `map` names `room`
- **THEN** the construct gets `store/add-asset` of `map` with no value for the field, `store/add-entity` of `room`, and then `store/set-field` of the reference, and the store accepts each one

#### Scenario: Two removed assets that name each other

- **WHEN** one change removes the assets `a` and `b`, and an `asset` field of each one names the other
- **THEN** the construct gets `store/clear-field` of each of the two fields, and then `store/remove-asset` of `a` and of `b`, and the store accepts each one

### Requirement: A product construct starts its scripts before the other inputs

A product construct SHALL apply `update/start` after its hub starts and before the first input of the clock, of the construct manager, or of a link, except an input that a test sends while the start is held. A test option of the product construct SHALL hold the start before `update/start`, so that a test can send an input at that point.

#### Scenario: The first input

- **WHEN** `play` starts with the scripts of the sample product, and a client reads the record of its hub
- **THEN** the input with the sequence number 1 is `update/start`

#### Scenario: An input during the hold

- **WHEN** a test starts a product construct with the hold option, sends `store/set-field` with a new count while the start is held, and then releases the hold
- **THEN** the record holds `store/set-field` before `update/start`, no handler ran for `store/set-field`, and the handler of `start` got the new count

### Requirement: Each process that loads product scripts runs with the permission model

`childProcessLauncher` and `checkProductScripts` SHALL start each process with `--permission`, one `--allow-fs-read` for the real folder of each package that the process can import, one for the folder of the scripts, the package read paths of a project, and no other `--allow-*` flag and no variable in the environment, except as the next requirement says. A script that reads a file outside these folders, writes a file, or starts a process or a worker SHALL get `ERR_ACCESS_DENIED`.

#### Scenario: A handler reads a file

- **WHEN** a test writes a secret text to a file in a new temporary folder, the handler of `start` of a script reads that file, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`, and no field of the store holds the secret text

#### Scenario: A handler starts a child process

- **WHEN** the handler of `start` of a script calls `spawnSync('node', ['--version'])`, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`

#### Scenario: A handler reads an inherited secret

- **WHEN** the workbench process has the environment variable `WISHEM_TEST_SECRET`, the handler of `start` of a script writes `process.env.WISHEM_TEST_SECRET ?? 'none'` into a text field, and an input subsystem starts `play`
- **THEN** the field holds `none`

#### Scenario: A script reads a file when the check loads it

- **WHEN** a script reads the secret file of a test at the top level of its code file, and the check of the product scripts runs
- **THEN** the result of the check is `ok: false` with the reason `scripts` and a message that names the code file and holds `ERR_ACCESS_DENIED`

#### Scenario: The flags of a product construct process

- **WHEN** the construct manager starts `play`
- **THEN** `process.execArgv` of the process of `play` holds `--permission`, `--allow-net`, and `--allow-fs-read` flags and no other flag, and `process.permission.has('child')`, `process.permission.has('worker')`, and `process.permission.has('fs.write')` are `false` in that process

#### Scenario: A handler starts a worker thread

- **WHEN** the handler of `start` of a script calls `new Worker(...)` of `node:worker_threads`, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`

#### Scenario: A handler writes a file

- **WHEN** the handler of `start` of a script writes a file in the folder of the product scripts, and an input subsystem starts `play`
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`, and the file does not exist

#### Scenario: The read paths are the real folders of the packages

- **WHEN** `scriptProcessOptions` makes the read paths in a checkout of the repository
- **THEN** each read path is the real path of a package folder or of the folder of the product scripts, and no read path is the model folder, the home folder, or the root of the repository

#### Scenario: The installed workbench grants its node_modules folder

- **WHEN** `scriptProcessOptions` makes the read paths and the `package.json` of `@thrashplay/wishem-construct-manager` is in a `node_modules` folder and has no `dependencies` field
- **THEN** the read paths hold the real path of that `node_modules` folder, and no read path is a folder above it

#### Scenario: A product construct process ends when its parent is killed

- **WHEN** a test runs `childProcessLauncher` in a child process with a script whose handler is `for (;;) {}`, the construct is running, and the test sends `SIGKILL` to that parent process
- **THEN** the product construct process ends within 5 seconds

### Requirement: The network flag and the Windows variable of a process that loads product scripts

On Node.js 25 or later, `scriptProcessOptions` SHALL add `--allow-net` for a product construct process, because the process serves its link, and for a process with the option `net` (a task process), and SHALL NOT add it for a check or for the workbench script process. On Windows, the environment SHALL hold `SystemRoot` of the process that starts it, and no other variable.

#### Scenario: The flags for each version of Node.js

- **WHEN** `scriptProcessOptions` makes the flags for Node.js `24.16.0` and for Node.js `26.1.0`, for a product construct process and for a check
- **THEN** only the flags of a product construct process for `26.1.0` hold `--allow-net`, and each list holds `--permission` and only `--allow-fs-read` flags other than that

#### Scenario: The flags of a process with the option net

- **WHEN** `scriptProcessOptions` makes the flags with `link` `false` and `net` `true` for Node.js `26.1.0` and for Node.js `24.16.0`
- **THEN** only the flags for `26.1.0` hold `--allow-net`, and with `net` `false` neither list holds it

#### Scenario: The environment on Windows

- **WHEN** `scriptProcessOptions` makes the environment on Windows, and the parent environment has `SystemRoot` and `WISHEM_TEST_SECRET`
- **THEN** the environment holds only `SystemRoot`, and on Linux it holds no variable

### Requirement: Each product construct process loads the product scripts at its start and at each change

Each product construct process SHALL load the scripts of the product scripts folder when it starts, and the process of the workbench SHALL NOT load them. A change of a file SHALL make each product construct that runs load the scripts again, as "A running product construct loads a changed script again" says. A product construct that starts after the change SHALL run the changed code. When a script cannot be loaded or is not correct at the start, the start SHALL fail with the reason.

#### Scenario: A new version of a script

- **WHEN** `play` runs the scripts, a person changes the handler of `Count` to add `10` at each tick, and an input subsystem sends `constructs/stop` and then `constructs/start` with `play`
- **THEN** the count of the new `play` grows by `10` at each tick

#### Scenario: A running construct loads the new code

- **WHEN** `play` runs the scripts, and a person changes the handler of `Count` to add `10` at each tick
- **THEN** after the reload, the count of `play` grows by `10` at each tick from the count that it had, and the process of `play` is the same process

#### Scenario: A script that cannot be loaded

- **WHEN** a person changes `Count.ts` to a text that is not correct TypeScript, and an input subsystem starts `play`
- **THEN** the part holds `play` with the status `failed` and a message that names `Count.ts`, and the workbench continues

### Requirement: A running product construct loads a changed script again

Each product construct process with product scripts SHALL watch their folder from before it reports that it runs until it ends. When the content of a file of a script changes, the process SHALL load the folder again and send `update/reload`. When the load fails, it SHALL send `update/reload-failed`, and the earlier code SHALL run. A change that gives the same content SHALL send no input.

#### Scenario: The record

- **WHEN** `play` runs, a person changes `Count.ts`, and a client reads the record of `play`
- **THEN** the record holds one `update/start` and, after the inputs of the time before the change, `update/reload` from the source `scripts`

#### Scenario: The live state stays

- **WHEN** `play` is paused with the count `7`, the model has the count `0`, and a person changes the handler of `Count` to add `10`
- **THEN** after the reload the count is still `7`, and after one step it is `17`

#### Scenario: A file that does not load

- **WHEN** `play` runs, and a person changes `Count.ts` to a text that is not correct TypeScript
- **THEN** the part `update` of `play` holds `reloadError` with a message that names `Count.ts`, the status of `play` stays `running`, and the count still grows by the step of the earlier code

#### Scenario: The same content

- **WHEN** `play` runs, and a person writes `Count.ts` again with the same content
- **THEN** the record of `play` gets no `update/reload`

#### Scenario: The correction of a failed reload with the earlier content

- **WHEN** the part `update` of `play` holds `reloadError` after a change of `Count.ts`, and a person writes the earlier content of `Count.ts` again
- **THEN** the record gets `update/reload` with the version that runs, `reloadError` is `null`, and no handler of `reload` runs

#### Scenario: The first change after the start

- **WHEN** `play` runs, no file changed since its start, and a person changes the handler of `Count` to add `10`
- **THEN** the record gets `update/reload` with the version 2, and the next tick adds `10`

#### Scenario: A change while a reload runs

- **WHEN** a person changes `Count.ts` two times, and the second change comes while the load of the first change runs
- **THEN** the record holds `update/reload` with the version 2 and then `update/reload` with the version 3, and the code of the last content runs

#### Scenario: Many loads

- **WHEN** the process of `play` has imported its scripts 500 times
- **THEN** the terminal shows one line that says that each load stays in memory and that Stop and Run frees it

#### Scenario: The terminal

- **WHEN** a person changes `Count.ts` and the reload succeeds, and later a person writes an error into `Count.ts`
- **THEN** the terminal shows `wishem: construct play: the scripts are loaded again (version 2): Count` and then `wishem: construct play: the scripts cannot be loaded again: Count.ts: the code file cannot be loaded: <message>`

### Requirement: A change of a script during the start of a product construct is loaded

A product construct SHALL load a change of a file of a script that comes after the load of its start and before it reports that it runs. The `update/reload` of that change SHALL come after `update/start` in the record.

#### Scenario: A change while the start is held

- **WHEN** a test starts a product construct with the hold option of the start, changes the handler of `Count` to add `10` while the start is held, and then releases the hold
- **THEN** the record holds `update/start` and then `update/reload` with the version 2, and the first tick after them adds `10`

#### Scenario: A change during the load of the start

- **WHEN** a person changes a file after the load of the start and before the watch of the process starts, and the process then starts the watch
- **THEN** the first scan of the watch finds the change, and the record holds `update/reload` after `update/start`

### Requirement: A step back keeps the current code of the scripts

A step back across a reload SHALL keep the code that the product construct loaded last. The product construct SHALL send `update/reload` after the `hub/rewind`, with no tick of the clock between them.

#### Scenario: A step back across a reload

- **WHEN** `play` is paused, `Count` adds `1`, the designer presses `Step`, a person changes `Count` to add `100`, the reload succeeds, and then the designer presses `Step back` and `Step`
- **THEN** the count after `Step back` is the count before the first step, the count after the second step is `100` more than that, and the record of `play` has no `time/advance` between the `hub/rewind` and the `update/reload`

### Requirement: A reloaded script runs with the permission model of its process

A product construct process SHALL load each version of the scripts in the same process, with the flags and the environment of its start. A reloaded script that reads a file outside the read paths, writes a file, starts a process or a worker, or reads an inherited variable SHALL get `ERR_ACCESS_DENIED` or no value.

#### Scenario: A reloaded handler reads a file

- **WHEN** a test writes a secret text to a file in a new temporary folder, `play` runs, and a person changes a script so that its handler of `reload` reads that file
- **THEN** the part `update` of `play` holds a fault of the event `reload` whose message holds `ERR_ACCESS_DENIED`, and no field of the store holds the secret text

#### Scenario: A reloaded code file reads a file when it loads

- **WHEN** a person changes a code file so that its top level reads the secret file, while `play` runs
- **THEN** `reloadError` of the part `update` of `play` holds a message that names the code file and holds `ERR_ACCESS_DENIED`

#### Scenario: A reloaded handler starts a child process

- **WHEN** a person changes a script so that its handler of `reload` calls `spawnSync('node', ['--version'])`, while `play` runs
- **THEN** the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`

#### Scenario: A reloaded handler reads an inherited secret

- **WHEN** the workbench process has the environment variable `WISHEM_TEST_SECRET`, and a person changes a script so that its handler of `reload` writes `process.env.WISHEM_TEST_SECRET ?? 'none'` into a text field, while `play` runs
- **THEN** the field holds `none`

#### Scenario: The same process and the same flags

- **WHEN** `play` loads its scripts again
- **THEN** the ID of the process of `play` does not change, `process.execArgv` of that process is the same as at its start, and `process.permission.has('child')`, `process.permission.has('worker')`, and `process.permission.has('fs.write')` are `false`

### Requirement: A product construct holds the byte index of the product

When the workbench construct has the part `product-bytes`, each product construct SHALL have the byte index `bytes` directly after `time`, and its store SHALL check its hashes against `bytes`. With no part `product-bytes`, a product construct SHALL have no byte index.

#### Scenario: A product construct of the workbench construct

- **WHEN** the workbench construct of `startConstruct` mounts a product, and an input subsystem starts `play`
- **THEN** the store of `play` refuses a `store/set-field` from a client of its link that sets a `bytes` field to a hash that its part `bytes` does not hold

#### Scenario: A reload of a script

- **WHEN** `play` has the part `bytes` with the entry of `H1`, and a script of the product scripts changes, so that `play` applies `update/reload`
- **THEN** the part `bytes` of `play` is the same object as before the reload

### Requirement: The construct manager sends the entries of the byte index of the product

When the workbench construct has the part `product-bytes`, the construct manager SHALL give each product construct the entries of `product-bytes` at its start. Before it sends the inputs of a change of the product, and after the `hub/rewind` of a step back, it SHALL send `bytes/add` for each entry of `product-bytes` that the part `bytes` of the product construct does not hold, with the source `construct-manager`.

#### Scenario: A new version of an asset

- **WHEN** `play` runs with a live count of `25`, and a person saves an asset file of the product with new bytes `H2`
- **THEN** the record of `play` holds `bytes/add` for `H2` and then `store/set-field` with `H2`, each with the source `construct-manager`, and the count stays `25` or more

#### Scenario: A new entry with no change of the product

- **WHEN** `play` runs, and a program calls `put` of the store `product` with new bytes
- **THEN** the part `bytes` of `play` holds the entry of the new hash, and the record of `play` holds no store input

#### Scenario: A step back across an add

- **WHEN** `play` is paused after a step, a person saves an asset file with new bytes `H2`, and then an input subsystem sends `constructs/rewind` with `ticks` set to `1`
- **THEN** the store of `play` holds `H2`, and the record of `play` holds `hub/rewind`, then `bytes/add` for `H2`, then the `store/set-field` with `H2`

#### Scenario: A rewind of the workbench

- **WHEN** a person saved an asset file with new bytes `H2`, and `hub/rewind` of the workbench returns the part `product` to `H1`
- **THEN** `play` gets one `store/set-field` with `H1`, and its part `bytes` still holds `H2`

### Requirement: A product construct serves the bytes of the product

A launcher SHALL take an optional function that reads the bytes of a hash. With it, each product construct that the launcher starts SHALL answer `/bytes/<hash>` on the port of its link, for each hash that its part `bytes` has. With no function, or with no part `bytes`, the path SHALL get status 404. With a function, that answer SHALL be the answer of the bytes handler. `wishem start` and the workbench process SHALL give the function that reads the bytes of the store `product`.

#### Scenario: The bytes of play

- **WHEN** `wishem start` runs with a product that has an asset with `H1`, and `play` is `running`
- **THEN** a request for `/bytes/<H1>` at the address of the link of `play` gets status 200, the 75 bytes, and the headers of the bytes handler

#### Scenario: New bytes while play runs

- **WHEN** a person saves the bytes of `H2` in the asset file, and the part `bytes` of `play` has the entry of `H2`
- **THEN** a request for `/bytes/<H2>` at `play` gets the bytes of `H2`

#### Scenario: A hash that play does not have

- **WHEN** a client asks `play` for a hash that its part `bytes` does not have
- **THEN** the response has status 404, and the launcher gets no request for the hash

### Requirement: The product construct process gets bytes through its IPC channel

The product construct process SHALL ask its parent for the bytes of a hash through its IPC channel and SHALL read no file of the product model folder for them. Two requests at the same time SHALL each get their own bytes. When the parent gives an error, or gives no answer in the answer limit, the request SHALL get status 503 and the construct SHALL continue. The parent SHALL read only a content hash.

#### Scenario: The permission model stays

- **WHEN** the launcher starts a product construct process with the function that reads bytes
- **THEN** the flags of the process are the flags of a start with no function

#### Scenario: Two hashes at the same time

- **WHEN** a client asks `play` for `H1` and `H2` at the same time, and the read of `H1` ends after the read of `H2`
- **THEN** each response holds the bytes of its own hash

#### Scenario: A read that fails

- **WHEN** the function that reads bytes rejects
- **THEN** the response has status 503, `play` is still `running`, and a next request with a read that resolves gets status 200

#### Scenario: A read that does not end

- **WHEN** the function that reads bytes never settles
- **THEN** the response has status 503 after the answer limit, the read uses no place of the 4 active requests after that limit, and `play` is still `running`

#### Scenario: A stop during a read

- **WHEN** the construct manager stops `play` while a read of bytes is not complete
- **THEN** the process of `play` ends, the request of the client ends, and the later end of the read causes no error in the parent

### Requirement: The parent limits the requests for bytes

For each product construct, the parent SHALL have at most 4 requests active and at most 256 requests in a queue, and SHALL give an error for each request above.

#### Scenario: Many requests at the same time

- **WHEN** a product construct sends 261 requests and no read ends
- **THEN** the function that reads bytes gets 4 calls, request 261 gets an error at once, and the end of one read gives the fifth call

### Requirement: The check of the product scripts gives the folder of a failed package

When the check process of `checkProductScripts` refuses the scripts with a `ScriptError` that has `packageFolder`, the result SHALL be `{ ok: false, reason: 'scripts', message, packageFolder }`. Each other result SHALL have no `packageFolder`.

#### Scenario: A package that throws at the load

- **WHEN** `checkProductScripts` checks a folder in which `Count.ts` imports a package that throws when it loads
- **THEN** the result has `reason` `scripts` and the folder of the package as `packageFolder`

#### Scenario: A script that throws at the load

- **WHEN** `checkProductScripts` checks a folder in which `Count.ts` throws when it loads
- **THEN** the result has `reason` `scripts` and no `packageFolder`

### Requirement: The construct manager sends a change of the definitions

When a change of the product model changes the definitions and needs no `store/replace-model`, the construct manager SHALL send `store/replace-definitions` to each running product construct, with the source `construct-manager`. Each value whose field keeps its `type`, `accept`, and `requires` SHALL keep its live value. A value of a removed field SHALL be removed. A field with a changed `type`, `accept`, or `requires` SHALL get its authored value, or no value.

#### Scenario: A new component type

- **WHEN** a construct of the sample product is paused with a count of `25`, and an input subsystem sends `product/add-component-type` with the type `Speed`
- **THEN** the construct gets one `store/replace-definitions` and no `store/replace-model`, its definitions hold `Speed`, and it still holds the count `25`

#### Scenario: A new field

- **WHEN** a construct of the sample product is paused with a count of `25`, and an input subsystem sends `product/add-field` with the field `step` for `Counter`
- **THEN** the construct gets one `store/replace-definitions`, the definition of `Counter` holds `step`, the `Counter` component has no value for `step`, and it still holds the count `25`

#### Scenario: A removed field

- **WHEN** a construct of the sample product is paused with a count of `25`, and an input subsystem sends `product/remove-field` for the field `color` of `Color`
- **THEN** the construct gets one `store/replace-definitions`, its `Color` component has no value, and it still holds the count `25`

#### Scenario: A removed component type

- **WHEN** a construct of a product with the type `Speed` that no component has is paused with a count of `25`, and an input subsystem sends `product/remove-component-type` for `Speed`
- **THEN** the construct gets one `store/replace-definitions`, its definitions hold no `Speed`, and it still holds the count `25`

#### Scenario: A field with a new type

- **WHEN** a construct of the sample product is paused with a count of `25` and the color `#1d4ed8`, and one `product/replace-model` changes the type of the field `color` to `number` and its authored value to `7`
- **THEN** the `Color` component of the construct holds `7`, and the construct still holds the count `25`

#### Scenario: An undo of a new component type

- **WHEN** a construct is paused with a count of `25`, an input adds the type `Speed`, the count becomes `30`, and `hub/rewind` of the workbench returns the part `product` to the state before that input
- **THEN** the construct gets one `store/replace-definitions`, its definitions hold no `Speed`, and it still holds the count `30`

#### Scenario: A change of a definition while the construct runs

- **WHEN** a construct of the sample product runs with a count that ticks raised above its authored value, and one `product/replace-model` adds the field `step` for `Counter` and a second `Color` component
- **THEN** the construct gets one `store/replace-definitions` and one `store/add-component`, no `store/replace-model`, and no refusal of an input, and its count is not less than the count before the change and is not the authored value

### Requirement: The construct manager sends an added or removed component

When a change of the product model needs no `store/replace-model`, the construct manager SHALL send one `store/add-component` for each component that it adds to a kept entity or asset, with its position and its authored values, and one `store/remove-component` for each component that it removes from a kept entity or asset. Each other component SHALL keep its live values.

#### Scenario: A new component

- **WHEN** a construct of the sample product is paused with a count of `25`, and an input subsystem sends `product/add-component` with a second `Color` component with the color `#b91c1c` for the sample entity
- **THEN** the construct gets one `store/add-component` and no `store/replace-model`, its sample entity holds the new component with `#b91c1c` at the end, and it still holds the count `25`

#### Scenario: A removed component

- **WHEN** a construct of the sample product is paused with a count of `25`, and an input subsystem sends `product/remove-component` for the `Color` component
- **THEN** the construct gets one `store/remove-component` and no `store/replace-model`, and it still holds the count `25`

#### Scenario: An undo of a removed component

- **WHEN** a construct of the sample product is paused with a count of `25`, an input removes the `Color` component, and `hub/rewind` of the workbench returns the part `product` to the state before that input
- **THEN** the construct gets one `store/add-component` with no `index` (the end of the list, because the `Color` component is the last one) and its authored color, and it still holds the count `25`

#### Scenario: An undo while the construct runs

- **WHEN** a construct of the sample product runs with a count that ticks raised above its authored value, an input adds a second `Color` component, and `hub/rewind` of the workbench returns the part `product` to the state before that input
- **THEN** the construct gets one `store/remove-component` and no `store/replace-model`, and its count is not less than the count before the rewind

### Requirement: The inputs of a change of the definitions are accepted in order

The construct manager SHALL send a change in an order in which a store that holds the earlier model accepts each input. The first `store/replace-definitions` SHALL come before each addition. When a component of the earlier model has a type that the new list does not hold, the change SHALL keep each such type in the first `store/replace-definitions`, remove the components, and remove the types in a last `store/replace-definitions`. Else the change SHALL have one `store/replace-definitions`.

#### Scenario: A removed type and its components in one change

- **WHEN** one change of the product model removes the type `Speed` and a `Speed` component of the sample entity
- **THEN** the construct gets `store/replace-definitions` that still holds `Speed`, then `store/remove-component` of the `Speed` component, then `store/replace-definitions` with no `Speed`, and the store accepts each one

#### Scenario: A new type and its component in one change

- **WHEN** a person adds the type `Speed` and a `Speed` component of the sample entity in one write of the product folder
- **THEN** the construct gets `store/replace-definitions` and then `store/add-component`, and the store accepts each one

#### Scenario: A removed field and a removed entity that holds a value

- **WHEN** one change removes the field `target` of a type and an entity whose component holds a value of `target` that names a different removed entity
- **THEN** the construct gets no `store/clear-field` for `target`, and the store accepts each input of the change

### Requirement: A value waits or is cleared when it would block an input

A value that names a kept asset that does not yet hold a component of the type that its field requires SHALL wait until the asset holds it. A value that blocks a removal SHALL be cleared before the removal. The store SHALL accept each input.

#### Scenario: A removed type with two removed entities that name each other

- **WHEN** one change removes a type `Link` with a `reference` field, and two entities whose `Link` components name each other
- **THEN** the construct gets `store/replace-definitions` that holds `Link`, a `store/clear-field` for each of the two values, the removals of the two components and the two entities, and a last `store/replace-definitions` with no `Link`, and the store accepts each input

#### Scenario: A kept asset that gets its required component and a new owner that uses it

- **WHEN** one change adds the component `Image` to a kept asset and adds an entity whose `Sprite` component has an `asset` field, which requires `Image`, that names the asset
- **THEN** the construct gets `store/add-entity` with no value for that field, then `store/add-component` for the asset, then `store/set-field` with the asset, and the store accepts each input

#### Scenario: A kept asset that loses its required component and an owner that used it

- **WHEN** one change removes the component `Image` of a kept asset and removes an entity whose `Sprite` component names the asset in a field that requires `Image`
- **THEN** the construct gets `store/clear-field` for that value before `store/remove-component` for the `Image` component, and then `store/remove-entity`, and the store accepts each input

#### Scenario: A kept removed type that requires another removed type

- **WHEN** one change removes a type `Skin` with an `asset` field that requires a type `Layer`, one `Skin` component with no value, and the type `Layer`, and no component has `Layer`
- **THEN** the construct gets one `store/replace-definitions` that holds `Skin` and `Layer`, one `store/remove-component` of the `Skin` component, and a last `store/replace-definitions` with neither, and the store accepts each input

### Requirement: A list of assets waits for its assets and is cleared before a removal

An `asset-list` value SHALL wait for its `store/set-field` until each asset that it names is in the product construct and holds the component that the field requires. An `asset-list` value that blocks a removal of an asset or of a component SHALL be cleared before that removal. The store SHALL accept each input, and the live values of the other fields SHALL stay.

#### Scenario: A list that names a new asset

- **WHEN** one change of the product adds the asset `second` and adds its ID to the `asset-list` field `frames` of a kept entity
- **THEN** the construct gets `store/add-asset` for `second` before the `store/set-field` of `frames`, and the store accepts each input

#### Scenario: A removed asset and a removed owner of the list

- **WHEN** one change removes the asset `first` and removes the entity whose `frames` list holds the ID of `first`
- **THEN** the construct gets `store/remove-entity` of the owner before `store/remove-asset` of `first`, with no `store/clear-field` of `frames`, and the store accepts each input

#### Scenario: A list item that loses its required component

- **WHEN** one change removes the `Image` component of a kept asset and removes the entity whose `frames` list, which requires `Image`, names the asset
- **THEN** the construct gets `store/clear-field` of `frames` before `store/remove-component` of the `Image` component, and the store accepts each input

### Requirement: A list of images waits for its candidates and is cleared before a removal

An `image-list` value SHALL wait for its `store/set-field` until each asset that the `candidate` of an item names is in the product construct. An `image-list` value that blocks the removal of an asset SHALL be cleared before that removal. The store SHALL accept each input, and the live values of the other fields SHALL stay.

#### Scenario: A list that names a new candidate

- **WHEN** one change of the product adds the asset `second` and sets `images` of a kept entity to a list whose item names `second` as `candidate`
- **THEN** the construct gets `store/add-asset` for `second` before the `store/set-field` of `images`, and the store accepts each input

#### Scenario: A removed candidate of a kept list

- **WHEN** one change removes the asset `first` and sets `images` of a kept entity from a list whose item names `first` to a list with no candidate
- **THEN** the construct gets the `store/set-field` of the new list before `store/remove-asset` of `first`, and the store accepts each input

#### Scenario: A removed candidate and a removed component that holds the list

- **WHEN** one change removes the asset `first` and removes the `Step` component of a kept entity, whose `images` names `first`
- **THEN** the construct gets `store/remove-component` of `Step` before `store/remove-asset` of `first`, and the store accepts each input

#### Scenario: A list with no candidate

- **WHEN** one change sets `images` of a kept entity to a list whose items have no `candidate`
- **THEN** the construct gets one `store/set-field` of `images`, and the live values of the other fields stay

### Requirement: A task runs only in a task process

Task code SHALL run only in a task process, never in a process that holds the hub or a link. A task process SHALL run with the options of `scriptProcessOptions(folder, { link: false, net: true })`: the permission model, the read paths of its scripts folder, no write, no child process, no worker thread, no variable, and `--allow-net` on Node.js 25 or later. It SHALL serve no link and SHALL have no connection to the hub. It SHALL get only the task request and a byte channel to its parent.

#### Scenario: A reference to a target store

- **WHEN** a task process starts with `targets` that name a target store, and a task calls `ref` for a reference into that store
- **THEN** `ref` gives the same result as in a task that runs in the construct itself

#### Scenario: A task uses the network

- **WHEN** a task process runs a task that fetches a PNG from the local service on Node.js 26
- **THEN** the service logs one request, and the outcome holds the hash of the put

#### Scenario: The network on Node.js 24

- **WHEN** the test of the network grant runs on Node.js 24
- **THEN** the test is skipped with the reason `Node.js 24 has no network permission.`

### Requirement: The parent of a task process starts it, ends it, and filters its warning

The parent SHALL start a task process at its first task and SHALL kill it when the parent closes. When the task process ends, each open task SHALL fail, and the next task SHALL start a new task process. The parent SHALL drop the `ExperimentalWarning` line of `--allow-net` and the line after it from the standard error of the task process.

#### Scenario: The warning of the flag

- **WHEN** a task process starts on Node.js 26
- **THEN** the lines of its standard error that the parent passes on hold no `ExperimentalWarning`

#### Scenario: The task process ends during a task

- **WHEN** a task works, and its task process ends with the signal `SIGKILL`
- **THEN** the outcome of the task is the error `The task process ended (SIGKILL).`, and the next task starts a new task process

### Requirement: A task process runs the code of the digest of the mark

A task process SHALL load its scripts folder with the loader of the scripts and SHALL keep each set by its digest. When the folder does not give the digest of the mark, the task SHALL fail.

#### Scenario: The code changed

- **WHEN** the digest of a mark is not the digest of the scripts folder that the task process loads
- **THEN** the task fails with `The code of the script <name> changed before the task ran.`

### Requirement: A product construct runs its tasks

A product construct SHALL have the part `tasks` and SHALL attach the task runner before `update/start`, in its own process. In the workbench, the launcher SHALL start one task process for each product construct process and SHALL pass the task messages between them. The launcher SHALL write the bytes of a put to the hidden store of the product model folder, with no input to the workbench construct. The product construct process SHALL then add the entry with `addBytes`.

#### Scenario: A product task stores a PNG

- **WHEN** a product script has a task that fetches a PNG from the local service and returns `{ image: hash }`, and the stage sends its custom event to the product construct `play`
- **THEN** the field of the product construct holds the hash, `/constructs/play/bytes/<hash>` gives the PNG, `.wishem/blobs/<hash>` of the product model folder exists, and the record of the workbench construct holds no input of the task

#### Scenario: A task on start

- **WHEN** a product script has `start: task(...)`, and the product construct `play` starts
- **THEN** the task runs one time, and its entry is `idle` after the result

#### Scenario: A put that is too large

- **WHEN** a product task puts more than 32 MiB
- **THEN** `bytes.put` rejects with `The bytes are larger than 32 MiB.`, and no file is written

#### Scenario: A step back in the stage

- **WHEN** the task of `play` changed `image` from `H1` to `H2`, and a person steps back in the stage to the `bytes/add` input of the task, after its mark and before its result, and then runs the time again
- **THEN** `image` is `H1`, the entry is `interrupted`, the record of `play` holds `tasks/interrupt`, and the local service gets no new request

### Requirement: The link refuses the inputs of the task runner

Each link that `serveHub` serves SHALL refuse `tasks/result`, `tasks/progress`, and `tasks/interrupt` from a client, with the reason `not-permitted` and the message `The link does not permit the input <type>.` The check SHALL use the type only, so it SHALL hold for each subsystem ID that a client picks, also `task-runner`. The hub SHALL get no input. `tasks/stop` SHALL stay permitted.

#### Scenario: A page sends a task result

- **WHEN** a page client of the link sends `tasks/result` for a working task of `C`
- **THEN** the client gets `not-permitted`, the record holds no input, and the entry of `C` stays `working`

#### Scenario: A client picks the ID task-runner

- **WHEN** a client of the link joins with the subsystem ID `task-runner` and sends `tasks/progress`
- **THEN** the client gets `not-permitted`, and the record holds no input

#### Scenario: A page stops a task

- **WHEN** a page client sends `tasks/stop` for a working task of `C`
- **THEN** the hub accepts the input, and the entry of `C` is `failed` with `The task was stopped.`

### Requirement: A product construct can start for a play-test

A launch with the option `playTest` SHALL start a product construct with no clock and no watch of the product scripts folder. The launcher SHALL attach the input port with the ID `playTest.input` in place of `construct-manager`. Each other part of the launch SHALL stay: the process, the permission model, the scripts at the start, `update/start` as the first input, the byte index, the bytes, the link, and the reaper. The launch SHALL attach no task runner and SHALL start no task process.

#### Scenario: No clock

- **WHEN** a launcher starts a construct with `playTest`, and its input port sends `time/set-running` with `running` `true`
- **THEN** the part `time` holds `ticks` `0` after 1 second

#### Scenario: The source of the inputs

- **WHEN** a launcher starts a construct with `playTest: { input: 'wish-1' }`, and the input port sends one tick
- **THEN** the record holds `update/start` and then `time/advance` from the source `wish-1`, and no subsystem `construct-manager` is attached

#### Scenario: No reload

- **WHEN** a construct with `playTest` runs, and a person changes the handler of `Count` to add `10`
- **THEN** the record of the construct gets no `update/reload`, and the next tick adds `1`

#### Scenario: No task runs

- **WHEN** a launcher with `productScripts` and `writeBytes` starts a construct with `playTest`, and the input port sends the custom event of a task handler
- **THEN** the entry of the component in the part `tasks` is `working`, no task process starts, and `writeBytes` is not called

#### Scenario: The child process

- **WHEN** `childProcessLauncher` starts a construct with `playTest`
- **THEN** the construct runs in a product construct process with the permission model, and `close()` ends the process

### Requirement: A product construct prints the wait of a script

A product construct with product scripts SHALL print one line for each new item of `waiting` of its part `update`, through the same output as the line of a fault: `the script <name> waits for the field <field> of the prop "<prop>"`. For more missing fields, the clauses `the field <field> of the prop "<prop>"` SHALL follow in the order of `missing`, joined with `, `. The wait SHALL NOT pause the time.

#### Scenario: A sidecar that names a missing field

- **WHEN** `play` starts in a product construct process, and the sidecar of `Color` maps the prop `phase` to `fld_22222222-2222-4222-8222-222222222222`, which the type `Color` does not have
- **THEN** the output of the process holds one line `the script Color waits for the field fld_22222222-2222-4222-8222-222222222222 of the prop "phase"`, no fault line, and the part `time` of `play` keeps `running` `true` while the ticks go on

#### Scenario: The field is added

- **WHEN** the script `Color` of `play` waits for the field of `phase`, and the construct manager sends `store/replace-definitions` that adds that field to `Color`
- **THEN** `waiting` of `play` is `[]`, and the next tick runs the handler of `Color`

### Requirement: The workbench prints the wait of a workbench script

The workbench SHALL print one line for each new item of `waiting` of its part `update`: the prefix `wishem: ` and the line of a product construct.

#### Scenario: A workbench sidecar that names a missing field

- **WHEN** the sidecar of a workbench script maps a prop to a field that its component type does not have, and the workbench starts
- **THEN** the terminal shows one wait line for that script and no fault line

### Requirement: An undo of a wish with a new field keeps the product running

When a rewind of the workbench removes a field and the script code that uses it, the running product construct SHALL get no fault, in each order of the removal of the field and of the reload of the code.

#### Scenario: The code comes after the field removal

- **WHEN** `play` runs a script `Color` that writes the new field `phase` at each tick, the write of the code of a rewind of the workbench is held, the rewind removes `phase`, and a tick comes before the held write is released
- **THEN** after that tick, `fault` of `play` is `null`, `waiting` names `Color` and `phase`, and the record of `play` holds no `time/set-running`

#### Scenario: The code comes after the release

- **WHEN** the held write of the scenario before is released, and the reload of the old code applies
- **THEN** `waiting` of `play` is `[]`, `fault` is `null`, and the next tick runs the old handler of `Color`

### Requirement: A task process keeps one cache of eachImage for its life

A task process SHALL make one cache with `createImageCache()` at its start and SHALL give it to each run, with the digest of the script of the mark. The `done` message SHALL carry `images` of the outcome. Each relay of a task outcome to a product construct SHALL pass `images` unchanged.

#### Scenario: The cache of a run

- **WHEN** a task process runs a task
- **THEN** the run gets the cache with `digests[<name>]` of the loaded set, or no cache when the set has no digest for that name; the cache lives in the memory of the process only

#### Scenario: The counts at the parent

- **WHEN** the parent gets `done` with a success outcome
- **THEN** it keeps `images` when it holds two integers `run` and `cached` of 0 or more, and drops it otherwise. The guard drops `images` when it holds the value of a secret.

#### Scenario: Two runs in one process

- **WHEN** one task process runs a task of `Snap` that calls `eachImage` on `[H1, H2]`, and then a task of `Snap` with the same option fields on `[H1, H2, H3]`
- **THEN** the second run sends `bytes-get` only for `H3`, and its outcome holds `images` `{ run: 1, cached: 2 }`

#### Scenario: A new process

- **WHEN** the task process ended after the first run, and the parent starts a new one for the second run
- **THEN** the second run sends `bytes-get` for `H1`, `H2`, and `H3`, and its outcome holds `images` `{ run: 3, cached: 0 }`

#### Scenario: A set with no digests

- **WHEN** the set of a build (no digests) runs the same two tasks in one process
- **THEN** each run calls the function of `eachImage` for each item

#### Scenario: A task of a product construct

- **WHEN** the task of a product construct calls `eachImage` and ends with `images` `{ run: 2, cached: 0 }`
- **THEN** the product construct gets the outcome with the same `images`, and its runner prints the line with the counts

#### Scenario: A malformed count

- **WHEN** a task process sends `done` with `images` `{ run: -1, cached: 'x' }` and a valid result
- **THEN** the parent gives the result with no `images`

### Requirement: A product construct starts again after an install

When a load of the product scripts finds a package of the product whose slot folder the product construct process does not read, or a package that `product/node_modules` links and whose installed version changed after the start of the process, the product construct SHALL start again in a new process when no task runs and the part `update` holds no fault. The terminal SHALL show `wishem: construct <id> started again in the process <pid> to load <names>.` A play-test launch SHALL NOT start again.

#### Scenario: A package added to the product

- **WHEN** `play` runs with the version 3 of the scripts, the add of `noise` ends, and a person changes `Count.ts` to import `step` of `noise`
- **THEN** the terminal shows `wishem: construct play started again in the process <pid> to load noise.` with a new process id, and the count goes up by 2 at each tick

#### Scenario: A changed version of a product package

- **WHEN** `play` loaded `noise` 1.0.0 at its start, an install changes `noise` to 2.0.0, and a person then changes `Count.ts`
- **THEN** `play` has a new process id, and the scripts import `noise` 2.0.0

#### Scenario: A changed version in a slot that play reads

- **WHEN** the read paths of `play` hold the slot of `noise` 2.0.0 or `node_modules/.pnpm`, `play` loaded `noise` 1.0.0, an install changes `noise` to 2.0.0, and a person then changes `Count.ts`
- **THEN** `play` has a new process id, the terminal shows the line with `noise`, and the scripts import `noise` 2.0.0

#### Scenario: An install that adds no package of the product

- **WHEN** `play` runs, the add of `png` to the workbench ends, and a person saves `Count.ts`
- **THEN** the process id of `play` does not change

### Requirement: A restart of a product construct keeps its state

The new process SHALL start from the parts and the sequence number of the earlier hub, with no `update/start`. When its scripts differ from the current version of the part `update`, its first input SHALL be `update/reload` at the next version. When its scripts equal that version and the part `update` holds a `reloadError`, its first input SHALL be `update/reload` at the same version, and the version SHALL stay. Else it SHALL submit no reload, and the version SHALL stay. It SHALL serve its link on the port of the earlier process. The construct list entry SHALL keep its `link`, `startSeq`, and status `running`.

#### Scenario: The live values and the time

- **WHEN** `play` has the count 57 and the tick 40, the time runs, and `play` starts again to load `noise`
- **THEN** the first part of the new process has the count 57 and the tick 40, the ticks go on from 40, and the count goes on from 57

#### Scenario: The link address

- **WHEN** `play` has the link `ws://127.0.0.1:41377/link`, and it starts again
- **THEN** the new process serves `ws://127.0.0.1:41377/link`, and a client that uses `connectLink` on that address gets a `welcome` of the new process

#### Scenario: The version of the scripts

- **WHEN** the part `update` of `play` has the version 3, the load of a changed `Count.ts` fails in the earlier process, and `play` starts again
- **THEN** the part `update` of the new process has the version 4 and no `reloadError`, and the next change of a product script gives the version 5

#### Scenario: A restart with equal scripts

- **WHEN** the part `update` of `play` has the version 3, the count is 57, the scripts do not differ from the version 3, and `play` starts again
- **THEN** the part `update` of the new process is at the version 3, the count is 57, and no `reloadError` is held

#### Scenario: A restart after a revert that no scan applied

- **WHEN** the part `update` of `play` has the version 3 and a `reloadError`, a person reverts the failed script to the text of the version 3 before the freeze and no scan applies it, and `play` starts again
- **THEN** the part `update` of the new process is at the version 3 with no `reloadError`

#### Scenario: The bytes and a paused time

- **WHEN** the part `bytes` of `play` holds the entry of a hash, the time is paused, and `play` starts again
- **THEN** the part `bytes` of the new process holds the same entry, and the time stays paused

### Requirement: A restart of a product construct waits for its tasks and its fault

While a task of the construct runs or the part `update` holds a fault, the earlier process SHALL stay, and the load SHALL fail with the message of a new package (see `wishem/distribution/project-packages`). When the last task ends, or the fault clears, the construct SHALL start again with no save of a file.

#### Scenario: A task runs at the load

- **WHEN** a task of `play` holds at a hold point of the test, the add of `noise` ends, and a person changes `Count.ts` to import `noise`
- **THEN** the process id does not change, and the part `update` holds `reloadError` with `Count.ts: the code file cannot be loaded: The package noise was installed after the start of play. Play starts again to load noise when no task runs and no fault is held.`

#### Scenario: The task ends

- **WHEN** the task then ends
- **THEN** `play` starts again with a new process id, with no save of a file, and the count goes up by 2 at each tick

#### Scenario: A fault is held at the load

- **WHEN** the part `update` holds a fault, and a load finds the new package `noise`
- **THEN** the process id does not change until a client sends `update/resume`, and then `play` starts again

### Requirement: A failed restart of a product construct keeps the earlier process

When the new process does not load the scripts, does not start in the start limit, or cannot serve the link on the port, the launcher SHALL end the new process. When the earlier process runs, it SHALL go on with its hub, its clock, its watch, and its link on the same port. The construct manager SHALL print `wishem: construct <id> did not start again: <message>. The earlier process runs.`

#### Scenario: A script that does not load in the new process

- **WHEN** the add of `noise` ends, and a person changes `Count.ts` to import `noise` and to hold a text that is not correct TypeScript
- **THEN** the terminal shows the line with the message of the load, the process id does not change, and the part `update` holds `reloadError`

#### Scenario: The port is in use

- **WHEN** a test holds the port of the link between the stop of the earlier link and the start of the new link
- **THEN** the terminal shows the line with `EADDRINUSE`, and the earlier process serves its link on the same port again

### Requirement: A failed restart of a product construct reports an earlier process that ended

When the earlier process ended before or during the restart, the construct manager SHALL print the line of the failed restart with `The earlier process ended.` The construct SHALL be `failed`.

#### Scenario: The earlier process ends during a restart

- **WHEN** a test kills the earlier process after a new process fails
- **THEN** the terminal shows the line with `The earlier process ended.`, and the construct is `failed`

#### Scenario: The thaw start limit kills the earlier process

- **WHEN** the earlier process does not serve again in the start limit after `thaw`, the construct manager kills it, and a `serving` message of the earlier process arrives before its end
- **THEN** the result of the restart has `ended`, the terminal shows the line with `The earlier process ended.`, and the construct is `failed`

#### Scenario: The earlier process answers thaw with failed

- **WHEN** the earlier process answers `thaw` with `failed` after a new process fails, and the construct manager kills it
- **THEN** the result of the restart has `ended`, the terminal shows the line with `The earlier process ended.`, and the construct is `failed`

### Requirement: A load after a failed restart of a product construct tries again

A load from a save in the earlier process, after the restart starts or after it fails, SHALL try again. A save while the earlier process is frozen SHALL wait for the next save.

#### Scenario: A save after a failed restart

- **WHEN** a restart fails, and a person fixes `Count.ts` and saves it
- **THEN** the construct manager tries the restart again with the saved text

### Requirement: The step back of a product construct reaches back to its last restart

After a restart, the construct manager SHALL keep only the ticks of the new process. A step back SHALL go back at most to the restart.

#### Scenario: A step back after a restart

- **WHEN** `play` starts again at the tick 40, runs 3 ticks, and a client sends `constructs/rewind` with `ticks` 10
- **THEN** the tick is 40 and the count is the count of the restart

#### Scenario: A step back at the restart

- **WHEN** `play` starts again with the time paused, and a client sends `constructs/rewind` with `ticks` 1
- **THEN** the result is `invalid` with the problem `The construct has no tick to step back.`

### Requirement: The construct manager finds the end of a product construct process after a disconnect

When the IPC channel of a product construct process closes from the side of the construct manager, and the process then ends, the construct manager SHALL find the end in at most 2 seconds. A close of the construct, a stop, a restart, and a check of the product scripts SHALL then end as they do when the IPC channel did not close first. The construct manager SHALL still give each output line of the process to the terminal before it reports the end.

#### Scenario: A disconnect and a kill during a restart

- **WHEN** a restart of `play` is at the send of `thaw`, and the IPC channel of the earlier process closes from the side of the construct manager, and the earlier process ends with `SIGKILL`
- **THEN** the restart gives `ended: true`, the close of the earlier construct ends in at most 5 seconds, and no process of the construct stays

#### Scenario: A disconnect and a normal end

- **WHEN** the IPC channel of a child process closes from the side of the parent, and the child process then ends with the exit code 0
- **THEN** the construct manager finds the end with the exit code 0 in at most 2 seconds

#### Scenario: The last output line before the end

- **WHEN** a child process writes a last line to `stdout` and then ends
- **THEN** the construct manager gives that line to the terminal before it reports the end

### Requirement: The parent of a task process finds its end after a disconnect

When the IPC channel of a task process closes from the side of its parent, and the task process then ends, the parent SHALL find the end in at most 2 seconds. Each open task, the next task, and the close of the task process SHALL then behave as they do when the IPC channel did not close first. The parent SHALL give each output line of the task process to `onLine` before it reports the end.

#### Scenario: A disconnect and a kill during a task

- **WHEN** a task works, the IPC channel of its task process closes from the side of the parent, and the task process then ends with `SIGKILL`
- **THEN** the outcome of the task is the error `The task process ended (SIGKILL).` in at most 2 seconds, and the next task runs in a new task process

#### Scenario: A close of the task process after a disconnect

- **WHEN** a task works, the IPC channel of its task process closes from the side of the parent, and the parent closes the task process
- **THEN** the close ends in at most 2 seconds, the outcome of the task is the error `The task process ended (SIGKILL).`, and no task process stays

#### Scenario: The last output line before the end of a task process

- **WHEN** a task works, and its task process writes a last line to `stdout` and then ends with the exit code 0
- **THEN** `onLine` gets that line before the outcome of the task is the error `The task process ended (0).`

### Requirement: The bridge worker of the script host finds the end of the script process with no close event

When the workbench script process ends and Node.js gives its `exit` event and no `close` event, the bridge worker of the script host SHALL send `ended` with the exit code and the signal. After the message `close`, the bridge worker SHALL close its port.

#### Scenario: The bridge gets no close event

- **WHEN** the bridge worker sent the message `close` to the workbench script process, and the process ends with `SIGKILL`, and Node.js gives `exit` and no `close`
- **THEN** the bridge worker sends `ended` with the code `null` and the signal `SIGKILL`, and closes its port

### Requirement: A check of the product scripts can be stopped

`checkProductScripts` SHALL take an optional abort signal. When the signal aborts, the check SHALL end its child process at once and give `{ ok: false, reason: 'load', message: 'The check was stopped.' }`. A signal that aborted before the call SHALL give the same result and start no child process.

#### Scenario: A stop during the load

- **WHEN** `checkProductScripts` checks a folder with a script that does not end when it loads, and the signal aborts after 200 milliseconds
- **THEN** the result is `{ ok: false, reason: 'load', message: 'The check was stopped.' }` in less than 2 seconds, and the child process ended

#### Scenario: A signal that aborted before the call

- **WHEN** `checkProductScripts` gets a signal that already aborted
- **THEN** the result is `{ ok: false, reason: 'load', message: 'The check was stopped.' }`, and no child process starts
