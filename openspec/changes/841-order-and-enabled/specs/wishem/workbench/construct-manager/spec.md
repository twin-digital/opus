## MODIFIED Requirements

### Requirement: The construct manager sends each change of the product model

After each input that makes the part `product` a different object, the construct manager SHALL send the change to each running product construct, with the source `construct-manager`. For a changed, added, or removed value, it SHALL send one `store/set-field` or `store/clear-field`, and each other value SHALL keep its live value. Each other change SHALL go as "The construct manager sends an added or removed entity" and "A change that cannot keep the live values replaces the model" give.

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

- **WHEN** a construct runs, and a person removes the `Color` component of the sample entity in the `state.json` of the product folder
- **THEN** the construct gets one `store/replace-model` with the product model

#### Scenario: A change of a definition

- **WHEN** a construct runs, and the label of a component type of the product model changes
- **THEN** the construct gets one `store/replace-model` with the product model, and its entities are the entities of the product model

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

### Requirement: The construct manager sends an added or removed entity

When the definitions of the two product models are equal, and the entities that the two models both hold have the same order and the same list of component IDs and component types in the same order, the construct manager SHALL send one `store/add-entity` for each added entity, with its position in the new model, and one `store/remove-entity` for each removed entity. The entities that the two models both hold SHALL keep their live values, except the values that the change changes.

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

When a change of the product model changes the definitions, the order of the entities that the two models both hold, or the IDs, the component types, or the order of the components of such an entity, the construct manager SHALL send one `store/replace-model` with the new model to each running product construct. This SHALL also be true when the same change adds or removes an entity.

#### Scenario: A new order of the entities

- **WHEN** a construct runs with two entities, and a person changes the order of the two entities in the `state.json` of the product folder
- **THEN** the construct gets one `store/replace-model` with the product model

#### Scenario: A new order of the components

- **WHEN** a construct runs, and a person changes the order of the `Counter` component and the `Color` component of the sample entity in the `state.json` of the product folder
- **THEN** the construct gets one `store/replace-model` with the product model

#### Scenario: A second component of one type

- **WHEN** a construct runs, and a person adds a second `Color` component to the sample entity in the `state.json` of the product folder
- **THEN** the construct gets one `store/replace-model` with the product model, and its store holds the two `Color` components

#### Scenario: An added entity and a change of a definition

- **WHEN** a construct runs, and one change of the product model adds an entity and changes the label of a component type
- **THEN** the construct gets one `store/replace-model` with the product model

## ADDED Requirements

### Requirement: The construct manager sends each change of a flag enabled

For a changed flag `enabled` of an entity or of a component, the construct manager SHALL send one `store/set-entity-enabled` or `store/set-component-enabled` to each running product construct, with the source `construct-manager`. Each other flag and each value SHALL keep its live value. A field input SHALL hold the ID of its component.

#### Scenario: A disabled component

- **WHEN** a construct of the sample product is paused with a count of `25`, and an input subsystem sends `product/set-component-enabled` with the ID of the `Counter` component and `false` in the workbench
- **THEN** the construct gets one `store/set-component-enabled` with the source `construct-manager` and no `store/replace-model`, and its store still holds the count `25`

#### Scenario: A hand edit of the flag of an entity

- **WHEN** a construct of the sample product runs, and a person changes `enabled` of the sample entity to `false` in the `state.json` of the product folder
- **THEN** the construct gets one `store/set-entity-enabled` with `false`, and its count stops at its live value

#### Scenario: A rewind of the workbench after a change of a flag

- **WHEN** an input set `enabled` of a component to `false`, and `hub/rewind` of the workbench returns the part `product` to the state before that input
- **THEN** the construct gets one `store/set-component-enabled` with `true`
