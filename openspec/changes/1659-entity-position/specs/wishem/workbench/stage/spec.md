## ADDED Requirements

### Requirement: The stage places an entity that has a position

The stage SHALL draw the box of each entity with a `Position` in the coordinate space of the picture. A placed view SHALL count for the size of the picture in "The stage keeps the full game reachable". In a scaled picture, a pointer position that a view reads SHALL be in game pixels.

#### Scenario: Two placed entities on the stage

- **WHEN** two entities have a `Position`, at 200, 120 and at 210, 130, and each has a view of 80 by 80 px with no `position` style
- **THEN** each view is at its position from the top left corner of the picture, and the view of the second entity is on top

#### Scenario: A placed entity and an entity in the flow

- **WHEN** one entity has a `Position` and one entity has none
- **THEN** the entity with no `Position` draws in the flow at the top left corner of the picture, and the placed entity is at its position

#### Scenario: A placed entity past the width of the stage

- **WHEN** an entity with a `Position` has a view whose right edge is past the free width of the stage
- **THEN** the stage scales the picture down, and a click at a game position of the view reads that position in game pixels, within 2 px
