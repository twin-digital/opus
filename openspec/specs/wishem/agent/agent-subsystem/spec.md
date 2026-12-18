# wishem/agent/agent-subsystem Specification

## Purpose

Defines the input subsystem that runs each wish of the workbench through an adapter: the wish session, the reports, the stop, the time limit, the undo of a wish, the state after a rewind, and the scripted adapter for tests.

## Requirements

### Requirement: The agent subsystem runs each wish through the adapter

For each accepted `agent/wish`, the agent subsystem SHALL open a wish session of the tool server with the wish ID, give the adapter the text, the place, the selection, the turns, the address and the token of the session, and the system prompt file, report each tool call, and report the end of the wish. Each change of a tool SHALL be an input with the wish ID as its source.

#### Scenario: A wish with three changes

- **WHEN** the adapter calls `query`, `setField`, `writeScript`, and `writeScript`, and then gives the reply `The color flickers.`
- **THEN** the record holds three inputs with the wish ID as the source, and the entry has the status `done`, the tools in that order, 3 changes, and the reply `The color flickers.`

#### Scenario: The session closes at the end

- **WHEN** a wish ends with any status
- **THEN** the token of its session gets `401` from the tool server

### Requirement: A wish ID of the record is refused

When an input of the record already has the wish ID as its source, the agent subsystem SHALL open no session and SHALL report `failed` with `The wish ID "<id>" is in use.`

#### Scenario: A wish ID that a rewind removed

- **WHEN** a wish made a change, a rewind removed its entry, and a client sends `agent/wish` with the same wish ID
- **THEN** no session opens, and the entry has the status `failed` and the text `The wish ID "<id>" is in use.`

### Requirement: A stop keeps the changes of the wish

When the status of the running wish becomes `stopping`, the agent subsystem SHALL close the wish session first, then stop the adapter, and SHALL report the status `stopped` with the number of changes. A change that the hub accepted before the close SHALL stay. A wish that ends with a result before it sees the stop SHALL keep that result.

#### Scenario: A stop that comes after the end

- **WHEN** the adapter resolves with a reply, and the status of the wish is `stopping` when the end report comes
- **THEN** the entry has the status `done` and the reply

#### Scenario: A stop that the hub applies before the start of the wish

- **WHEN** the hub applies `agent/stop` for a wish before the agent subsystem starts the wish
- **THEN** the agent subsystem opens no session and does not call the adapter, and the entry has the status `stopped` and 0 changes

#### Scenario: A stop after one write

- **WHEN** a wish writes `Count.ts` and then waits, and a client sends `agent/stop`
- **THEN** the entry has the status `stopped` and 1 change, `Count.ts` keeps the write, and a later `agent/undo` restores its first bytes

### Requirement: A wish has a time limit

The agent subsystem SHALL stop a wish that runs for more than 15 minutes, and SHALL report the status `stopped` with the problem `The wish took more than 15 minutes, so the workbench stopped it. The changes that it made stay.` The time while a package request of the wish waits SHALL not count.

#### Scenario: A wish that does not end

- **WHEN** the time limit of a test is 200 ms, and the adapter does not end
- **THEN** the entry has the status `stopped` and that problem

#### Scenario: A wait does not count

- **WHEN** the time limit of a test is 600 ms, the limit of a request is 5 s, a request waits for 1 s, and the adapter then ends at once after the answer
- **THEN** the entry has the status `done`

### Requirement: The adapter problems are in the entry

When the adapter gives a problem, the agent subsystem SHALL report the status `failed`, the problem code, and the exact text of the problem. The changes that the wish made before the problem SHALL stay.

#### Scenario: The Claude command is not installed

- **WHEN** the adapter gives the problem `not-installed`
- **THEN** the entry has the status `failed` and the text `The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.`

### Requirement: An undo uses only live inputs

A live input is an input that the current position holds. An input that an accepted `hub/rewind` removed SHALL NOT be live, and the undo SHALL NOT count it.

