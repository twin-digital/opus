# wishem/workbench/workbench-scripts Specification

## Purpose

Defines how the workbench runs its own scripts: the update subsystem in the construct of the workbench, the script process with the permission model, one call to the script process for each input, the faults that hold the scripts, the writes of a handler into the authored state and through a reference into the product, and what the page and the terminal show.

## Requirements

### Requirement: The workbench construct runs the scripts of a folder

When the `start` script gets a folder of workbench scripts, the construct of the workbench SHALL hold the update subsystem in place of the store `store`. The joined state SHALL have the parts `update` and `store`, and no part `time`. The construct SHALL have no clock, and no `time/advance` SHALL come. With no folder, the construct SHALL have no part `update` and SHALL start no script process.

#### Scenario: The base workbench with its scripts

- **WHEN** the `start` script runs with no option, and a client opens a link with one output subsystem
- **THEN** the `welcome` message has the parts `store` and `update` and no part `time`, and the first input of the record is `update/start` with the source `scripts`

#### Scenario: A workbench with no scripts

- **WHEN** the `start` script runs with `--model <folder>` and no `--scripts`
- **THEN** the `welcome` message has no part `update`, and no script process runs

#### Scenario: No clock

- **WHEN** the workbench construct runs with scripts, and a client sends `time/advance`
- **THEN** the joined state has no part `time`, the result is `invalid`, and the record holds no `time/advance`

### Requirement: The workbench scripts run in the workbench script process

The workbench process SHALL NOT import the code of a workbench script. A child process of the workbench process, the workbench script process, SHALL import the code files of the scripts folder, and SHALL run the handlers. The workbench script process SHALL serve no link and SHALL open no port.

#### Scenario: The code runs in the child

- **WHEN** a workbench script writes `pid <process.pid>` with `console.log` when it loads
- **THEN** the terminal shows the line `wishem: scripts: pid <number>`, and the number is not the ID of the workbench process

#### Scenario: A script process with no port

- **WHEN** the workbench runs with scripts
- **THEN** the workbench script process listens on no port

### Requirement: The workbench process calls the script process one time for each input

For each input that the hub gives to the subsystem `update`, the proxy SHALL make one call to the workbench script process, and wait at most 5 seconds. The call SHALL hold the part `update`, the input, and the parts `store`, `bytes`, `product`, `product-bytes`, and `time` when they exist, and no other part. The answer SHALL be the new part, a sign of no change, or a refusal with its problems. The script process SHALL run the update subsystem of `@thrashplay/wishem-update` with the byte index `bytes`.

#### Scenario: One call for one input

- **WHEN** the workbench runs with no product, a client sends `store/set-field` for the title, and the script `AppBar` has a handler of `changed`
- **THEN** the proxy sends one call to the script process, the call holds the parts `store` and `bytes` and no part `product`, `product-bytes`, `constructs`, or `time`, and the handler of `changed` runs one time

#### Scenario: One call with a product

- **WHEN** the workbench runs with a product, and a client sends `store/set-field` for the title
- **THEN** the call holds the parts `store`, `bytes`, `product`, and `product-bytes`, and no part `constructs` or `time`

#### Scenario: A refusal

- **WHEN** a handler returns a value that the store refuses
- **THEN** the input is applied with a fault, as in a product construct, and no write of the handler applies

#### Scenario: An input that changes nothing

- **WHEN** an input changes no part `update`
- **THEN** the proxy gives the same part object as before

#### Scenario: A script reads the entry of a hash

- **WHEN** the byte index `bytes` of the workbench construct holds `H1` with `width` `2`, and a handler of a workbench script calls `context.bytes(H1)`
- **THEN** the result is the entry of `H1`

#### Scenario: A script writes a hash with no entry

- **WHEN** a handler of a workbench script writes a hash that the byte index `bytes` does not hold to a `bytes` field
- **THEN** the input is applied with a fault of the handler, and the write of the handler is not applied

### Requirement: The workbench script process runs with the permission model

The workbench script process SHALL run with the options of `scriptProcessOptions(folder, { link: false })`: the read paths of "Each process that loads product scripts runs with the permission model" (`wishem/workbench/construct-manager`) with the scripts folder, no write, no child process, no worker thread, and no variable of the workbench process. The process SHALL get no `--allow-net`, so it has no network.

#### Scenario: A script reads a file of the model folder

- **WHEN** a workbench script reads the `state.json` of the model folder of the workbench
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`, and the part `update` holds the fault

#### Scenario: A script reads a secret file

- **WHEN** a workbench script reads a file in a temporary folder that the test made, outside the read paths
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A script writes a file

- **WHEN** a workbench script writes a file in the scripts folder
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`, and the file does not exist

#### Scenario: A script starts a process or a worker

- **WHEN** a workbench script calls `spawnSync` or creates a `Worker`
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A script reads a variable of the workbench process

- **WHEN** the workbench process has the variable `WISHEM_TEST_SECRET`, and a workbench script copies `process.env.WISHEM_TEST_SECRET` into a field
- **THEN** the field has no value

#### Scenario: A script opens a connection

