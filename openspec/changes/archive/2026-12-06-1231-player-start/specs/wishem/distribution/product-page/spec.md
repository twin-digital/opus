## MODIFIED Requirements

### Requirement: The page shows the state of the link

The page SHALL show the text `Connecting` before the first `welcome`, no status text while the link is open, and `No link. The page tries again.` while the link is down. The exceptions are the texts of a fault and of a refused start (see "The page shows a fault and a refused start").

#### Scenario: The product process stops

- **WHEN** the product process stops while the page is open
- **THEN** the page shows `No link. The page tries again.` and keeps the last picture

## ADDED Requirements

### Requirement: The page shows a start control while the time is paused

While the link is open, the joined state has a part `time` with `running` `false`, and the part `update` holds no fault, the page SHALL show a cover over the views with one button. The text SHALL be `Start` when the part `time` has 0 ticks, and `Resume` when it has more. The page SHALL show no cover in each other case.

#### Scenario: The first start

- **WHEN** the end user opens the page of a build that waits for the player
- **THEN** the page shows the first picture and the button `Start`

#### Scenario: The game runs

- **WHEN** the part `time` has `running` `true`
- **THEN** the page shows no cover and no button

#### Scenario: A link with no part time

- **WHEN** the welcome message holds only the part `store`
- **THEN** the page shows no cover

#### Scenario: The link is down

- **WHEN** the link of a paused page goes down
- **THEN** the page shows no cover, and shows `No link. The page tries again.`

### Requirement: The start control starts the time

A click on the button, or Enter or Space while it has the focus, SHALL send `time/set-running` with `running` `true` through the input port of the page. The button SHALL be disabled until the result arrives. The cover SHALL go when the part `time` gets `running` `true`.

#### Scenario: A click

- **WHEN** the end user clicks `Start`
- **THEN** the input port sends one `time/set-running` with `running` `true`, the cover goes, and the picture changes with the ticks

#### Scenario: The keyboard

- **WHEN** the end user opens the page and presses Enter
- **THEN** the time starts

#### Scenario: A double click

- **WHEN** the end user clicks `Start` two times before the result arrives
- **THEN** the input port sends one input

### Requirement: The start control and the focus

The button SHALL get the focus when the cover shows. It SHALL be the first element in the order of the Tab key. The cover SHALL take each pointer event over the views. While the cover shows, the element of the views SHALL have the attribute `inert`, and the button SHALL stop the propagation of its key events, so no view gets a key event of the start. When the cover goes while the button has the focus, the focus SHALL move to the element of the views, which has `tabindex` `-1`.

#### Scenario: The focus at the start

- **WHEN** the page shows the cover
- **THEN** the button `Start` has the focus

#### Scenario: The focus after the start

- **WHEN** the end user presses Enter on `Start` and the time starts
- **THEN** the element of the views has the focus

#### Scenario: A key listener of a view

- **WHEN** a view has a `keydown` listener on `window`, the cover shows, and the end user presses Enter on `Start`
- **THEN** the time starts, and the listener does not get the key event

#### Scenario: Tab while the cover shows

- **WHEN** the cover shows and the end user presses Tab
- **THEN** the focus goes to no element of the views

#### Scenario: A click on the cover

- **WHEN** the end user clicks the cover outside the button
- **THEN** no view gets the click, and the time stays paused

### Requirement: The look of the start control

The cover and the button SHALL use the CSS of `page/index.html` with the system colours of the browser, so they follow the light and the dark theme of the system. The button SHALL be at least 44 by 44 CSS pixels and SHALL show a focus outline of at least 2 pixels for the keyboard. The cover, the button, and the status text SHALL have no violation of axe with the tags `wcag2a`, `wcag2aa`, `wcag21a`, and `wcag21aa`.

#### Scenario: Axe

- **WHEN** a test runs axe with those tags on the page of the sample product with the cover, in the light and the dark scheme
- **THEN** axe reports no violation

#### Scenario: A narrow window

- **WHEN** the window is 320 CSS pixels wide
- **THEN** the button is in view and has its full text

### Requirement: The page shows a fault and a refused start

While the part `update` holds a fault, the page SHALL show no cover and the status text `The game stopped because a script failed. See the terminal of run.mjs.`. When the hub refuses the start, the page SHALL show `The game did not start: <message>` with the first problem (or the reason), and SHALL enable the button again.

#### Scenario: A fault

- **WHEN** a handler of a script throws while the game runs
- **THEN** the page shows the status text of a fault and no cover

#### Scenario: A refused start

- **WHEN** the hub answers the start with a rejection with the problem `boom`
- **THEN** the page shows `The game did not start: boom`, and the button is enabled

### Requirement: The page after a reload and with two pages

A reload, a second page, and a page that opens later SHALL draw the state of the one hub of the run. When the last page closes, the time pauses (see the spec `wishem/distribution/product-process`), so the next page shows `Resume`. A reload has two orders of the link events, and each has a scenario.

#### Scenario: A reload, the old link closes first

- **WHEN** the time runs with one page, the count is more than 0, the end user reloads the page, and the old link closes before the new link opens
- **THEN** the time pauses, and the page shows the count of the hub, which is not 0, and the button `Resume`

#### Scenario: A reload, the new link opens first

- **WHEN** the time runs with one page and the new link of a reloaded page opens before the old link closes
- **THEN** the time does not pause, and the new page shows the running game and no cover

#### Scenario: Two pages

- **WHEN** the end user opens two pages before `Start` and starts the game in the first (a click or Enter)
- **THEN** the cover goes in the second page, and both pages show the same count

#### Scenario: A game over

- **WHEN** the scripts of a game set the state of a game over while the time runs
- **THEN** the page shows that state and no cover, and only a script of the game or a new start of `run.mjs` starts a new game

#### Scenario: A reload after a game over

- **WHEN** the end user reloads the page of a game over after the old link closed
- **THEN** the page shows the state of the game over and the button `Resume`, and no new game starts