#### Scenario: A second undo

- **WHEN** two wishes made changes, and a client sends `agent/undo` two times with no hand change between them
- **THEN** the first undo removes the changes of the second wish, the second undo is `done` with no refusal, and it removes the changes of the first wish

#### Scenario: A hand edit that an earlier undo removed

- **WHEN** two wishes made changes, a person edited a file after the second wish, the undo of the second wish removed the hand edit with `includeLater`, and a client sends `agent/undo` for the first wish
- **THEN** the undo is `done` with no refusal, and the list names neither the hand edit nor the inputs of the second wish

#### Scenario: A page rewind over a hand edit

- **WHEN** a wish wrote `Count.ts`, a person edited it, the page rewinds to before the hand edit, and a client sends `agent/undo`
- **THEN** the undo is `done` with no refusal, and the removed hand edit is not listed

### Requirement: One undo removes each change of one wish

For a pending undo, the agent subsystem SHALL send one `hub/rewind` to the `seq` before the first live input whose source is the wish, and then one report that sets the undo result (`done` with the `seq` of the rewind) and the entry of the wish. The entry SHALL keep its end status, tools, changes, and reply, SHALL hold the `seq` of the rewind as `undone`, and SHALL hold no requests, because the rewind removes `agent/ask` and `agent/approve`.

#### Scenario: An undo of a wish

- **WHEN** a wish wrote `Count.ts`, added the script `Hold`, and set a field, and a client sends `agent/undo`
- **THEN** `Count.ts` has its first bytes, `Hold.ts` and `Hold.script.json` do not exist, the field has its first value, the undo is `done`, and the entry has its end status and `undone`

#### Scenario: An undo of a wish with an allowed package

- **WHEN** a wish asked for `noise`, the designer allowed it, the install ended, and a client sends `agent/undo`
- **THEN** `product/package.json` does not name `noise`, the undo is `done`, and the entry has its end status, `undone`, and no request

### Requirement: A later change is a live input of a person with a target

A later change is a live input after the first live input of the wish, with another source but `reconciler`, whose type starts with `store/`, `product/`, `code/`, `product-code/`, or `packages/`, or is `constructs/start`. A `bytes/` input SHALL NOT be a later change. Each item SHALL name its target: `workbench: <path>` for `code/`, `product: <path>` for `product-code/`, `the model of the workbench`, `the model of the product`, and `the product constructs`. An item that is not a path shows once.

#### Scenario: The targets

- **WHEN** a wish wrote `Count.ts`, and a person then edits the product script `Count.ts`, changes the model of the product, and adds an asset
- **THEN** the later changes are `product: scripts/Count.ts` and `the model of the product`

#### Scenario: A put of bytes after the wish

- **WHEN** a wish added the stage `Flip`, a task of the stage then put a picture with `bytes/add`, and a client sends `agent/undo`
- **THEN** the undo is `done` with no `later`

#### Scenario: An input of the reconciler

- **WHEN** a wish set `file` of a `File` stage, and the reconciler then sent `store/write-fields` for the input of the pipeline component, and a client sends `agent/undo`
- **THEN** the undo is `done` with no `later`, and the rewind goes to the input before the first input of the wish

### Requirement: An undo with later changes is refused with a list

With later changes and an empty `includeLater`, the undo SHALL be `refused` with a problem that names the items, SHALL hold the `seq` of each later change, and SHALL send no rewind. The text is `The undo also removes <n> later change(s) that the wish did not make: <list>. Send the undo with includeLater to remove it (them).` (`change` and `it` for one; `changes` and `them` for more; the items joined with `, `).

#### Scenario: A hand edit after the wish

- **WHEN** a wish wrote `Count.ts`, a person then edits `Count.ts`, and a client sends `agent/undo`
- **THEN** the undo is `refused` with `The undo also removes 1 later change that the wish did not make: product: scripts/Count.ts. Send the undo with includeLater to remove it. A copy of each code file stays in .wishem/replaced/.`, the undo holds the `seq` of the hand edit, and no file changes

