# wishem/workbench/workbench-scripts Specification

## Purpose

TBD - created by archiving change 845-workbench-scripts. Update Purpose after archive.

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

For each input that the hub gives to the subsystem `update`, the proxy SHALL make one call to the workbench script process, and wait at most 5 seconds. The call SHALL hold the part `update`, the input, and the parts `store`, `bytes`, and `time` when they exist, and no other part. The answer SHALL be the new part, a sign of no change, or a refusal with its problems. The script process SHALL run the update subsystem of `@thrashplay/wishem-update` with the byte index `bytes`.

#### Scenario: One call for one input

- **WHEN** a client sends `store/set-field` for the title, and the script `AppBar` has a handler of `changed`
- **THEN** the proxy sends one call to the script process, the call holds the parts `store` and `bytes` and no part `product`, `product-bytes`, `constructs`, or `time`, and the handler of `changed` runs one time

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

The workbench script process SHALL run with the options of `scriptProcessOptions(folder, { link: false })`: the read paths of "Each process that loads product scripts runs with the permission model" (`wishem/workbench/construct-manager`) with the scripts folder, no write, no child process, no worker thread, and no variable of the workbench process. The process SHALL get no `--allow-net`, so on Node.js 25 or later it has no network. On Node.js 24 the network is not limited.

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

#### Scenario: A script opens a connection on Node.js 25 or later

- **WHEN** the workbench runs on Node.js 25 or later, and a workbench script opens a TCP connection to a server of the test on loopback
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`, and the server gets no connection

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

A write of a handler of a workbench script SHALL change the part `store`, in the input of its event, also in `start`. The storage subsystem SHALL write `state.json` from the part `store`, as for each other change. A write of a handler SHALL NOT send `changed`. An input of a hand edit of `state.json` that changes a mapped field SHALL send `changed`.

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

### Requirement: The source of a change by a handler is its script

The record SHALL hold the input of the event with its own source, and the part `update` after it SHALL hold each write of a handler with the name of its script. `scriptWrites(part)` SHALL give each write with its script, component, field, and value, so that the script is the source of the change. The workbench SHALL print one line for each write, and no line after a rewind.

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

The workbench script process SHALL watch the scripts folder with the rules of "A running product construct loads a changed script again" (`wishem/workbench/construct-manager`). A load that adds a version SHALL give one `update/reload` from the source `scripts`. A load that fails SHALL give one `update/reload-failed` and keep the earlier code. The workbench SHALL print each line of the watch after `wishem: `. After a rewind, the scripts port SHALL send the current code, also with no library.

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

- **WHEN** a rename with the version 1 gives `renames` `1`, a reload gives the version 2 that adds 10, a rename gives `renames` `11`, and `hub/rewind` returns to the first rename
- **THEN** `renames` is `1`, the port sends `update/reload` with the version 2 after the `hub/rewind`, and the next rename adds 10

#### Scenario: A reload with a scripts folder that is a copy

- **WHEN** the workbench runs with `--scripts` for a copy of the scripts folder, and a person changes the file in the copy
- **THEN** the reload comes as for the base folder

### Requirement: A fault of a workbench script holds the scripts

When a handler throws, returns a value that is not correct, or makes the store refuse a write, the part `update` SHALL hold the fault, and the input SHALL apply with no write of a handler. While the fault is held, no handler SHALL run, the hub SHALL refuse `update/send`, and each other input SHALL apply. A fault SHALL give one terminal line, also a fault of the start: `wishem: the script <name> failed at the event <event>: <message>`.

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
