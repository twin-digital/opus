# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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

The line of a write of a handler into the product SHALL be `wishem: the script <name> set <label> of <component ID> in the product (input <seq>, <type>)`, or `cleared` for a cleared field. `<label>` SHALL be the label of the field of the target. For each input that the script process refuses for a write through a reference, the terminal SHALL show `wishem: <problem> The input <type> is refused.`

#### Scenario: The line of a write into the product

- **WHEN** the script `Generator` writes `image` of `c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b` after the input 4 of the type `store/set-field`
- **THEN** the terminal shows `wishem: the script Generator set image of c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b in the product (input 4, store/set-field)`

#### Scenario: The line of a refused write

- **WHEN** the hub refuses `store/set-field` for a write of `Generator` through `target`, whose target is gone
- **THEN** the terminal shows `wishem: The script Generator cannot write through the reference "target" of the component c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b. The input store/set-field is refused.`