### Requirement: The refusal says what keeps a copy

When the list holds a code file, the text of the refusal SHALL have ` A copy of each code file stays in .wishem/replaced/.` When the list holds a package file, the text SHALL then have ` A copy of each package file stays in .wishem/replaced/.` When the list holds a model or the asset bytes, it SHALL end with ` The model changes get no copy.` The items `the packages of the <side>` add no note.

#### Scenario: A model change after the wish

- **WHEN** a wish wrote `Count.ts`, a person then changes the model of the product, and a client sends `agent/undo`
- **THEN** the refusal names `the model of the product` and ends with `The model changes get no copy.`

#### Scenario: A hand edit of a package file after the wish

- **WHEN** a wish wrote `Count.ts`, a person then edits `product/package.json` by hand, and a client sends `agent/undo`
- **THEN** the refusal names `product/package.json`, ends with `A copy of each package file stays in .wishem/replaced/.`, and has no note of the model changes

#### Scenario: An add in the panel after the wish

- **WHEN** a wish wrote `Count.ts`, a person then adds `noise` to the product in the Packages panel, and a client sends `agent/undo`
- **THEN** the refusal names `the packages of the product` and has no note

### Requirement: The includeLater list confirms the later changes

With `includeLater` equal to the `seq` numbers of the later changes, the undo SHALL go on and SHALL name the items in its result. With an `includeLater` that differs, the undo SHALL be `refused` again with the new list and the text `The later changes are not the changes of your list: <list>. Send the undo again with includeLater of the new list.`

#### Scenario: The same undo with includeLater

- **WHEN** a client then sends `agent/undo` with `includeLater` equal to the `seq` of the hand edit
- **THEN** the undo is `done`, its `later` names `product: scripts/Count.ts`, `Count.ts` has its first bytes, and `.wishem/replaced/` holds the hand edit

#### Scenario: A hand edit between the refusal and the confirmation

- **WHEN** an undo is refused for one hand edit, a person makes a second hand edit, and a client sends `agent/undo` with `includeLater` of the first `seq`
- **THEN** the undo is `refused` again, the list names both hand edits, and no file changes

### Requirement: An undo that the record cannot do is refused

When `WishEntry.seq` is not after the start of the record, or no live input has the wish as its source, or the hub rejects the rewind, the undo SHALL be `refused` with `The record no longer holds the start of the wish, so the wish cannot be undone.` or with the problems of the hub.

#### Scenario: A record that lost the start

- **WHEN** the start of the record is at or after the `seq` of the `agent/wish` input, and a client sends `agent/undo`
- **THEN** the undo is `refused` with that text, and no rewind is sent

### Requirement: A rewind stops the running wish

At each accepted `hub/rewind`, the agent subsystem SHALL stop a running wish with the problem `The wish stopped because the workbench went back to an earlier point.`

#### Scenario: A rewind from the page during a wish

- **WHEN** a wish runs, and a link client sends `hub/rewind` to a position after its `agent/wish`
- **THEN** the session closes, the adapter stops, and the entry has the status `stopped` and that problem

### Requirement: A rewind keeps the part true

After the stop, the agent subsystem SHALL report the true state of each entry and of the undo whose state in the part differs from the state that the subsystem knows: one `agent/report` for each, where the report of the undo carries the entry of its wish. The `changes` of a reported entry SHALL be the number of live inputs of the wish after its `agent/wish` whose type does not start with `agent/`. It SHALL forget a wish whose entry the part lacks.

#### Scenario: A rewind to before a wish

- **WHEN** a wish ended with `done`, and a link client rewinds to a position before its `agent/wish`
- **THEN** the part has no entry of the wish, the agent subsystem reports nothing for it, and a later `agent/wish` with a new wish ID runs

