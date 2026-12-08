## ADDED Requirements

### Requirement: The context of a task gives newId

The context of a task SHALL hold `newId(kind)`. `newId('asset')` SHALL give `a_` and a new random UUID, and `newId('component')` SHALL give `c_` and a new random UUID. The context of a pure handler SHALL NOT hold `newId`.

#### Scenario: Two new IDs

- **WHEN** a task calls `newId('asset')` and `newId('component')` two times each
- **THEN** each value matches `^a_[0-9a-f-]{36}$` or `^c_[0-9a-f-]{36}$`, and the four values differ

### Requirement: A task result refers to its new assets

A task result SHALL apply the new assets of `newAssets` first, then the own props, then the writes `through`, as the writes of one input. An own prop and a write `through` SHALL be able to name a new asset or a new component of the same result.

#### Scenario: A result that refers to its new assets

- **WHEN** the result is `{ newAssets: [A1, A2], outputs: [...outputs, A1.id], picked: A1.id, target: <the ID of the component of A2>, through: { target: { bytes: H } } }`, and `A2` has `product: true`
- **THEN** `A1` is the last asset of the own model, `A2` is the last asset of the product, `outputs`, `picked`, and `target` hold the new IDs, the field `bytes` of the component of `A2` holds `H`, and the entry is `idle`

### Requirement: A task result adds new assets

The key `newAssets` of a task result SHALL be a list of new assets: `{ id, product?, enabled?, components }`, each component `{ id, type, enabled?, fields }`, with field IDs as keys. Each new asset SHALL go to the end of the assets of the own model, or, with `product: true`, of the first target store. The update subsystem SHALL apply them as `add-asset` writes in the order of the list, with copies of the values.

#### Scenario: A candidate in the own model

- **WHEN** the task of `G` in the workbench returns `{ newAssets: [{ id: 'a_1', components: [{ id: 'c_1', type: IMAGE, fields: { [F_IMAGE]: H } }] }] }`
- **THEN** the workbench model has the asset `a_1` last, with the component `c_1` enabled, and `writes` of the part `update` holds `{ type: 'add-asset', payload: { asset }, script: 'Generator' }`

#### Scenario: A new asset of the product

- **WHEN** a new asset of a workbench task has `product: true`
- **THEN** the product model has the asset last, and its write in `writes` has `store: 'product'`

#### Scenario: The value is a copy

- **WHEN** the task returns a new asset whose field holds a list, and the code of the script changes the list after the result
- **THEN** the asset in the model holds the list as it was in the result

#### Scenario: No event for a new asset

- **WHEN** a new asset has a component of a type with a script
- **THEN** no handler of that script runs for the new component

### Requirement: The refusals of a new asset

A new asset that breaks a rule SHALL fail the task with no write of the result, as "A write problem of a task result fails the task" says. A refusal of the store SHALL give the text of the store.

#### Scenario: A value that is not a list

- **WHEN** `newAssets` is an object
- **THEN** the entry is `failed` with `The value of "newAssets" is not a list.`

#### Scenario: An item that is not an asset

- **WHEN** the item 1 of `newAssets` has no `components`
- **THEN** the entry is `failed` with `The item 1 of "newAssets" is not an asset: it needs a string "id" and a list "components".`

#### Scenario: A component that is not correct

- **WHEN** the component 0 of the new asset `a_1` has no `type`
- **THEN** the entry is `failed` with `The component 0 of the new asset a_1 needs a string "id", a string "type", and an object "fields".`

#### Scenario: A taken ID

- **WHEN** a new asset has the ID of an entity, of an asset, or of a component of the own model or of a target, or of an earlier item of the same list
- **THEN** the entry is `failed` with `The ID <id> of a new asset or component is already in use.`

#### Scenario: The product in a product construct

- **WHEN** a task of a product construct returns a new asset with `product: true`
- **THEN** the entry is `failed` with `The new asset <id> cannot go into the product: only a task of a workbench with a product can do this.`

#### Scenario: A workbench with no product

- **WHEN** a task of a workbench that has no product returns a new asset with `product: true`
- **THEN** the entry is `failed` with `The new asset <id> cannot go into the product: only a task of a workbench with a product can do this.`, and the workbench model has no new asset

#### Scenario: A type that the model does not hold

- **WHEN** the second new asset has a component of a type that the product does not define, and the result also writes `outputs` and `through`
- **THEN** the entry is `failed` with the text of the refusal of the store, no asset is added (also not the first), `outputs` and the target keep their values, and `writes` of the part `update` is empty

#### Scenario: A result that is not JSON data

- **WHEN** `newAssets` holds a `Map` or a function
- **THEN** the entry is `failed` with `The task gives a value that is not JSON data.`

### Requirement: Only a task result adds assets

The result of a pure handler SHALL NOT add assets. A pure handler that returns the key `newAssets` SHALL be a fault of the handler with the message `The key "newAssets" is only for the result of a task.`, and no write of that handler SHALL apply.

#### Scenario: A pure handler with newAssets

- **WHEN** the `time/advance` handler of `Color` returns `{ newAssets: [] }`
- **THEN** `fault` of the part `update` holds the message `The key "newAssets" is only for the result of a task.`, and the model has no new asset

### Requirement: A rewind and a replay keep the IDs of the new assets

The record SHALL hold the new assets with their IDs in the payload of `tasks/result`. A rewind and a replay SHALL add the same assets with the same IDs, and SHALL run no task, make no new ID, and send no request.

#### Scenario: A rewind between two results

- **WHEN** a first result added the candidate `a_1` and the product asset `a_p`, a second result added `a_2` and wrote the hash `H2` through `target`, and the construct rewinds to the input before the mark of the second task
- **THEN** the assets of the workbench end with `a_1`, `outputs` is `[a_1]`, `picked` is `a_1`, the product asset `a_p` holds `H1`, and the runner starts no task

#### Scenario: A replay

- **WHEN** a new hub replays the full record
- **THEN** its models equal the models of the first hub, with the same IDs, and the executor runs no task

## MODIFIED Requirements

### Requirement: A task result applies the returned writes with the usual checks

The input `tasks/result` with `{ component, seq, result, path }` SHALL apply `newAssets` of `result` first. It SHALL then apply the own props and the writes `through` of `result` with the rules of the result of a pure handler: the prop map, the prop values, the rules of a write through a reference, and the checks of the store. The writes SHALL apply as the writes of one input. The entry SHALL become `idle`.

#### Scenario: A result with an image

- **WHEN** the task of `C` returns `{ image: H }`, the byte index holds `H`, and the runner sends the result
- **THEN** the field `image` of `C` holds `H`, `writes` of the part `update` has the `set-field` with the script `Generator`, and the entry of `C` is `idle` with `error` `null`

#### Scenario: A result that writes through a reference

- **WHEN** the result is `{ through: { target: { image: H } } }`, and `target` refers to a valid target
- **THEN** the field of the target holds `H`

#### Scenario: No changed to the own component

- **WHEN** the result of the task of `C` writes `image` of `C`, and the script of `C` has a handler of `changed` that maps `image`
- **THEN** the handler of `changed` of `C` does not run for that input

#### Scenario: Changed only to the targets

- **WHEN** a task result writes own props and writes `through` a reference
- **THEN** it sends `changed` only to the targets of its writes `through`, as "A task result sends changed to its targets" says
