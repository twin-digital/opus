# Spec Delta

## REMOVED Requirements

### Requirement: The stage keeps the full game reachable

**Reason**: Split into "The stage scales the picture to its room" and "The stage scrolls with the keyboard", so that each requirement states one behavior.

**Migration**: Each scenario moves to one of the two requirements.

## ADDED Requirements

### Requirement: The stage scales the picture to its room

The stage SHALL scale the picture by `max(0.5, min(1, free width / picture width, free height / picture height))`, never above its natural size. The free width SHALL be the width of the run area. The layout and the scroll of the stage SHALL use the scaled size. The stage SHALL scroll in both directions when the scaled picture is larger than the stage. The stage SHALL take the height of the picture up to the free room of the run area, with a minimum of 212 px, and SHALL end above the dock.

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

#### Scenario: A wider run area

- **WHEN** the window is 1500 by 950 px, a product view on the stage is 960 px wide and 480 px high, and the person moves the handle `Panel width` 300 px to the left
- **THEN** the stage shows the view at a larger factor than before, and at most at the factor 1

#### Scenario: A large game in a large window

- **WHEN** the window is 1920 by 1080 px, the dock is folded, the person selects `Larger stage`, and a product view on the stage is 1280 px wide and 720 px high
- **THEN** the stage shows the view at the factor 1, and the stage does not scroll

### Requirement: The stage scrolls with the keyboard

When the scaled picture is larger than the stage and holds no focusable element, the stage SHALL be a stop of the keyboard (`tabindex` 0) with the name `Stage`, so that the arrow keys scroll it. The stage SHALL NOT take a key from the picture: a key that a view of the product handles SHALL reach that view and SHALL NOT scroll the stage. A key of an input map SHALL NOT scroll the stage. Each other key (for example PageUp, PageDown) SHALL scroll it.

#### Scenario: A game with no focusable element

- **WHEN** a product view on the stage is larger than the stage at the factor 0.5 and holds no focusable element
- **THEN** the stage has `tabindex` 0, and the arrow keys scroll the stage when it has the focus

#### Scenario: A key of the game

- **WHEN** a view on the stage has the focus and handles the key `ArrowDown`, and the stage is scrolled
- **THEN** the view gets the key and the scroll position of the stage does not change

#### Scenario: A key of an input map

- **WHEN** the scaled picture overflows the stage, the input map holds the arrow keys, and the stage has the focus
- **THEN** ArrowDown sends the value and does not scroll the stage, and PageDown scrolls it