#### Scenario: A rewind to between the start of a wish and its first change

- **WHEN** two wishes ended with changes, a client rewinds to the `agent/wish` of the second wish, and a client sends `agent/undo`
- **THEN** the entry of the second wish has 0 changes, and the undo removes the changes of the first wish

#### Scenario: A rewind to a position where an earlier wish ran

- **WHEN** a wish ended with `done`, and a client rewinds to a position while it ran
- **THEN** the entry has the status `done` and its reply again after the report of the agent subsystem

#### Scenario: A request that the designer denies

- **WHEN** a wish sends `agent/ask`, the designer denies it, and the wish ends with no other input
- **THEN** the entry has 0 changes, and `Undo last wish` does not select it

### Requirement: The agent subsystem stops with the workbench

`close()` SHALL close the open session, stop the adapter, wait for its end, and send no input. No process of the adapter SHALL stay.

#### Scenario: A close during a wish

- **WHEN** a wish runs, and the workbench closes
- **THEN** `close()` resolves, and no process of the adapter is left

### Requirement: The scripted adapter calls a fixed list of tools

The scripted adapter SHALL call each tool of its script in order through the tool server with the token of the session, report each call as a tool event, and then give its reply. It SHALL be able to wait after a given call until the stop. It SHALL call no Claude command.

#### Scenario: A script with a wait

- **WHEN** the script holds `writeScript` and a wait after call 1, and the wish runs
- **THEN** the hub accepts the write, the adapter waits, and a stop ends it with no reply

### Requirement: The end report carries the answer of the session

The end report of a wish SHALL carry the answer that its session keeps at the end, for each end status. With no answer, the report SHALL carry no answer. A report after a rewind SHALL keep the answer of the entry.

#### Scenario: A wish that calls reply

- **WHEN** the adapter calls `setField` and then `reply` with a change of the target `product`, and gives the reply `Done.`
- **THEN** the entry has the status `done`, the reply `Done.`, and the answer of the call of `reply`

#### Scenario: A stop after the reply

- **WHEN** the adapter calls `writeScript` and `reply`, and then waits, and a client sends `agent/stop`
- **THEN** the entry has the status `stopped` and the answer of the call of `reply`

#### Scenario: A rewind to a position where the wish ran

- **WHEN** a wish ended with an answer, and a client rewinds to a position while it ran
- **THEN** the entry has the status `done`, its reply, and its answer again after the report of the agent subsystem

### Requirement: An undo keeps the entries of the later wishes

After the rewind of an undo, the agent subsystem SHALL report again each entry that the rewind removed from the part, except the entry of the undone wish. The report SHALL keep the entries in the order of the part. An entry that was undone SHALL keep `undone`, and any other kept entry SHALL have no change.

#### Scenario: A later wish that made no change

- **WHEN** a wish with changes is followed by a wish with no change, and an undo of the first wish ends
- **THEN** the part holds the entries of both wishes in the same order, and only the entry of the first wish has `undone`

### Requirement: A wish of a component type needs the type

Before it starts the adapter for a wish with the place `component-type`, the agent subsystem SHALL find the component type of the place in the model of the target of the place. When the model does not have it, the wish SHALL fail with the problem code `failed` and the text `The component type <ID> is not in the <target>.`, and the adapter SHALL NOT start.

#### Scenario: A type that was removed

- **WHEN** a page sends `agent/wish` with the place `{ "kind": "component-type", "target": "product", "componentType": "ct_00000000-0000-4000-8000-000000000000" }`, which the product does not have
- **THEN** the entry of the wish has the status `failed` and the text `The component type ct_00000000-0000-4000-8000-000000000000 is not in the product.`, and the adapter got no request

### Requirement: A wish of a component type stores the wish of the designer at its start

