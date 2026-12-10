# Spec Delta

## ADDED Requirements

### Requirement: A click on the stage gives the keys to the game with no input map

With no input map, a click on a free place of the stage (not a control of a view) SHALL move the focus to an element of the picture that takes the focus: the one that had the focus last, or else the first one in document order. A click on a control of a view SHALL keep its behavior. The stage SHALL add no key rule of its own in this mode. Run SHALL NOT move the focus. A press on a free place SHALL NOT start a text selection or a drag.

#### Scenario: A click on a free place of product A

- **WHEN** product A runs on the stage, a person clicks a place of the stage that is not the button of the view, and presses the right arrow key
- **THEN** the button of the view has the focus, and the value of the game changes as after a click on the button

#### Scenario: The element that had the focus last

- **WHEN** the button `Jump` of the view of product A had the focus, the person clicks the wish box, and then clicks a free place of the stage
- **THEN** the button `Jump` has the focus again, and not the first button `Move`

#### Scenario: A click on a control of a view

- **WHEN** a person clicks a button of a view on the stage
- **THEN** the view gets the click and sends its event, and the button has the focus

#### Scenario: A key that the game uses

- **WHEN** the button of the view of product A has the focus, its key handler prevents the default of the arrow keys, and the person presses ArrowDown
- **THEN** the page and the stage do not scroll

#### Scenario: Run does not move the focus

- **WHEN** a person presses Run
- **THEN** the element that had the focus before Run has the focus after Run

#### Scenario: Tab with no input map

- **WHEN** product A runs, and a person presses Tab from the element before the stage
- **THEN** the button of the view has the focus, the next Tab moves the focus out of the stage, and no element keeps the focus in a loop

### Requirement: The stage tells when no part of the game takes the keys

With no input map and no element of the picture that takes the focus, a click on the stage SHALL give the focus to the stage frame, and the stage SHALL show the note `No part of the game takes the keys. An input map gives the keys to the game.` below the picture. The note SHALL stay until the picture holds an element that takes the focus or the stage draws no picture.

#### Scenario: A click on product B

- **WHEN** product B runs on the stage, and a person clicks the stage
- **THEN** the stage frame has the focus, and the note shows below the picture

#### Scenario: Product B before a click

- **WHEN** product B runs on the stage, and no person clicked the stage
- **THEN** the stage shows no note

### Requirement: The stage shows the focus look while the focus is in it

The stage SHALL show the focus look of a text control while the focus is on the stage frame or on an element of the picture, with an input map and with none. The look SHALL leave when the focus leaves the stage.

#### Scenario: The look follows the focus

- **WHEN** product A runs, a person clicks a free place of the stage, and then clicks the wish box
- **THEN** the stage shows the focus look after the first click, and shows no focus look after the second click

## MODIFIED Requirements

### Requirement: A product with no input map works as before

With no input map, the stage SHALL NOT read the keys: a view that reads the keys itself SHALL get them, and the stage SHALL send no event for a key. The stage frame SHALL have `tabIndex` `0` only when its picture overflows and holds no element that takes the focus. The stage frame SHALL have `tabIndex` `-1` when its picture holds no element that takes the focus and does not overflow, and no `tabIndex` when its picture holds one.

#### Scenario: The sample product

- **WHEN** the sample product, which has no input map, runs on the stage
- **THEN** the stage frame has no `tabIndex` of `0` unless its picture overflows, and the stage sends no event for a key

#### Scenario: A picture with a focusable element

- **WHEN** a product with no input map runs, and its picture holds a button
- **THEN** the stage frame has no `tabIndex`, and Tab does not stop on the stage frame
