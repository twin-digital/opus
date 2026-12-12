## ADDED Requirements

### Requirement: The renderer places an entity that has a position

A `Position` component is a component whose type has the ID `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159`. The label of the type does not matter. When a top-level entity has an enabled `Position` component and the model has the definition of the type, the renderer SHALL draw the views of the entity in one box at `x`, `y` px from the top left corner of the containing block. A value that is not a finite number SHALL count as 0. The view SHALL NOT need a `position` style.

#### Scenario: A coin at 200, 120

- **WHEN** an entity has an enabled `Position` component with `x` 200 and `y` 120, and a `Coin` component with a view that has no `position` style
- **THEN** the view of the coin is at 200, 120 from the top left corner of the containing block

#### Scenario: A script moves the entity

- **WHEN** the value of `x` changes from 200 to 210 in the part `store`
- **THEN** the view of the entity is at 210, 120 at the next draw

#### Scenario: A value that is not a number

- **WHEN** a `Position` component has no value for `y`
- **THEN** the view of the entity is at `x`, 0

#### Scenario: A disabled position

- **WHEN** the `Position` component of an entity is disabled
- **THEN** the views of the entity draw in the flow

### Requirement: The order of the entities is the paint order of the placed entities

The renderer SHALL draw the placed entities in the order of the entities of the model. Where two placed entities overlap, the later entity SHALL be on top.

#### Scenario: Two placed entities that overlap

- **WHEN** two entities with a `Position` overlap, and the second entity of the list has the larger index
- **THEN** the view of the second entity is on top

### Requirement: An entity with no position draws in the flow

The views of an entity with no enabled `Position` component SHALL draw in the normal flow, as before. A model with no definition of the `Position` type SHALL draw as before.

#### Scenario: An entity with no position

- **WHEN** an entity has a `Coin` component and no `Position` component
- **THEN** the view of the coin draws in the flow, with no box of a position around it

#### Scenario: An older project

- **WHEN** the model has no definition with the ID `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159`
- **THEN** the picture is the same as before this change

### Requirement: A held entity ignores its position

An entity that a holder holds through a `reference` field or a `reference-list` field SHALL draw in the picture of its holder, with no box of a position, also when it has an enabled `Position` component.

#### Scenario: A held coin with a position

- **WHEN** a board holds a coin through a `reference` field, and the coin has a `Position` with `x` 200
- **THEN** the view of the coin draws in the picture of the board, in the flow of the board