Before it starts the adapter for a wish with the place `component-type`, the agent subsystem SHALL write `wish: { text: <the text of the wish>, by: "designer" }` into the script sidecar of that type in the code part of the target, as one `set-files` input with the source of the wish, when the sidecar exists and its stored wish differs. A refusal SHALL fail the wish with the code `failed` and the text of the refusal.

#### Scenario: A changed stored wish

- **WHEN** `Color.script.json` of the product holds the stored wish `Flicker between warm colors, two times a second.`, and the designer sends `Flicker between cold colors, one time a second.` from the panel of `Color`
- **THEN** before the first tool call, the record holds one `product-code/set-files` input with the source of the wish that holds only `scripts/Color.script.json` with the new stored wish and `by: "designer"`, and `Color.ts` does not change

#### Scenario: One undo restores the earlier stored wish

- **WHEN** that wish ends, and the designer selects `Undo last wish`
- **THEN** `Color.script.json` holds the earlier stored wish and the earlier `wishCode`, and `Color.ts` holds its earlier text

#### Scenario: The same text

- **WHEN** the sidecar holds the same text with `by: "designer"`, and the designer sends it again
- **THEN** the record holds no `set-files` input before the first tool call

#### Scenario: A type with no script

- **WHEN** the designer sends `Hold still.` from the panel of `Sprite`, which has no script
- **THEN** the record holds no `set-files` input before the first tool call, and the adapter gets the request

### Requirement: The stored wish of the start keeps the code mark and counts as a change

The input of the start SHALL keep `wishCode`. For the check of the reply, the input SHALL be a change of the target of the place.

#### Scenario: The reply tags the stored wish

- **WHEN** the start wrote the new stored wish of `Color`, the agent calls `writeScript` for `Color` with the same code (the sidecar changes only in `wishCode`) or not at all, and then calls `reply`
- **THEN** a `reply` with the change `game` is accepted, and a `reply` with no change is refused with the text `The wish changed the target product, but the reply tags no change "game".`

#### Scenario: A stop after the start

- **WHEN** the start wrote the new stored wish of `Color`, and the designer stops the wish before any `writeScript`
- **THEN** `Color.script.json` holds the new stored wish and the earlier `wishCode`, and `Color.ts` does not change

### Requirement: The package inputs name their target

A live input of another source with the type `packages/add` or `packages/remove` SHALL be a later change with the item `the packages of the <side>`. A `packages/set-files` SHALL be a later change with one item for each file that it sets (`workbench/package.json`, `product/package.json`, or `pnpm-lock.yaml`), and a package file is a path item. `packages/lock`, `packages/report`, and `packages/install` SHALL NOT be later changes.

#### Scenario: The package changes

- **WHEN** a wish wrote `Count.ts`, and a person then adds `noise` to the product in the Packages panel, the install sends the lockfile and the report, and the person edits `workbench/package.json` by hand
- **THEN** the later changes are `the packages of the product` and `workbench/package.json`, and their `seq` numbers do not hold the lockfile or the report

#### Scenario: Undo all with a package change

- **WHEN** the undo of the wish was refused for the add of `noise`, and a client sends `agent/undo` with `includeLater` of its `seq`
- **THEN** the undo is `done`, and `product/package.json` and the lockfile of the part have their texts of the position before the wish

### Requirement: A package request has a limit of 10 minutes

When a request of the running wish waits for 10 minutes, the agent subsystem SHALL send `agent/approve` with `expired` for it. The limit SHALL start at the `agent/ask` that the subsystem sees, and SHALL end at the answer, a stop, a rewind, or the end of the wish. A test can give a shorter limit.

#### Scenario: No answer

- **WHEN** the limit of a test is 300 ms, and a request waits with no answer
- **THEN** the request has the status `expired`, and the tool gives the error of an expired request

### Requirement: A stop or a rewind during a request

A stop of a wish while a request waits SHALL end the tool call with the error of a closed session and send no `packages/add`. A rewind while a request waits SHALL stop the wish with the problem of a rewind. A rewind to a position where a request waits SHALL give the entry the status of its end and the request the status `stopped`.

