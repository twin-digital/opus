## ADDED Requirements

### Requirement: The tool query gives the name of each entity

Each entity in the result of `query` SHALL have `name`, the name of the entity by the rule of the requirement "The name field of an asset" of `wishem/core/store`, when the entity has a name. The key SHALL come after `id`. An entity with no name SHALL NOT have the key `name`. The argument `componentType` SHALL NOT change the name.

#### Scenario: An entity with a name

- **WHEN** the target holds the entity `coin` whose `Name` component holds `Gold coin`, and a client calls `query`
- **THEN** the entity `coin` in the result has `name: "Gold coin"`

#### Scenario: An entity with no name

- **WHEN** the target holds an entity with only a `Coin` component, and a client calls `query`
- **THEN** that entity in the result has no key `name`

#### Scenario: A filter that hides the Name component

- **WHEN** the entity `coin` has a `Coin` component and a `Name` component that holds `Gold coin`, and a client calls `query` with `componentType` set to the ID of `Coin`
- **THEN** the entity `coin` in the result has only its `Coin` component and `name: "Gold coin"`

### Requirement: The tool setEntityName names an entity

The tool `setEntityName` SHALL take `entity` and `name`, and SHALL send one `set-entity-name` input to its target with new IDs for a component type, a field, and a component. An accepted input SHALL give `{ ok: true, seq }`. A refused input SHALL give the error result with the problem of the store.

#### Scenario: A name for an entity with no Name field

- **WHEN** the target has no type `Name`, and a client calls `setEntityName` for the entity `coin` with the name `Gold coin`
- **THEN** the hub applies one `set-entity-name` input, the target has a type `Name`, and `query` gives `name: "Gold coin"` for `coin`

#### Scenario: An empty name

- **WHEN** the entity `coin` has the name `Gold coin`, and a client calls `setEntityName` for `coin` with the name ``
- **THEN** the hub applies one `set-entity-name` input, and `query` gives no key `name` for `coin`

#### Scenario: An entity that does not exist

- **WHEN** a client calls `setEntityName` with an ID that no entity of the target has
- **THEN** the result is an error result with the problem `No entity has the ID "<ID>"`, and the record holds no new input

### Requirement: The guide names setEntityName

The topic `model-contract` of the guide SHALL say that the name of an entity or of an asset is its `Name` field, and that `setEntityName` gives a name to an entity in one call. The topic `script-api` SHALL name `setEntityName` with the events that it causes.

#### Scenario: The topics

- **WHEN** a client reads the topics `model-contract` and `script-api`
- **THEN** each text holds `setEntityName`