- **WHEN** a workbench script opens a TCP connection to a server of the test on loopback and listens to the event `error` of the socket
- **THEN** the event has the code `ERR_ACCESS_DENIED`, and the server gets no connection

#### Scenario: The flags for each version of Node.js

- **WHEN** `scriptProcessOptions` runs with `link` `false` for the version `24.16.0` and for the version `26.1.0`
- **THEN** neither list of flags has `--allow-net`

### Requirement: A script process that does not answer or that ends holds the scripts

When a call takes longer than its limit, or the script process ends, the workbench process SHALL stop the process with `SIGKILL` and SHALL NOT start it again. The proxy SHALL then apply each later new input without a handler: the part `update` SHALL hold a fault with the message of the failure, the script `workbench scripts`, and empty `entity` and `component`. The wrapped store SHALL apply the input of the store. The proxy SHALL make no more calls.

#### Scenario: A handler that does not end

- **WHEN** a handler of `changed` does not end, the limit of a call is 1 second, and a client sends `store/set-field` for the title
- **THEN** the call ends after 1 second or a little more, the input applies, the part `update` holds a fault whose message says that the script process did not answer in 1 second, and the script process no longer runs

#### Scenario: A script process that ends

- **WHEN** a handler of `changed` calls `process.exit(3)`
- **THEN** the input applies, the part `update` holds a fault whose message holds the exit code 3, and no process is left behind

#### Scenario: A later input

- **WHEN** the script process failed, and a client sends `store/set-field` for the title
- **THEN** the title changes, no call is made, and the fault stays

### Requirement: The held scripts refuse a custom event and a resume

After the failure, the proxy SHALL refuse a new `update/send` and a new `update/resume` with the problem `The workbench script process is not running. Restart the workbench.`. After the failure, the scripts port SHALL send no input.

#### Scenario: A custom event after the failure

- **WHEN** the script process failed, and a view calls `wishem.send('reset-title')`
- **THEN** the outcome is a rejection with the reason `invalid` and the problem `The workbench script process is not running. Restart the workbench.`

#### Scenario: No start after a rewind to the first state

- **WHEN** the script process failed, and `hub/rewind` returns to the sequence number 0
- **THEN** the part `update` has `begun` `false`, and the scripts port sends no `update/start`

### Requirement: A rewind after a failure of the script process gives the kept answers

The proxy SHALL keep the answer of each input that it applies, for the inputs of the record. After the failure, for an input that a rewind applies again, the proxy SHALL give the kept answer and make no call, so that a rewind gives the state of the first run at its target.

#### Scenario: A rewind to a position before the failure

- **WHEN** the record holds `update/start` and the renames `T2` to `T7` (`renames` `6` after `T7`), the script process failed after the input 7, the renames `T8` and `T9` came after the failure, and `hub/rewind` returns to the sequence number 3
- **THEN** the hub accepts the rewind, the title is `T3`, `renames` is `2`, the part `update` equals the part after the input 3 of the first run and holds no fault, and the proxy makes no call

#### Scenario: A rewind to a position after the failure

- **WHEN** the history is the history of the scenario above, after that rewind, and `hub/rewind` returns to the sequence number 8
- **THEN** the hub accepts the rewind, the title is `T8`, `renames` is `6`, the part `update` holds the fault of the script process, and the state equals the state after the input 8 of the first run

#### Scenario: A failure during the replay of a rewind

- **WHEN** the record holds `update/start` and the renames `T2` to `T5`, `hub/rewind` returns to the sequence number 4, the call of the replayed input 3 fails, and then `hub/rewind` returns to the sequence number 3
- **THEN** the hub accepts the second rewind, the title is `T3`, `renames` is `2`, the part `update` equals the part after the input 3 of the first run and holds no fault, and the proxy makes no call

### Requirement: A replayed input with no kept answer fails the rewind

After the failure, for a replayed input with no kept answer, the proxy SHALL throw an `InputRefusedError` with the problem `The workbench script process is not running. Restart the workbench.`. The hub SHALL reject the submit of the rewind with that error and keep its state, as it does for each error of a replayed input.

#### Scenario: A replayed input with no kept answer

- **WHEN** the script process failed, and the proxy gets an input with a sequence number less than the highest sequence number that it answered, and with no kept answer
- **THEN** the proxy throws an `InputRefusedError` with the problem `The workbench script process is not running. Restart the workbench.`, and a hub that replays that input in a rewind rejects the submit with that error and keeps its state

### Requirement: The workbench construct starts its scripts before the other inputs

The workbench SHALL send `update/start` from the `onStart` of `startConstruct`, in the task of `onStart` when no hold is given, so that the link serves after it. The first input of the record SHALL be `update/start`. The scripts SHALL get `start` one time for each live component, in the model order. The test option `holdScriptsStart` SHALL hold the `update/start` until its promise settles, and the link SHALL not serve while it holds.

#### Scenario: The first input

- **WHEN** the workbench starts with its scripts, and a client sends `store/set-field` as soon as the link accepts its connection
- **THEN** the record holds `update/start` before that input

#### Scenario: A client while the start is held