#### Scenario: Stop during the wait

- **WHEN** a request waits, and the designer selects **Stop**
- **THEN** the wish ends with the status `stopped`, the request is `stopped`, and the record holds no `packages/add` of the wish

#### Scenario: A rewind into a wait

- **WHEN** a wish asked for `noise`, the designer allowed it, the wish ended, and a client rewinds to the position after `agent/ask` and before `agent/approve`
- **THEN** the entry has its end status, and the request has the status `stopped` and shows no **Allow**

### Requirement: The agent subsystem makes the time record of each wish

For each wish that reaches the adapter, the agent subsystem SHALL make one time record: the wish ID, the start time, the totals, one row for each turn, and one row for each tool call of the session. Times of a row are in ms from the start of the adapter. The record SHALL be made for each end status: `done`, `stopped`, and `failed`.

#### Scenario: A wish of the scripted adapter

- **WHEN** the scripted adapter calls `query`, `writeScript`, and `writeScript`, and gives a reply
- **THEN** the record has 3 call rows in that order, no turn row, the total time, the tool time as the sum of the call durations, the check time as the sum of the check times, and the model time as the total time less the tool time and not less than 0

#### Scenario: A wish that is stopped

- **WHEN** a wish is stopped after 2 tool calls
- **THEN** a record with 2 call rows is made

#### Scenario: A wish that fails before the adapter

- **WHEN** a wish fails because its wish ID is in use
- **THEN** no record is made

### Requirement: The end report gives the time totals

The end report of a wish that has a time record SHALL hold its totals. A report of a running wish SHALL hold no totals. The agent subsystem SHALL give the full record to the option `onTimes` after the end report, and an error of `onTimes` SHALL give one terminal line and SHALL NOT change the wish.

#### Scenario: The totals in the entry

- **WHEN** a wish of the scripted adapter ends with the status `done`
- **THEN** the entry of the wish holds `times` with the total time, the model time, the tool time, the check time, the number of calls, and the number of turns, and `onTimes` gets the record one time

#### Scenario: onTimes throws

- **WHEN** `onTimes` throws `Error('disk full')`
- **THEN** the terminal gets `wishem: agent: the time record of wish <wish> was not kept: disk full`, and the entry keeps its status

### Requirement: The terminal gets the time totals of each wish

After the end line of a wish that has a time record, the agent subsystem SHALL write one line with the totals in seconds with one decimal: `wishem: agent: wish <wish> times: total <s> s, model <s> s, tools <s> s, checks <s> s, <n> calls, <n> turns`.

#### Scenario: The line of a wish

- **WHEN** a wish ends with a total of 446000 ms, a tool time of 144800 ms, a check time of 92300 ms, 22 calls, and 31 turns
- **THEN** the terminal gets `wishem: agent: wish <wish> times: total 446.0 s, model 301.2 s, tools 144.8 s, checks 92.3 s, 22 calls, 31 turns`

### Requirement: The rewind of a wish undo carries the undo mark

The `hub/rewind` of a wish undo SHALL carry `step: 'undo'` and `redo`, the `seq` of the input `agent/undo` minus 1. A rewind to that `redo` target SHALL give the entry of the wish with no `undone`, and a later `agent/undo` SHALL undo the wish again.

#### Scenario: The mark of the rewind

- **WHEN** a wish wrote `Count.ts`, and a client sends `agent/undo` with the `seq` 12
- **THEN** the rewind of the undo has the payload `{ seq: <first input of the wish minus 1>, step: 'undo', redo: 11 }`

#### Scenario: A redo of a wish undo

- **WHEN** the undo of the wish is done, and the change runner sends `hub/rewind` with `{ seq: 11, step: 'redo' }`
- **THEN** `Count.ts` has the text of the wish, the entry of the wish has no `undone`, and `Undo last wish` can undo it again
