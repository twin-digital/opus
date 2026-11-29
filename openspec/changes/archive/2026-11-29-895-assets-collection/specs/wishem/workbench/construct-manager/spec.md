# Spec Delta

## ADDED Requirements

### Requirement: The construct manager sends each change of the assets

When the definitions of the two product models are equal, and the assets that the two models both hold have the same order and the same list of component IDs and component types in the same order, the construct manager SHALL send one `store/add-asset` for each added asset, with its position, one `store/remove-asset` for each removed asset, and `store/set-field` and `store/clear-field` for each changed value of a component of an asset. The live values of the entities SHALL stay.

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

## MODIFIED Requirements

### Requirement: A change that cannot keep the live values replaces the model

When a change of the product model changes the definitions, the order of the entities or of the assets that the two models both hold, or the IDs, the component types, or the order of the components of such an entity or asset, the construct manager SHALL send one `store/replace-model` with the new model to each running product construct. This SHALL also be true when the same change adds or removes an entity or an asset.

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

#### Scenario: A new order of the assets

- **WHEN** a construct runs with two assets, and a person changes the order of the two assets in the `state.json` of the product folder
- **THEN** the construct gets one `store/replace-model` with the product model

#### Scenario: A new component of an asset

- **WHEN** a construct runs, and a person adds a component to an asset in the `state.json` of the product folder
- **THEN** the construct gets one `store/replace-model` with the product model

#### Scenario: An added asset with the component ID of a removed entity

- **WHEN** one change removes an entity and adds an asset whose component has the ID of a component of that entity
- **THEN** the construct gets one `store/replace-model` with the product model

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
