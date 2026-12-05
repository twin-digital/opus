# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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

The construct manager SHALL send a change in an order in which a store that holds the earlier model accepts each input, and the model is correct after each input. The first `store/replace-definitions` SHALL come before each addition. When a component of the earlier model has a type that the new list does not hold, the first `store/replace-definitions` SHALL keep each type that the new list does not hold, the removals of the components SHALL come before the last one, and a last `store/replace-definitions` SHALL remove those types. Else the change SHALL have one `store/replace-definitions`.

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