- **WHEN** the start is held with `holdScriptsStart`, a client tries to connect to the port of the link, the hold ends, and the client connects again and sends `store/set-field`
- **THEN** the first connection is refused, and the record holds `update/start` before the input of the client

#### Scenario: A hand edit while the start is held

- **WHEN** the start is held with `holdScriptsStart`, a person saves `state.json` with a new title, the hold ends, and the construct runs
- **THEN** the record holds `update/start` before the `store/replace-model` of that edit, and the script gets `changed` for the title after its `start`

### Requirement: A handler of the workbench writes the authored state

A write of a handler of a workbench script into its own store SHALL change the part `store`, in the input of its event, also in `start`. A write through a reference into the product SHALL change the part `product` and not the part `store` (see "A workbench script writes through a reference into the product"). The storage subsystem SHALL write `state.json` from the part `store`, as for each other change. A write of a handler SHALL NOT send `changed`. An input of a hand edit of `state.json` that changes a mapped field SHALL send `changed`.

#### Scenario: A write in start

- **WHEN** a script of the workbench sets `renames` to `0` in its handler of `start`, and the workbench starts
- **THEN** the part `store` holds `renames` `0`, and `state.json` holds it after the storage subsystem writes the file

#### Scenario: A rename counts

- **WHEN** a client sends `store/set-field` for the title with `Wishem studio`, and the script `AppBar` adds 1 to `renames` at `changed`
- **THEN** the title is `Wishem studio`, `renames` is `1`, and `state.json` holds both after the storage subsystem writes the file

#### Scenario: A write does not send changed

- **WHEN** the handler of `changed` of `AppBar` writes `renames`
- **THEN** the handler of `changed` runs one time for that input, and `renames` is `1` and not `2`

#### Scenario: A hand edit

- **WHEN** a person saves `state.json` with the title `Hand edit`, and the construct runs the script `AppBar`
- **THEN** the input `store/replace-model` has the source `files`, the script gets `changed` with the prop `title`, and `renames` goes up by 1

#### Scenario: The write that the storage subsystem makes does not loop

- **WHEN** the storage subsystem writes `state.json` after a write of a handler, and reads the file again
- **THEN** the read sends no input, and the record keeps its length

#### Scenario: A write into the product

- **WHEN** the designer sets `prompt` of the `Generator` component to `a`, and the handler of `changed` of `Generator` writes `H1` through `target` into the product
- **THEN** the part `store` holds `prompt` `a` and no other change of that input, and the `state.json` of the workbench holds no `H1`

### Requirement: The source of a change by a handler is its script

The record SHALL hold the input of the event with its own source, and the part `update` after it SHALL hold each write of a handler with the name of its script. `scriptWrites(part)` SHALL give each write of a field with its script, component, field, and value, so that the script is the source of the change. The workbench SHALL print one line for each write (for a new asset, the line of "The terminal shows the assets that a task result adds"), and no line after a rewind.

#### Scenario: The source of a rename

- **WHEN** a client with the port `page-input` sends `store/set-field` for the title, and `AppBar` writes `renames`
- **THEN** the record holds the input with the source `page-input`, and `scriptWrites` of the part `update` after it gives one write with the script `AppBar` and the field `renames`

#### Scenario: The line of a write

- **WHEN** the script `AppBar` writes `renames` after the input 6 of the type `store/set-field`
- **THEN** the terminal shows `wishem: the script AppBar set renames of c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05 (input 6, store/set-field)`

#### Scenario: A rewind prints no line

- **WHEN** `hub/rewind` returns to a state after a write of a handler
- **THEN** the terminal shows no new line of a write

### Requirement: A rewind undoes the writes of the handlers with their input

A rewind of the workbench hub SHALL apply the recorded inputs again, and the script process SHALL run the handlers with the code of the version of each position. The state after a rewind SHALL equal the state after that input in the first run, with the writes of the handlers up to that input. A rewind to a position before `update/start` SHALL give `begun` `false`, and the scripts port SHALL send `update/start` again.

#### Scenario: A step of undo

- **WHEN** a client renames the title to `A` and then to `B`, so that `renames` is `2`, and `hub/rewind` returns to the state after the first rename
- **THEN** the title is `A` and `renames` is `1`, and `state.json` holds both values after the storage subsystem writes the file

#### Scenario: A rewind to the first state

- **WHEN** the record holds `update/start` and two renames, and `hub/rewind` returns to the sequence number 0
- **THEN** the title is `Wishem`, `renames` has no value, `begun` is `false`, and then the port sends `update/start` again and `begun` is `true`

#### Scenario: A replay in a new hub

- **WHEN** a new hub with a new workbench script process over the same scripts folder replays the record of a run with two renames
- **THEN** the parts `store` and `update` are equal to the parts of the first hub

### Requirement: The workbench construct loads a changed script again

The workbench script process SHALL watch the scripts folder with the rules of "A running product construct loads a changed script again" (`wishem/workbench/construct-manager`). A load that adds a version SHALL give one `update/reload` from the source `scripts`. A load that fails SHALL give one `update/reload-failed` and keep the earlier code. The workbench SHALL print each line of the watch after `wishem: `. With no code part, a rewind SHALL send the current code, also with no library.

