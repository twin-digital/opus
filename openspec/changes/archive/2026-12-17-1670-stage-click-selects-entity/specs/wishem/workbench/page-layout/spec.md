## ADDED Requirements

### Requirement: The page keeps the state of Selection outline

The page SHALL keep the state of `Selection outline` in the layout record of "The page keeps its layout", in the field `hideOutline`, and SHALL read it at the load. A record with no such field, or a field that is not a boolean, SHALL give the outline on.

#### Scenario: The outline off over a reload

- **WHEN** the person presses `Selection outline` so that it is not pressed, and reloads the page
- **THEN** `Selection outline` is not pressed, and after the person selects the coin, the stage shows no outline

#### Scenario: A record with no field for the outline

- **WHEN** the record holds `{"version":1,"dockFolded":false,"largerStage":false}`, and the person opens the page
- **THEN** `Selection outline` is pressed
