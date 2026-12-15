# wishem/distribution/product-page Specification

## Purpose

Defines the page of a product build: static files that a web browser gets from the product process, and that draw the React views of the product from the hub of the product process through the link.

## Requirements

### Requirement: The page is static files

The page of a product build SHALL be static files in `page/`: one `index.html` and the files that it loads. The page SHALL need no development server and no server of the workbench. It SHALL hold no hub.

#### Scenario: The files of the page

- **WHEN** a person lists `page/` of a build of the sample product
- **THEN** it holds `index.html` and JavaScript files, and no TypeScript file and no source map of a package of the workbench

### Requirement: The page draws the product through the link

The page SHALL open one link at `/link` of its own address, with one output subsystem and one input subsystem. It SHALL draw the part `store` with the React renderer and the React views of the product, and give the views the input port. After a loss of the link, it SHALL keep the last picture and open the link again.

#### Scenario: The first picture

- **WHEN** the end user opens the page of a running build of the sample product that started with `--paused`
- **THEN** the page shows the color box with the name `Color #1d4ed8` and the text `Count 0`

#### Scenario: One tick

- **WHEN** a client of the link sends `time/advance` of 500
- **THEN** the page shows `Color #b91c1c` and `Count 1`

#### Scenario: The product process starts again

- **WHEN** the product process stops and starts again on the same port
- **THEN** the page opens the link again with no reload and shows the picture of the new start

### Requirement: The page shows the state of the link

The page SHALL show the text `Connecting` before the first `welcome`, no status text while the link is open, and `No link. The page tries again.` while the link is down. The exceptions are the texts of a fault and of a refused start (see "The page shows a fault and a refused start").

#### Scenario: The product process stops

- **WHEN** the product process stops while the page is open
- **THEN** the page shows `No link. The page tries again.` and keeps the last picture

### Requirement: A view of the product page sends a custom event to the construct

The page of a product build SHALL give its renderer the input port of its link. `wishem.send(name)` of a view SHALL send `update/send` with the component of the view and the name through that port, and the construct process SHALL run the handler of that name. The outcome SHALL be the result of the hub of the construct process.

#### Scenario: A button of a product view

- **WHEN** a view of a product build calls `wishem.send('generate')`, and the script of its component type has the handler `generate` that writes a field
- **THEN** the construct process applies `update/send` with the source of the input subsystem of the page, and the page draws the new value of the field

#### Scenario: A fault holds the construct

- **WHEN** the construct process holds a fault of a script, and a view calls `wishem.send('generate')`
- **THEN** the outcome is a rejection with the reason `invalid` and the problem `A fault of the script <name> holds the construct.`

### Requirement: The product page draws images

The page of a product build SHALL draw the image of the asset of each `Sprite` component with the React views of the product, from the bytes that the product process serves.

#### Scenario: An image of the build

- **WHEN** a person builds a product whose `Sprite` component names an asset with the 2 by 2 image `RING`, runs the build, and opens the page
- **THEN** the page shows an `img` element with the natural size 2 by 2

#### Scenario: The product process starts again

- **WHEN** the product process stops and starts again on the same port
- **THEN** the page shows the image with no reload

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

While the part `update` holds a fault, the page SHALL show no cover and the status text `The game stopped because a script failed. See the terminal of run.mjs.`. When the page URL has the query parameter `log`, the fault text SHALL be `The game stopped because a script failed. See the log: <value of log>`. When the hub refuses the start, the page SHALL show `The game did not start: <message>` with the first problem (or the reason), and SHALL enable the button again.

#### Scenario: A fault

- **WHEN** a handler of a script throws while the game runs
- **THEN** the page shows the status text of a fault and no cover

#### Scenario: A fault in the game window

- **WHEN** a handler of a script throws while the page runs at `/?log=C%3A%5CUsers%5Cana%5Cgame.log`
- **THEN** the page shows `The game stopped because a script failed. See the log: C:\Users\ana\game.log` and no cover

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

### Requirement: A view of a product build sends the values of a custom event

`wishem.send(name, values)` of a view on the page of a product build SHALL send `update/send` with the values through the input port of the link of the page.

#### Scenario: A direction in a build

- **WHEN** a view on the page of a product build calls `wishem.send('move', { x: 1, y: 0 })`
- **THEN** the page sends one `update/send` with the component of the view, the name `move`, and the values `{ x: 1, y: 0 }` through its link

### Requirement: The page of a build takes the keys of the input maps after Start

The page of a product build SHALL run the player input subsystem on the element of the views with the input maps of its bundle, and send each `update/send` through the input port of its link. The element of the views SHALL get the focus after `Start`, so the keys work with no click. While the cover shows, the page SHALL take no key of an input map.