#### Scenario: A change of a handler

- **WHEN** the workbench runs, and a person changes `+ 1` to `+ 10` in `AppBar.ts`
- **THEN** the terminal shows `wishem: the scripts are loaded again (version 2): AppBar`, and the next rename of the title adds 10 to `renames`

#### Scenario: A script with an error

- **WHEN** a person adds a line `}` at the end of `AppBar.ts`
- **THEN** the terminal shows `wishem: the scripts cannot be loaded again: AppBar.ts: …`, the part `update` holds `reloadError`, and the next rename of the title adds the number of the earlier code

#### Scenario: A removed script stops

- **WHEN** the workbench runs, and a person removes `AppBar.ts` and `AppBar.script.json` from the scripts folder
- **THEN** the terminal shows `wishem: the scripts are loaded again (version 2): AppBar`, and the next rename of the title does not change `renames`

#### Scenario: A rewind across a reload

- **WHEN** in a construct with no part `code`, a rename with the version 1 gives `renames` `1`, a reload gives the version 2 that adds 10, a rename gives `renames` `11`, and `hub/rewind` returns to the first rename
- **THEN** `renames` is `1`, the port sends `update/reload` with the version 2 after the `hub/rewind`, and the next rename adds 10

#### Scenario: A reload with a scripts folder that is a copy

- **WHEN** the workbench runs with `--scripts` for a copy of the scripts folder, and a person changes the file in the copy
- **THEN** the reload comes as for the base folder

#### Scenario: A rewind across a reload with the part code

- **WHEN** the workbench runs, a rename with the version 1 gives `renames` `1`, a person changes `+ 1` to `+ 10` in `AppBar.ts`, a rename gives `renames` `11`, and `hub/rewind` returns to the first rename
- **THEN** `renames` is `1`, `AppBar.ts` has its first bytes, the terminal shows `wishem: the scripts are loaded again (version 3): AppBar`, and the next rename adds 1

#### Scenario: A rewind during a load of the undone code

- **WHEN** a person adds a handler `reload` that sets the title to `AppBar.ts`, the state has that code, its load is in progress, and `hub/rewind` returns to the position before the edit
- **THEN** the handler does not run, the title is the title of that position, and the next `update/reload` has the restored code

#### Scenario: A load that also has a newer hand edit

- **WHEN** the load in progress at the rewind also has a hand edit of a different script that the state did not have yet
- **THEN** the `reload` handlers of that load can run one time, and then the workbench loads the restored code with the hand edit

#### Scenario: A rewind to a position with a script that has an error

- **WHEN** a person changes `+ 1` to `+ 30` in `AppBar.ts`, the reload comes, the person adds a line `}` at the end, and a client rewinds to the position before the edits and then to the position after them
- **THEN** the file has the `}` again, the part `update` holds `reloadError`, the next rename adds 30, and no handler `reload` ran after the second rewind

#### Scenario: A handler of reload in code that a rewind removes

- **WHEN** a person adds a handler `reload` that sets the title to `AppBar.ts`, the reload sets the title, and `hub/rewind` returns to the position before the edit
- **THEN** at the end, the title is the title of that position, and the last `update/reload` ran no handler

### Requirement: A fault of a workbench script holds the scripts

When a handler throws, returns a value that is not correct, or makes the store refuse a write, the part `update` SHALL hold the fault, and the input SHALL apply with no write of a handler. An error of a write through a reference that is not valid SHALL refuse the input in place of a fault, except in `update/start` (see "A write through a reference that is not valid refuses the input of the workbench"). While the fault is held, no handler SHALL run, the hub SHALL refuse `update/send`, and each other input SHALL apply. A fault SHALL give one terminal line, also a fault of the start: `wishem: the script <name> failed at the event <event>: <message>`.

#### Scenario: A handler that throws

- **WHEN** the handler of `changed` of `AppBar` throws `boom`, and a client sends `store/set-field` for the title
- **THEN** the title changes, `renames` does not change, the part `update` holds a fault with the script `AppBar`, the event `changed`, the component of the app bar, and the message `boom`, and the terminal shows `wishem: the script AppBar failed at the event changed: boom`

#### Scenario: A fault of the start

- **WHEN** the handler of `start` of `AppBar` throws `boom`, and the workbench starts
- **THEN** the terminal shows `wishem: the script AppBar failed at the event start: boom`, and the part `update` holds the fault with `begun` `false`

#### Scenario: A change of the title while the fault is held

- **WHEN** the fault is held, and a client sends `store/set-field` for the title
- **THEN** the title changes, no handler runs, and `changed` of `missed` holds `title` for the component

#### Scenario: A custom event while the fault is held

- **WHEN** the fault is held, and a view calls `wishem.send('reset-title')`
- **THEN** the outcome is a rejection with the reason `invalid` and the problem `A fault of the script AppBar holds the construct.`

#### Scenario: A write through a reference that is not valid

- **WHEN** the target of `target` is gone, and the designer sets `prompt` of the `Generator` component to `c`
- **THEN** the hub refuses the input, the part `update` holds no fault, and the scripts do not hold

