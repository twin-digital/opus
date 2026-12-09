## ADDED Requirements

### Requirement: The stage takes the keys of the input maps while it has the focus

The stage SHALL read the input maps from the files `views/<Name>.input.json` of the part `product-code`, and run the player input subsystem on the stage frame while it draws the product. The stage frame SHALL take the focus with a click and with the Tab key when the product has an input map. The subsystem SHALL send each `update/send` through the input port of the stage. A change of an input map SHALL apply with no reload of the page.

#### Scenario: A held key on the stage

- **WHEN** the fixture `input-map` runs on the stage, the time is paused, the stage has the focus, the right key is held, and 18 inputs `time/advance` of 50 ms come
- **THEN** the field `x` grows by 63

#### Scenario: The wish box

- **WHEN** the designer types text that holds the keys of the input map into the wish box
- **THEN** the stage sends no event

#### Scenario: A new input map while the product runs

- **WHEN** the agent writes a new input map while the stage shows the product
- **THEN** the stage uses the new keys with no reload of the page

### Requirement: The stage shows an input map that is not correct

When an input map of the part `product-code` is not correct, the stage SHALL NOT use it, and SHALL show the note `The input map <Name> is not correct: <first problem>` below the picture. The other input maps SHALL work.

#### Scenario: A wrong key name

- **WHEN** a person edits `Runner.input.json` and puts the key `Tab` into it
- **THEN** the stage shows the note, and the keys of `Runner` send nothing

### Requirement: A product with no input map works as before

With no input map, the stage SHALL NOT change the focus behavior of the stage frame, and a view that reads the keys itself SHALL work as before.

#### Scenario: The sample product

- **WHEN** the sample product, which has no input map, runs on the stage
- **THEN** the stage frame has no `tabIndex` unless its picture overflows, and the stage sends no event for a key

## MODIFIED Requirements

### Requirement: The stage keeps the full game reachable

The stage SHALL scale the picture down by the factor `max(0.5, min(1, free width / picture width, free height / picture height))`. The stage SHALL NOT scale a picture up. The layout and the scroll of the stage SHALL use the scaled size. The stage SHALL scroll in both directions when the scaled picture is larger than the stage. The stage SHALL take the height of the picture up to the free room of the run area, and SHALL NOT grow past it. The stage SHALL keep a minimum height of 212 px, and SHALL end above the wish dock. When the scaled picture is larger than the stage and holds no focusable element, the stage SHALL be a stop of the keyboard (`tabindex` 0) with the name `Stage`, so that the arrow keys scroll it. The wish dock SHALL keep its maximum height `--dock-max-height`, and its conversation SHALL scroll inside the dock. The stage SHALL NOT take a key from the picture: a key that a view of the product handles reaches that view and does not scroll the stage. A key of an input map does not scroll the stage. Each other key (for example PageUp, PageDown, Home, End) scrolls it.

#### Scenario: A game that is wider than the stage

- **WHEN** the window is 1500 by 950 px, and a product view on the stage is 960 px wide and 480 px high
- **THEN** the full view is in the stage, and the stage does not scroll

#### Scenario: A pointer position in a scaled view

- **WHEN** the stage shows a view at a factor less than 1, and a person clicks a point of the view where no child element is
- **THEN** `offsetX` and `offsetY` of the event give that point in the pixels of the view

#### Scenario: A game that is taller than the stage after long replies

- **WHEN** the window is 1500 by 850 px, the wish dock holds three long replies, and a product view on the stage is 900 px wide and 480 px high
- **THEN** the region `Wishes` is at most 416 px high, the stage is at least 212 px high and ends above the dock, the stage shows the view at the factor 0.5, and the stage scrolls until the bottom and the right edge of the view are in the stage

#### Scenario: A short game

- **WHEN** the window is 1500 by 950 px, and a product view on the stage is 150 px high
- **THEN** the stage shows the view at the factor 1, the stage is as high as the view and its padding and border, and the free room below the stage stays free

#### Scenario: A game with no focusable element

- **WHEN** a product view on the stage is larger than the stage at the factor 0.5 and holds no focusable element
- **THEN** the stage has `tabindex` 0, and the arrow keys scroll the stage when it has the focus

#### Scenario: A key of the game

- **WHEN** a view on the stage has the focus and handles the key `ArrowDown`, and the stage is scrolled
- **THEN** the view gets the key and the scroll position of the stage does not change

#### Scenario: A key of an input map

- **WHEN** the scaled picture overflows the stage, the input map holds the arrow keys, and the stage has the focus
- **THEN** ArrowDown sends the value and does not scroll the stage, and PageDown scrolls it
