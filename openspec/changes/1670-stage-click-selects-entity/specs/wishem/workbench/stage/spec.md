## ADDED Requirements

### Requirement: Alt+click on the stage selects the entity of a view

A press of the primary button with Alt held on a view of the picture SHALL select the entity of that view: the nearest element that the renderer marks with an entity ID gives the entity. For a held entity, this is the held entity. The selection SHALL follow `wishem/workbench/product-panel`, "A selection from the stage selects the entity in the product panel". Alt+click SHALL select in each run state that shows a picture.

#### Scenario: Alt+click on the coin

- **WHEN** the product runs, and a person holds Alt and clicks the coin on the stage
- **THEN** the entity list marks the coin with `aria-current`, and the inspector shows the coin

#### Scenario: Alt+click on a button of a view

- **WHEN** the product runs, and a person holds Alt and clicks the button `Jump` of the view of the player
- **THEN** the entity list marks the player, and the inspector shows the player

#### Scenario: Alt+click while play is paused

- **WHEN** `play` is paused, and a person holds Alt and clicks the coin
- **THEN** the entity list marks the coin

#### Scenario: Alt+click on the error box of a view

- **WHEN** the view of the coin threw and the stage shows its error box, and a person holds Alt and clicks the error box
- **THEN** the entity list marks the coin

### Requirement: Alt+click is not an input of the game

The press of an Alt+click inside the picture SHALL reach no listener of a view: no `pointerdown`, `mousedown`, `pointerup`, `mouseup`, `click`, or `dblclick`. The stage SHALL send no event of a view for it. The press SHALL NOT move the focus and SHALL NOT start a text selection: the focus rule of "A click on the stage gives the keys to the game with no input map" SHALL NOT apply to it. Alt+click on a place of the picture that no view covers SHALL change no selection and SHALL send nothing.

#### Scenario: Alt+click on the button Jump

- **WHEN** the product runs with the count of jumps at 0, and a person holds Alt and clicks the button `Jump`
- **THEN** the record of `play` holds no `update/send` for the press, and the count of jumps stays 0

#### Scenario: The focus after Alt+click

- **WHEN** the wish box has the focus, and a person holds Alt and clicks the coin
- **THEN** the wish box keeps the focus

#### Scenario: Alt+click on a free place

- **WHEN** the coin is selected, and a person holds Alt and clicks a place of the stage that no view covers
- **THEN** the coin stays selected, and the focus does not move

### Requirement: A click with no key selects nothing on the stage

A click with no key on the stage SHALL keep its behavior of the requirements of this specification, in each run state, also while `play` is paused. It SHALL change no selection.

#### Scenario: A click on the button Jump

- **WHEN** the coin is selected, the product runs, and a person clicks the button `Jump` with no key
- **THEN** the view sends its event, the count of jumps grows by one, and the coin stays selected

#### Scenario: A click on the button Jump while play is paused

- **WHEN** `play` is paused, and a person clicks the button `Jump` with no key
- **THEN** the view sends its event, and the selection does not change

### Requirement: The stage outlines the views of the selected entity

While an entity of the product is selected in the product panel and `Selection outline` is on, the stage SHALL show one outline around the picture of each component of that entity that the stage draws. The outline SHALL follow the picture when it moves or changes size, and SHALL go when the selection goes. A selection from the entity list and a selection from the stage SHALL give the same outline. An entity of the workbench model SHALL get no outline.

#### Scenario: A selection in the entity list

- **WHEN** the product runs, and a person selects the player in the entity list
- **THEN** the stage shows an outline around the view of the player

#### Scenario: Two views of one entity

- **WHEN** the player has two components with a view each, and the player is selected
- **THEN** the stage shows two outlines, one around each view

#### Scenario: No selection

- **WHEN** a person selects an asset in the product panel
- **THEN** the stage shows no outline

#### Scenario: A view that moves

- **WHEN** the coin is selected, and a script changes the `x` of its `Position`
- **THEN** the outline is around the coin at its new place

### Requirement: The outline does not change the picture

The outline SHALL NOT change the layout, the size, or the scale of the picture, and SHALL NOT take a press of the pointer. A view SHALL get the same place and the same size with the outline and with no outline.

#### Scenario: The same layout with the outline

- **WHEN** the coin is placed at 200, 120 and the stage shows its outline
- **THEN** the box of the coin, the size of the picture, and the scale of the picture are the same as with no outline

#### Scenario: A click through the outline

- **WHEN** the player is selected, and a person clicks the button `Jump` with no key at a place of its outline
- **THEN** the view gets the click and sends its event

### Requirement: The toggle Selection outline

The run area SHALL have the toggle button `Selection outline`, pressed by default, and the hint `Alt+click selects an entity.`. While the toggle is not pressed, the stage SHALL show no outline, and Alt+click SHALL still select. The state of the toggle SHALL be in the layout record of `wishem/workbench/page-layout`.

#### Scenario: The outline off

- **WHEN** a person presses `Selection outline` so that it is not pressed, and holds Alt and clicks the coin
- **THEN** the entity list marks the coin, and the stage shows no outline

#### Scenario: The outline on again

- **WHEN** the coin is selected with the outline off, and the person presses `Selection outline` again
- **THEN** the stage shows the outline around the coin