### Requirement: The input update/resume continues the workbench scripts

`update/resume` SHALL clear the fault and `missed`, and SHALL send the events that the fault held back, in the model order, with the code that the part names. A fault of a handler of the clear SHALL give a new fault. When `begun` is `false` after the clear (a fault of the start), the scripts port SHALL send `update/start` again.

#### Scenario: Resume with corrected code

- **WHEN** the fault is held, a person corrects `AppBar.ts`, the reload gives the version 2, and a client sends `update/resume`
- **THEN** the fault and `missed` are `null`, the handler of `changed` of the version 2 runs for the title that changed while the fault was held, and the next `update/send` runs its handler

#### Scenario: Resume with the same code

- **WHEN** the fault is held, the code did not change, `missed` holds `changed` for the title, and a client sends `update/resume`
- **THEN** the handler throws again and the part `update` holds a new fault

#### Scenario: Resume of a fault of the start

- **WHEN** the handler of `start` of `AppBar` threw, a person corrects `AppBar.ts`, the reload gives the version 2, and a client sends `update/resume`
- **THEN** the fault clears, the record holds `update/resume` and then `update/start` from the source `scripts`, `begun` is `true`, and the handler of `start` of the version 2 runs

#### Scenario: Resume with no fault

- **WHEN** the part `update` holds no fault and no write, and a client sends `update/resume`
- **THEN** the hub accepts the input, and the part `update` is the same object as before

### Requirement: The page shows a fault of a workbench script

When the part `update` of the workbench link holds a fault, the page SHALL show a callout with the title `Script error` under the workbench views. The callout SHALL give the text of `faultLine(fault, update)` of `script-fault.ts`, the name of the component of the fault, and a button `Resume` that sends `update/resume`. For a fault of the script process, the callout SHALL say `The workbench scripts stopped: <message>` and have no button. With no fault, the page SHALL show no callout.

#### Scenario: A fault with a component

- **WHEN** the part `update` holds a fault of `AppBar` at `changed` with the message `boom`
- **THEN** the page shows the callout `Script error` with the text `The script AppBar failed at the event changed: boom. Correct the script, then press Resume.` and the name `AppBar C_5D1F8A3E`, and a button `Resume`

#### Scenario: A reload that corrects the script

- **WHEN** the part `update` holds a fault of `AppBar` at `changed` with the message `boom`, and `missed.corrected` holds `AppBar` after a reload
- **THEN** the callout shows the text `The script AppBar failed at the event changed: boom. The construct has the new code. Press Resume to continue.` and the button `Resume`

#### Scenario: Resume

- **WHEN** the designer presses `Resume`
- **THEN** the page sends `update/resume`, and the callout goes when the part `update` has no fault

#### Scenario: Resume that the hub refuses

- **WHEN** the designer presses `Resume`, and the hub refuses the input with a problem
- **THEN** the callout stays, and a line under the button shows that problem

#### Scenario: A fault of the script process

- **WHEN** the part `update` holds a fault whose script is `workbench scripts`
- **THEN** the callout says `The workbench scripts stopped:` with the message, and has no button `Resume`

#### Scenario: No scripts

- **WHEN** the workbench runs with no scripts
- **THEN** the page shows no callout

### Requirement: The workbench stops its script process with the workbench

When the workbench closes, it SHALL stop the hub, and then SHALL close the workbench script process: a message `close`, then `SIGKILL` after 5 seconds. When the workbench process ends with `SIGKILL`, the workbench script process SHALL end; a reaper SHALL kill it also when a handler blocks it. A signal during the start of the script process SHALL stop the start, end the process, and give exit code 0.

#### Scenario: Ctrl+C

- **WHEN** the workbench runs with scripts, and the `start` script gets `SIGINT`
- **THEN** the workbench stops with exit code 0, and no workbench script process is left

#### Scenario: The workbench process is killed

- **WHEN** the workbench process ends with `SIGKILL`
- **THEN** the workbench script process ends

#### Scenario: The workbench process is killed while a handler does not end

- **WHEN** a handler of `changed` does not end, a call to it runs, and the workbench process ends with `SIGKILL`
- **THEN** the workbench script process ends in less than 5 seconds, and no reaper is left

#### Scenario: A signal during the start

- **WHEN** the start of the script process is held with `WISHEM_TEST_HOLD_SCRIPT_HOST=1`, and the `start` script gets `SIGTERM`
- **THEN** the start script ends with exit code 0, and no script process is left
- **AND** the start script prints the line `wishem: the script host start is held` when the hold begins (a line for tests only)

### Requirement: The terminal shows the lines of the workbench scripts

The `start` script SHALL print `wishem: scripts <absolute path>` after the line of the model folder, and `wishem: workbench scripts run in the process <pid>` after the start of the script process. It SHALL print each line that a script writes (the `line` message of the script process) after `wishem: scripts: `. The standard output and the standard error of the script process SHALL go to the terminal as raw text.

#### Scenario: The lines at the start

