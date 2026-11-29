# Spec Delta

## MODIFIED Requirements

### Requirement: The workbench process calls the script process one time for each input

For each input that the hub gives to the subsystem `update`, the proxy SHALL make one call to the workbench script process, and wait at most 5 seconds. The call SHALL hold the part `update`, the input, and the parts `store`, `product`, and `time` when they exist, and no other part. The answer SHALL be the new part, a sign of no change, or a refusal with its problems. The script process SHALL run the update subsystem of `@thrashplay/wishem-update`.

#### Scenario: One call for one input

- **WHEN** the workbench runs with no product, a client sends `store/set-field` for the title, and the script `AppBar` has a handler of `changed`
- **THEN** the proxy sends one call to the script process, the call holds the part `store` and no part `product`, `constructs`, or `time`, and the handler of `changed` runs one time

#### Scenario: One call with a product

- **WHEN** the workbench runs with a product, and a client sends `store/set-field` for the title
- **THEN** the call holds the parts `store` and `product`, and no part `constructs` or `time`

#### Scenario: A refusal

- **WHEN** a handler returns a value that the store refuses
- **THEN** the input is applied with a fault, as in a product construct, and no write of the handler applies

#### Scenario: An input that changes nothing

- **WHEN** an input changes no part `update`
- **THEN** the proxy gives the same part object as before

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

The update subsystem of the workbench SHALL have the mode `refuse`. An input whose handler writes through a reference that is not valid SHALL be refused with the problem of that write, and the record SHALL NOT hold it. The parts SHALL not change.

#### Scenario: A removed target

- **WHEN** the target of `target` is gone, and the designer sets `prompt` of the `Generator` component to `c`
- **THEN** the hub refuses `store/set-field` with the problem `The script Generator cannot write through the reference "target" of the component c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b.`, `prompt` keeps its value, and the `state.json` of the workbench does not change

#### Scenario: The target is repaired

- **WHEN** the input was refused, a rewind gives the target back, and the designer sets `prompt` to `b`
- **THEN** the hub accepts the input, and the target holds the value of `b`

### Requirement: The terminal shows the writes into the product and the refused writes

The line of a write of a handler into the product SHALL be `wishem: the script <name> set <label> of <component ID> in the product (input <seq>, <type>)`, or `cleared` for a cleared field. `<label>` SHALL be the label of the field of the target. For each input that the script process refuses for a write through a reference, the terminal SHALL show `wishem: <problem> The input <type> is refused.`

#### Scenario: The line of a write into the product

- **WHEN** the script `Generator` writes `image` of `c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b` after the input 4 of the type `store/set-field`
- **THEN** the terminal shows `wishem: the script Generator set image of c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b in the product (input 4, store/set-field)`

#### Scenario: The line of a refused write

- **WHEN** the hub refuses `store/set-field` for a write of `Generator` through `target`, whose target is gone
- **THEN** the terminal shows `wishem: The script Generator cannot write through the reference "target" of the component c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b. The input store/set-field is refused.`