#### Scenario: The keys after Start

- **WHEN** the end user presses Enter on `Start` of the fixture `input-map`, and then holds the right key
- **THEN** the record of the construct holds an `update/send` with `moveX` `1`, and the field `x` grows

#### Scenario: A pause

- **WHEN** the end user holds the right key, and the time pauses
- **THEN** the cover shows, the `Start` button gets the focus, and the record gets one `update/send` with the released values

### Requirement: The page of a build gives the same fields as the stage

For the same steps of keys and ticks, the page of a build and the stage SHALL give the same fields. The field `x` depends on the real time of the page and is not compared.

#### Scenario: The same steps

- **WHEN** the steps "press the sword key, release it, press it, release it, hold the up key and the right key, release the up key" run on the stage and on the page of a build of the fixture `input-map`
- **THEN** `swings` is `2`, `sword` is `false`, `moveX` is `1`, and `moveY` is `0` on each of the two

### Requirement: A view of a product build that throws shows an error state

When a view of the product throws while it draws, the page of a product build SHALL show an error box in the place of that component, with the title `The view <file> cannot be drawn.` and the first line of the message, at most 300 characters. The page SHALL draw each other component, and each other part of the page SHALL stay usable. The page SHALL write one `wishem:` error line to the browser console for each view file and message. The page SHALL draw the view again when a field of its component changes.

#### Scenario: A view throws

- **WHEN** `Count.tsx` throws `The count is broken.` for one of two components
- **THEN** the place of that component shows `The view Count.tsx cannot be drawn.` and `The count is broken.`, and the page draws the other component

### Requirement: The page of a build draws a smooth value between two ticks

The page of a product build SHALL draw a smooth field of the product between two ticks, with the renderer and the frame source of the browser. After a loss of the link and a new link, the page SHALL draw the first value of the new link at once.

#### Scenario: A moving ball in a build

- **WHEN** the end user opens the page of a running build of a product whose script moves the smooth field `x` of a ball by 3 at each tick of 50 ms, and the end user pressed Start
- **THEN** in one second the page draws more different values of `x` than the number of ticks in that second, and some of them are not a multiple of 3

#### Scenario: The product process starts again

- **WHEN** the product process stops and starts again on the same port, and the page opens the link again
- **THEN** the page draws `x` of the new start at once, with no value between the old value and that value

### Requirement: The page of a build reads the gamepad after Start

When an input map of the bundle has a gamepad source, the page of a product build SHALL read the gamepad after `Start` while the element of the views has the focus. While the cover shows, the page SHALL send no value of the gamepad.

#### Scenario: The stick after Start

- **WHEN** the end user presses Enter on `Start` of the fixture `input-map`, and a gamepad pushes the left stick to `(1, 0)`
- **THEN** the record of the construct holds an `update/send` with `moveX` `1` and `gamepad` `true`, and the field `x` grows

#### Scenario: The cover

- **WHEN** the cover shows, and a gamepad pushes the left stick
- **THEN** the record gets no `update/send`

### Requirement: The page of a build gives the same gamepad fields as the stage

For the same steps of a gamepad, the page of a build and the stage SHALL give the same fields. The field `x` depends on the real time of the page and is not compared.

#### Scenario: The same gamepad steps

- **WHEN** the steps "connect a gamepad, push the left stick to `(0.6, 0)`, press `DpadLeft`, release it, press `FaceDown`, release it, press `FaceLeft`, release it, push the stick to `(0, 0)`" run on the stage and on the page of a build of the fixture `input-map`
- **THEN** `pad` is `true`, `swings` is `2`, `sword` is `false`, `moveX` is `0`, and `moveY` is `0` on each of the two

#### Scenario: The gamepad goes away

- **WHEN** after those steps the stick is at `(1, 0)` and the gamepad goes away, on the stage and on the page of a build
- **THEN** `pad` is `false` and `moveX` is `0` on each of the two

### Requirement: The page of a build places an entity that has a position

The element of the views of the page SHALL be the containing block of the box of each placed entity. The top left corner of that element SHALL be the origin. The page SHALL show each placed view at the same offset from the origin as the stage shows it.

#### Scenario: The same picture as the stage

- **WHEN** a build draws an entity with a `Position` at 200, 120, and a script adds 1 to `x` at each tick
- **THEN** the view of the entity is at 200 plus the ticks, 120 from the top left corner of the element of the views, and it moves while the time runs

#### Scenario: A build with no position

- **WHEN** a build has no entity with a `Position`
- **THEN** the page draws the views in the flow, as before