- **WHEN** the workbench starts with the base scripts
- **THEN** the terminal shows `wishem: model <path>`, `wishem: scripts <path>`, `wishem: workbench scripts run in the process <pid>`, the address of the link, and the address of the page, in this order

#### Scenario: A line of a script

- **WHEN** a script writes `hello` with `console.log` in its handler of `start`
- **THEN** the terminal shows `wishem: scripts: hello`

### Requirement: A workbench script writes through a reference into the product

When a product is mounted, the update subsystem of the workbench SHALL have the store `product` as a target. A write of a workbench handler through a reference into the product SHALL change the part `product` in the input of its event. The storage subsystem of the product SHALL write the `state.json` of the product folder. The construct manager SHALL send the change to each running product construct.

#### Scenario: A write into the product

- **WHEN** the designer sets `prompt` of the `Generator` component to `a`, and the handler of `changed` of `Generator` returns `{ through: { target: { image: H1 } } }`
- **THEN** the part `product` holds `H1` in `image` of the target, the part `store` holds `prompt` `a`, and the `state.json` of the product folder holds `H1` after the storage subsystem writes the file

#### Scenario: A running product construct

- **WHEN** `play` runs, and a workbench script writes `H2` into `image` of a component of an entity of the product
- **THEN** the part `store` of `play` holds `H2` in that field, and the view of that component on the stage shows it

#### Scenario: An undo of the write

- **WHEN** a workbench script wrote `H1` and then `H2` into the product, and `hub/rewind` returns to the state after the first write
- **THEN** the part `product` holds `H1`, and the `state.json` of the product folder holds `H1` after the storage subsystem writes the file

#### Scenario: No product

- **WHEN** the workbench runs with no product, and a workbench script writes through a reference into the product
- **THEN** the hub refuses the input with the problem of a reference that is not valid

### Requirement: A write through a reference that is not valid refuses the input of the workbench

The update subsystem of the workbench SHALL have the mode `refuse`. Each input whose handler writes through a reference that is not valid SHALL be refused with the problem of that write, also a hand edit, an input of the agent, `update/send`, `update/resume`, and `update/reload`. The record SHALL NOT hold it, and the parts SHALL not change. A refused `update/reload` SHALL keep the earlier code. `update/start` is the exception (see the next requirement).

#### Scenario: A removed target

- **WHEN** the target of `target` is gone, and the designer sets `prompt` of the `Generator` component to `c`
- **THEN** the hub refuses `store/set-field` with the problem `The script Generator cannot write through the reference "target" of the component c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b.`, `prompt` keeps its value, and the `state.json` of the workbench does not change

#### Scenario: The target is repaired

- **WHEN** the input was refused, a rewind gives the target back, and the designer sets `prompt` to `b`
- **THEN** the hub accepts the input, and the target holds the value of `b`

#### Scenario: A hand edit

- **WHEN** the target of `target` is gone, `prompt` is `a`, and a person saves the `state.json` of the workbench with `prompt` `c`
- **THEN** the hub refuses `store/replace-model`, the terminal shows the line of the refused write with the type `store/replace-model` and the line `wishem: the last correct model stays`, and the part `store` holds `prompt` `a`

#### Scenario: A reload

- **WHEN** the target of `target` is gone, and a person saves `Generator.ts` with a handler of `reload` that writes through `target`
- **THEN** the hub refuses `update/reload`, the terminal shows the line of the refused write with the type `update/reload`, and the next input runs the earlier code of `Generator`

### Requirement: A write through a reference that is not valid at the start of the workbench is a fault

In `update/start` of the workbench, an error of a write through a reference that is not valid SHALL be a fault with `reference`, and the input SHALL apply. The callout `Script error` of the workbench SHALL show the line of `faultLine`, with the second sentence `Select a different component, or repair the target, then press Resume.`

#### Scenario: The start

- **WHEN** the target of `target` is gone, and the handler of `start` of `Generator` writes through `target` when the workbench starts
- **THEN** the part `update` holds the fault with `reference: 'target'` and `begun` `false`, and the callout `Script error` shows the text `The script Generator failed at the event start: The reference "target" is not valid: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b. Select a different component, or repair the target, then press Resume.`

#### Scenario: Resume after the repair

- **WHEN** the part `update` holds that fault, a change of the workbench model selects a valid target, and the designer presses `Resume`
- **THEN** the fault clears, the scripts port sends `update/start`, `begun` is `true`, and the handler of `start` writes through `target`

### Requirement: The terminal shows the writes into the product and the refused writes

The line of a write of a handler into the product SHALL be `wishem: the script <name> set <label> of <component ID> in the product (input <seq>, <type>)`, or `cleared` for a cleared field. `<label>` SHALL be the label of the field of the target, also when the target is a component of an asset. For each input that the script process refuses for a write through a reference, the terminal SHALL show `wishem: <problem> The input <type> is refused.`

#### Scenario: The line of a write into the product

- **WHEN** the script `Generator` writes `image` of `c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b` after the input 4 of the type `store/set-field`
- **THEN** the terminal shows `wishem: the script Generator set image of c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b in the product (input 4, store/set-field)`

#### Scenario: The line of a write into a product asset

