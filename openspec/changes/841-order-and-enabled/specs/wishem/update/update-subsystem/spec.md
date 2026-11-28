## MODIFIED Requirements

### Requirement: A native behavior acts on one component type

A native behavior SHALL have an ID, the ID of one component type, and a function `update`. `update` SHALL get the fields of one component and the tick, and SHALL return the new fields. The tick SHALL hold `ms`, the length of the tick from the payload of `time/advance`, and `ticks` and `now` of the part `time` after the tick. The update subsystem SHALL write each field of the result whose value differs from the current value. A field that the result does not hold SHALL keep its value.

#### Scenario: One behavior and three entities

- **WHEN** a behavior for `Counter` adds 1 to `count`, the store holds two entities with a `Counter` component and one entity with no `Counter` component, and the hub applies one tick
- **THEN** each `count` is 1 more, and the entity with no `Counter` component does not change

#### Scenario: The tick

- **WHEN** a behavior writes `ticks`, `now`, and `ms` of its tick into three number fields, and the hub applies two ticks of 50 milliseconds
- **THEN** the fields hold `2`, `100`, and `50`

### Requirement: The behaviors run in the order of the list

At each tick, the update subsystem SHALL run the behaviors in the order of the list. For each behavior, it SHALL run the behavior for each component of the component type of the behavior, in the order of the entities in the store, and for one entity in the order of its components. Each behavior SHALL get the fields after the writes of the behaviors that ran before it in the same tick.

#### Scenario: Two behaviors on one field

- **WHEN** the list holds a behavior that doubles `count` and then a behavior that adds 1 to `count`, the count is `3`, and the hub applies one tick
- **THEN** the count is `7`

#### Scenario: The same behaviors in the other order

- **WHEN** the list holds the behavior that adds 1 first and the behavior that doubles second, the count is `3`, and the hub applies one tick
- **THEN** the count is `8`

#### Scenario: The order of the components

- **WHEN** the first entity has the `Counter` components `a` and then `b`, the second entity has the `Counter` component `c`, and the hub applies one tick
- **THEN** `update` of the behavior for `Counter` gets the fields of `a`, then of `b`, and then of `c`

### Requirement: A fault of a behavior refuses the tick

When a behavior throws an error, or when the store refuses a value that a behavior returns, the update subsystem SHALL refuse the tick. The hub SHALL then refuse the input with the reason `invalid`, and each problem SHALL name the ID of the behavior, the ID of the entity, and the ID of the component. No part SHALL change. When the joined state has no part `time`, the update subsystem SHALL refuse the tick.

#### Scenario: A behavior throws

- **WHEN** a behavior with the ID `boom` throws an error, and an input subsystem sends one tick
- **THEN** the result is `invalid`, a problem names `boom`, the entity, and the component, and the parts `time` and `store` do not change

#### Scenario: A value of the wrong type

- **WHEN** a behavior writes the text `"x"` into a field of the type `number`, and an input subsystem sends one tick
- **THEN** the result is `invalid`, a problem names the behavior, the entity, the component, and the field, and the part `store` does not change

#### Scenario: No part time

- **WHEN** a hub has the update subsystem and no time subsystem, and an input subsystem sends `time/advance`
- **THEN** the result is `invalid`, and a problem names the part `time`

## ADDED Requirements

### Requirement: A native behavior runs for each enabled component of its type

The update subsystem SHALL run a behavior one time for each component of its component type, also for two components of that type in one entity, and SHALL write each changed field with a `set-field` input for the ID of that component. It SHALL NOT run a behavior for a component that has `enabled: false`, or for a component of an entity that has `enabled: false`.

#### Scenario: Two components of one type in one entity

- **WHEN** a behavior for `Counter` adds 1 to `count`, one entity has two `Counter` components with the counts `0` and `10`, and the hub applies one tick
- **THEN** the counts are `1` and `11`

#### Scenario: A disabled component

- **WHEN** a behavior for `Counter` adds 1 to `count`, an entity has two `Counter` components with the counts `0` and `10`, the second component has `enabled: false`, and the hub applies one tick
- **THEN** the counts are `1` and `10`

#### Scenario: A disabled entity

- **WHEN** a behavior for `Counter` adds 1 to `count`, the entity of a `Counter` component with the count `5` has `enabled: false`, and the hub applies one tick
- **THEN** the count stays `5`, and the part of the store is the same object as before

#### Scenario: An entity that is enabled again

- **WHEN** the entity of a `Counter` component with the count `5` has `enabled: false` for two ticks, and then an input sets `enabled` to `true`, and the hub applies one tick
- **THEN** the count is `6`
