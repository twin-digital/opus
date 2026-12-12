## ADDED Requirements

### Requirement: The page of a build places an entity that has a position

The element of the views of the page SHALL be the containing block of the box of each placed entity. The top left corner of that element SHALL be the origin. The page SHALL show each placed view at the same offset from the origin as the stage shows it.

#### Scenario: The same picture as the stage

- **WHEN** a build draws an entity with a `Position` at 200, 120, and a script adds 1 to `x` at each tick
- **THEN** the view of the entity is at 200 plus the ticks, 120 from the top left corner of the element of the views, and it moves while the time runs

#### Scenario: A build with no position

- **WHEN** a build has no entity with a `Position`
- **THEN** the page draws the views in the flow, as before