- **WHEN** `c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b` is a component of an asset of the product, and the script `Generator` writes its field `image` after the input 4 of the type `store/set-field`
- **THEN** the terminal shows `wishem: the script Generator set image of c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b in the product (input 4, store/set-field)`

#### Scenario: The line of a refused write

- **WHEN** the hub refuses `store/set-field` for a write of `Generator` through `target`, whose target is gone
- **THEN** the terminal shows `wishem: The script Generator cannot write through the reference "target" of the component c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b. The input store/set-field is refused.`

### Requirement: A workbench task runs in the task process of the script host

The script host SHALL run each workbench task in its task process (see "A task runs only in a task process" in `wishem/workbench/construct-manager`), with the code of the digest of its mark. The workbench process SHALL NOT load the code. `attachScriptHost` SHALL attach the task runner before `update/start`. The terminal SHALL show one line when a task starts and one when it ends.

#### Scenario: A workbench task with the network

- **WHEN** a workbench script has `generate: task(...)` that fetches a PNG from the local service, puts it, and returns `{ image: hash }`, and a view sends `update/send` with `generate`
- **THEN** the service logs one request, `.wishem/blobs/<hash>` of the workbench model folder exists, the field holds the hash, and the terminal shows `wishem: the task generate of <component> started` and `wishem: the task generate of <component> ended`

#### Scenario: A handler call during a task

- **WHEN** a task waits for the service at a hold point, and a client sends `store/set-field` for a mapped field of a component whose script has a handler of `changed`
- **THEN** the input applies in its call limit, the handler of `changed` writes, and the task result applies after the release

### Requirement: The bytes of a workbench task go to each store of the workbench construct

`bytes.put` of a workbench task SHALL store the bytes in the hidden store and the byte index of each store of the workbench construct (`store`, and with a product also `product`). A put SHALL wait until the workbench construct exists. `bytes.get` SHALL read the hidden stores.

#### Scenario: A task on start

- **WHEN** a workbench script has `start: task(...)` that puts bytes and returns `{ image: hash }`, and the workbench starts
- **THEN** the task runs one time, the field holds the hash, and the entry is `idle`

### Requirement: The workbench script process keeps no network

The workbench script process SHALL run no task and SHALL get no `--allow-net`, also when the workbench runs tasks.

#### Scenario: The workbench script process keeps no network

- **WHEN** the workbench runs a task on Node.js 26
- **THEN** the flags of the workbench script process hold no `--allow-net`, and a workbench script that opens a TCP connection still gets `ERR_ACCESS_DENIED`

### Requirement: A task of a task process that stops fails

When the task process of the script host goes down while a task works, the runner SHALL send a task result with the error of the failure of the process for each task that it runs. The workbench script process and the handlers SHALL NOT be affected.

#### Scenario: The task process ends during a task

- **WHEN** a task works, and the task process ends with a signal
- **THEN** the entry of the task is `failed`, its error names the end of the task process, and `fault` of the part `update` is `null`

### Requirement: The terminal shows the assets that a task result adds

For each new asset of a task result, the terminal SHALL show `wishem: the script <name> added the asset <asset ID> (input <seq>, <type>)`, with ` in the product` after the asset ID for a new asset of the product. No line SHALL show after `hub/rewind`.

#### Scenario: A candidate and a product asset

- **WHEN** the result of the task `generate` of `Generator` (input 9) adds `a_1` to the workbench and `a_p` to the product
- **THEN** the terminal shows `wishem: the script Generator added the asset a_1 (input 9, tasks/result)` and then `wishem: the script Generator added the asset a_p in the product (input 9, tasks/result)`

### Requirement: A workbench task adds assets to the workbench and to the product

A task of a workbench script SHALL be able to add a candidate asset to the workbench model and a new asset to the product, and to refer to them in the same result. The storage subsystems SHALL write both models, and the construct manager SHALL send the new product asset to each running product construct. A rewind and a replay SHALL add no new asset, make no new ID, and send no request.

#### Scenario: The first and the second result

- **WHEN** the generator has no `target`, and the designer sends `generate` two times to the fake image service with `--sequence`
- **THEN** the workbench has two candidates, `outputs` lists both, `picked` is the second, the product has one new asset whose field `bytes` holds the second hash, the construct `play` holds that asset, and the service logged two requests

#### Scenario: A rewind and a replay

- **WHEN** the designer rewinds the workbench to the input before the second `generate`, and a new hub replays the record
- **THEN** after the rewind the workbench has the first candidate only, with its first ID, and the field `bytes` of the product asset holds the first hash; the replay gives the models of the first hub with the same IDs; the service logged no new request

### Requirement: The workbench script process starts again after an install

At a load of the scripts, the workbench SHALL start a new workbench script process and a new task process when its side has a package whose slot folder the read paths of the process do not hold, or a package that `workbench/node_modules` links and whose installed version changed after the start of the process, no task of the task process runs, and the part `update` holds no fault. The hub, its record, and its parts SHALL stay. The workbench SHALL print `wishem: the workbench scripts started again in the process <pid> to load <names>.`

When a restart ends with no switch of the process, the scripts port SHALL keep the last load of the process that runs. When the port sends no reload of the new process because its code is undone, the workbench SHALL answer the scan with the version of the earlier process.

#### Scenario: A package added to the workbench

- **WHEN** the workbench runs with the version 3 of the scripts, the add of `png` ends, and a person changes `AppBar.ts` to import `bonus` of `png`
- **THEN** the terminal shows the line with the new process id and `png`, the record gets one `update/reload` with the version 4, the part `update` has the version 4, and the next rename adds `bonus`

#### Scenario: The next change after the restart

- **WHEN** a person then changes `AppBar.ts` again
- **THEN** the record gets `update/reload` with the version 5, and the process id does not change

#### Scenario: A changed version of a workbench package

- **WHEN** the workbench script process loaded `png` 1.0.0 at its start, an install changes `png` to 2.0.0, and a person then saves `AppBar.ts`
- **THEN** the workbench script process has a new process id, the terminal shows the line with `png`, and the scripts import `png` 2.0.0

#### Scenario: A changed version in a slot that the process reads

- **WHEN** the read paths of the process hold the slot of `png` 2.0.0 or `node_modules/.pnpm`, the process loaded `png` 1.0.0, an install changes `png` to 2.0.0, and a person then saves `AppBar.ts`
- **THEN** the workbench script process has a new process id, the terminal shows the line with `png`, and the scripts import `png` 2.0.0

#### Scenario: A task runs at the load

- **WHEN** a task of the task process runs, the add of `png` ends, and a person changes `AppBar.ts` to import `png`
- **THEN** the process id does not change, and the part `update` holds `reloadError` with `AppBar.ts: the code file cannot be loaded: The package png was installed after the start of the workbench scripts. Restart the workbench to load png.`

#### Scenario: The first load after the task

- **WHEN** the task then ends, and a person saves `AppBar.ts` again
- **THEN** the workbench script process has a new process id, and the next rename adds `bonus`

#### Scenario: The new process does not load the scripts

- **WHEN** the add of `png` ends, and a person changes `AppBar.ts` to a text that is not correct TypeScript
- **THEN** the terminal shows `wishem: the workbench scripts did not start again: <message>. The earlier process runs.`, the process id does not change, and the part `update` holds `reloadError`

### Requirement: A rewind across a restart of the workbench script process

After a restart, the proxy SHALL give the kept answer for each replayed input from before the restart, and SHALL refuse a replayed input with no kept answer, so that the hub keeps its state. An input at a version of the earlier process SHALL go to the new process, which applies only `update/reload` at such a version (see `wishem/update/update-subsystem`). When an input leaves the part `update` at such a version, the workbench SHALL submit `update/reload` of the set of the new process.

#### Scenario: An undo across the restart

- **WHEN** the restart gave the version 4, a rename gives `renames` `12`, and a client rewinds to the position before the change of `AppBar.ts`
- **THEN** `renames` has the value of that position, the part `update` has the version 3 and then the version 4 of the reload of the set of the new process, the code storage writes the earlier `AppBar.ts`, and the reload of that code gives the version 5

#### Scenario: An input before the reload of the restored code

- **WHEN** after that rewind, and before the reload of the set of the new process, a client renames the title
- **THEN** the result is `invalid` with the problem `The version 3 of the scripts is not loaded in this process.`, and the parts do not change

#### Scenario: A rewind to a position with the code of the disk

- **WHEN** a task ran at the load of `AppBar.ts` with the import of `png` (the part `update` holds `reloadError` at the version 3), the task ended, a save of `AppBar.ts` gave the restart and the version 4, a rename gives `renames` `12`, and a client rewinds to a position between the failed load and the restart
- **THEN** `renames` has the value of that position, the code storage writes no file, the record gets `update/reload` with the version 4 of the set of the new process, and the next rename applies and adds `bonus`

### Requirement: The base version of a package added after the start of the workbench scripts

For a package that `workbench/node_modules` did not link at the start of the workbench script process, the base version of the restart check SHALL be the version that `workbench/node_modules` links when the workbench handles the first scan of the process after the install. A scan while a task runs, or while the part `update` holds a fault, SHALL also set the base. A new process SHALL have its own base versions.

#### Scenario: A package added after the start changes after a load in a task

- **WHEN** the read paths of the process hold `node_modules/.pnpm`, an install adds `crc` 1.0.0, a task of the task process runs, a person changes `AppBar.ts` to import `crc`, the task ends, an install changes `crc` to 2.0.0, and a person then saves `AppBar.ts`
- **THEN** the workbench script process has a new process id, the terminal shows `wishem: the workbench scripts started again in the process <pid> to load crc.`, and the scripts import `crc` 2.0.0

#### Scenario: A package added after the start that does not change

- **WHEN** the read paths of the process hold `node_modules/.pnpm`, an install adds `crc` 1.0.0, a person changes `AppBar.ts` to import `crc`, and a person then saves `AppBar.ts` again
- **THEN** the process id does not change

#### Scenario: The new process after a restart

- **WHEN** the workbench script process started again to load `crc` 2.0.0, and a person then saves `AppBar.ts`
- **THEN** the process id does not change
