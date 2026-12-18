# wishem/workbench/stage Specification

## Purpose

Defines the stage of the workbench page: the picture of the product construct `play`, drawn from its own link with the React renderer and the React views of the product, and the states of the stage when no picture is available.

## Requirements

### Requirement: The stage draws the product construct through its own link

While `play` has the status `running` and an address of a link, the page SHALL open one link at `/constructs/play/link` of the origin of the page, with one output subsystem and no input subsystem. The stage SHALL draw the part `store` of that link with the React renderer and the React views of the product. The page SHALL close the link when `play` stops, and SHALL open a new link when the address of `play` changes.

#### Scenario: The sample product on the stage

- **WHEN** the workbench runs with the sample product, its scripts, and `--product-views nodejs/wishem/sample-product/views/react`, and the designer presses `Run`
- **THEN** the stage shows a box in the color of the `Color` component and the text of the count, and the count increases while `play` runs

#### Scenario: A stop and a run

- **WHEN** `play` runs, the designer presses `Stop`, and then `Run`
- **THEN** the stage connects to the new address, and the count starts again from the count of the product model

#### Scenario: The workbench link

- **WHEN** the stage draws `play`
- **THEN** the link of the page to the workbench construct does not change, and the record of `play` holds no input from the page

### Requirement: A change of the authored state shows on the stage

A change of the part `product` of the workbench SHALL show on the stage after the construct manager sends it to `play`, with no reload of the page.

#### Scenario: A change in the product panel while paused

- **WHEN** `play` is paused with the count `c`, and the designer sets the count to `100` in the product panel
- **THEN** the stage shows the count `100` within 2 seconds, and the controls show the same tick as before

#### Scenario: A hand edit while the construct runs

- **WHEN** `play` runs, and a person changes the count in the `state.json` of the product folder to `500`
- **THEN** the stage shows a count of `500` or more within 2 seconds

### Requirement: The stage shows a state when it has no picture

The stage SHALL show a zero state with the label `Stage` when it has no picture: `Stopped. Press Run to start the product.` when `play` does not run, `Connecting to the product.` before the first `welcome` of its link, and, when the page has no React views of the product, `The product has no React views. A view draws a component on the stage. Select New view in the tab Code of a component type to make one, or make a wish in Wishes.` When the product also has no component type, the zero state SHALL show `The product has no component type. A view draws a component on the stage. Select New component type in the product panel to make a type and then its view, or make a wish in Wishes.` in its place. When the link of the stage is down, the stage SHALL keep the last picture and SHALL show `The product is not reachable. The page tries again.`

#### Scenario: No product views

- **WHEN** the workbench runs with a product that has component types and no `--product-views`, and `play` runs
- **THEN** the stage shows `The product has no React views. A view draws a component on the stage. Select New view in the tab Code of a component type to make one, or make a wish in Wishes.` and a button that starts with `Go to New view of`, and the controls show the tick

#### Scenario: No component type

- **WHEN** the workbench runs with a product that has no component type and no view, and `play` runs
- **THEN** the stage shows `The product has no component type. A view draws a component on the stage. Select New component type in the product panel to make a type and then its view, or make a wish in Wishes.` and the button `Go to New component type`

#### Scenario: The first view

- **WHEN** the stage shows that the product has no React views, and a person adds the first view and its sidecar to the folder of `--product-views`
- **THEN** the stage shows the picture with no reload by hand

#### Scenario: Before a run

- **WHEN** `play` is not in the list
- **THEN** the stage shows `Stopped. Press Run to start the product.`

### Requirement: The React views of the product follow their files

The page SHALL load the React views of the product that the workbench page server gives. A saved change to a view file of the product SHALL show on the stage with no reload by hand. A sidecar that `collectViews` refuses SHALL give a message in the console of the browser, and the stage SHALL show `The views of the product are not correct.` A sidecar that the page server cannot transform SHALL leave its pair out of the stage, and the problems panel SHALL show the process row of the sidecar.

#### Scenario: An edit of a product view

- **WHEN** `play` runs on the stage, and a person saves a change to `nodejs/wishem/sample-product/views/react/Count.tsx`
- **THEN** the stage shows the change, and the controls keep their state

### Requirement: A view of the product that throws shows an error state

When a view of the product throws while it draws, the stage SHALL show `ViewError` with the file of the view and the message in the place of that component. The page SHALL draw each other component, and each other part of the page SHALL stay usable. The requirements "A view that throws shows an error state", "The error state goes after a correction", and "The page announces a view that cannot be drawn" of `wishem/renderer-html/page` SHALL apply to a view of the product.

After a person saves a repair of a module of a product view, the stage SHALL draw the view with no action of the person and with no reload of the page.

#### Scenario: A view of the product throws

- **WHEN** `play` runs on the stage, and a person saves a `Count.tsx` that reads a property of `undefined`
- **THEN** the stage shows `The view Count.tsx cannot be drawn.`, the other views draw, and the button `Stop` stops `play`

#### Scenario: A repair after a reload of the page

- **WHEN** the stage shows the error state of `Count` after a reload of the page, and a person saves a `Count.tsx` that draws while `play` is paused
- **THEN** the stage draws the view `Count`, `play` keeps its state, and the page does not load again

#### Scenario: A repair of a component module

- **WHEN** `Count.tsx` imports the component module `Badge.tsx`, the stage shows the error state of `Count` after a reload of the page because `Badge` throws, and a person saves a `Badge.tsx` that draws
- **THEN** the stage draws the view `Count`, and the page does not load again

### Requirement: A view on the stage sends a custom event to the product construct

The stage SHALL give the React renderer an input port that accepts only `update/send` and `tasks/stop`. The port SHALL send each of them to `play` as `constructs/send` through the link of the workbench, and SHALL reject each other input type with `not-permitted`. The link of the stage SHALL keep no input subsystem. The outcome of `wishem.send` and of `wishem.stopTask` SHALL be the result of the product construct. The record of `play` SHALL hold the input with the source `construct-manager`.

#### Scenario: A button of a product view

- **WHEN** a product view on the stage calls `wishem.send('generate')`, and the script of its component type has the handler `generate`
- **THEN** the record of `play` holds `update/send` with the source `construct-manager`, the component of the view, and the name `generate`, and the stage shows the change that the handler wrote

#### Scenario: A refusal of the product construct

- **WHEN** a product view on the stage calls `wishem.send('generate')`, and `play` holds a fault of a script
- **THEN** the outcome is a rejection with the reason `invalid` and the problem `A fault of the script <name> holds the construct.`

#### Scenario: A field input from the stage

- **WHEN** a product view on the stage calls `wishem.setField('count', 5)`
- **THEN** the outcome is a rejection with the reason `not-permitted`, and the record of `play` holds no input

#### Scenario: The link of the stage

- **WHEN** the stage draws `play`
- **THEN** the link of the stage has one output subsystem and no input subsystem, and the record of the workbench holds one `constructs/send` for each call of `wishem.send`

#### Scenario: A product that does not run

- **WHEN** `play` does not run, and no stage is drawn
- **THEN** no view can call `wishem.send`

#### Scenario: A stop of a task from the stage

- **WHEN** the task of a product component works in `play`, and its view on the stage calls `wishem.stopTask()`
- **THEN** the record of `play` holds `tasks/stop` with the source `construct-manager` and that component, the stage shows the status `failed` with `The task was stopped.`, and the page shows no refusal message

### Requirement: The page shows why the stage refuses an input

When the stage refuses an input (each input that is not `update/send` or `tasks/stop`), the page SHALL show one message below the stage in a polite live region: `The stage takes only custom events and the stop of a task. Ask the agent to use a custom event for this input.` The message SHALL NOT take the focus or block the stage. A new refusal while it shows SHALL keep it and SHALL NOT announce it again. It SHALL go away when `play` stops or starts again.

#### Scenario: A refused field input

- **WHEN** a product view on the stage calls `wishem.setField('count', 5)`
- **THEN** the message shows below the stage, the focus stays where it was, and the view can still call `wishem.send`

#### Scenario: A second refusal

- **WHEN** the stage refuses a second input while the message shows
- **THEN** the page shows one message and not two, and the message element stays the same

#### Scenario: A burst of refusals

- **WHEN** a product view refuses 50 inputs in a row while the message shows
- **THEN** the page keeps the same message element and makes no new render of the stage for them

#### Scenario: An accepted send

- **WHEN** a product view on the stage calls `wishem.send('generate')` and no input was refused
- **THEN** the page shows no message

#### Scenario: A stop

- **WHEN** the message shows and the designer presses `Stop`
- **THEN** the message goes away

#### Scenario: A new start

- **WHEN** the message shows, `play` stops, and `play` starts again
- **THEN** the message does not show

### Requirement: The stage keeps the full game reachable

The stage SHALL scale the picture by `max(0.5, min(1, free width / picture width, free height / picture height))`, never above its natural size. The free width SHALL be the width of the run area. The layout and the scroll of the stage SHALL use the scaled size. The stage SHALL scroll in both directions when the scaled picture is larger than the stage. The stage SHALL take the height of the picture up to the free room of the run area, with a minimum of 212 px, and SHALL end above the dock. When the scaled picture is larger than the stage and holds no focusable element, the stage SHALL be a stop of the keyboard (`tabindex` 0) with the name `Stage`, so that the arrow keys scroll it. The stage SHALL NOT take a key from the picture: a key that a view of the product handles SHALL reach that view and SHALL NOT scroll the stage. A key of an input map SHALL NOT scroll the stage. Each other key (for example PageUp, PageDown, Home, End) SHALL scroll it.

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

#### Scenario: A game with no focusable element

- **WHEN** a product view on the stage is larger than the stage at the factor 0.5 and holds no focusable element
- **THEN** the stage has `tabindex` 0, and the arrow keys scroll the stage when it has the focus

#### Scenario: A key of the game

- **WHEN** a view on the stage has the focus and handles the key `ArrowDown`, and the stage is scrolled
- **THEN** the view gets the key and the scroll position of the stage does not change

#### Scenario: A key of an input map

- **WHEN** the scaled picture overflows the stage, the input map holds the arrow keys, and the stage has the focus
- **THEN** ArrowDown sends the value and does not scroll the stage, and PageDown scrolls it

### Requirement: The stage is a closed area

The picture SHALL be the containing block of each element of a view with `position: absolute` or `position: fixed`. The top left corner of the picture SHALL be the origin of these elements. All views SHALL share this coordinate space. The picture SHALL be at least 178 px high. The stage frame SHALL clip the content of the views. No `z-index` of a view SHALL put an element above an element of the workbench outside the picture, or above the note of the stage. An element that reaches past the right edge or the bottom edge of the picture SHALL count for the size of the picture in "The stage keeps the full game reachable". The stage SHALL NOT scroll to the part of an element that is left of or above the origin.

These limits apply. The closed area does not include an element that a view puts outside its own tree (for example with `createPortal` to `document.body`). It does not include an element of the top layer of the browser: a modal `dialog`, a `popover`, or a full screen element. It does not include the global CSS of a view. The units `vw` and `vh` give the size of the window. A change of size that only a CSS animation makes does not change the factor.

#### Scenario: Two positioned views

- **WHEN** two views on the stage each draw an element with `position: absolute`, at 200, 120 and at 360, 150
- **THEN** each element is in the stage at its position from the top left corner of the picture, and the entity list is not covered

#### Scenario: A fixed element

- **WHEN** a view draws an element with `position: fixed; top: 0; left: 0`
- **THEN** the element is at the top left corner of the picture, in the stage

#### Scenario: A high z-index

- **WHEN** a view draws a fixed element with `z-index: 9999` that is larger than the window
- **THEN** the app bar, the run controls, and the undo check of the wish dock stay on top

#### Scenario: A far element

- **WHEN** a view draws an element at 3000, 3000
- **THEN** the page does not scroll, and the stage scrolls to the element

### Requirement: The page reaches the bytes through the workbench process

The workbench process SHALL serve at the address of the page the bytes of the workbench at `/bytes/<hash>`, and the bytes of a running product construct `<id>` at `/constructs/<id>/bytes/<hash>`, with the status, the headers, and the body of the bytes handler. A construct that does not run SHALL get status 404 with `Cache-Control: no-store`.

#### Scenario: The bytes of the stage

- **WHEN** `play` runs, and the page opens the link at `/constructs/play/link` and reads `bytesUrl(<H1>)` of its port
- **THEN** the response has status 200 and the bytes of `H1`

#### Scenario: The bytes of the workbench

- **WHEN** the page reads `bytesUrl(<H1>)` of a port of its link at `/link`, and the product has `H1`
- **THEN** the response has status 200 and the bytes of `H1`

#### Scenario: A construct that does not run

- **WHEN** a client asks for `/constructs/other/bytes/<H1>`, or for the bytes of `play` after `play` stops
- **THEN** the response has status 404

#### Scenario: An ID with other characters

- **WHEN** a client asks for `/constructs/%zz/bytes/<H1>`
- **THEN** the response has status 404, and the workbench process continues

#### Scenario: A workbench with no product

- **WHEN** the workbench process runs with no product
- **THEN** `/constructs/play/bytes/<H1>` gets status 404

#### Scenario: A source file of the page

- **WHEN** the page asks for a file of its code
- **THEN** the development server gives the file as before

### Requirement: The workbench process answers for the product constructs

The workbench process SHALL answer for the product constructs from the bytes of the store `product`, with no request to the product construct. It SHALL use the byte index of the product in the workbench first, and then the byte index of the product construct. A wrong byte index of a product construct, or an error in the answer, SHALL NOT stop the workbench process.

#### Scenario: The media type of both indexes

- **WHEN** the part `product-bytes` has `H1` with `image/png`, and the part `bytes` of `play` has `H1` with `text/html`
- **THEN** `/constructs/play/bytes/<H1>` gets `Content-Type: image/png`

#### Scenario: A wrong index of a product construct

- **WHEN** the part `bytes` of `play`, as the workbench process reads it, holds a value that is not an entry for a hash that the part `product-bytes` does not have
- **THEN** a request for that hash at `/constructs/play/bytes/` gets status 404, and the workbench process continues

#### Scenario: A rewind of the workbench

- **WHEN** `play` runs and holds `H2`, and a client rewinds the workbench hub to before the entry of `H2`
- **THEN** `/bytes/<H2>` gets status 404, and `/constructs/play/bytes/<H2>` gets status 200 and the bytes of `H2`

### Requirement: The stage draws images

The stage SHALL draw the image of the asset of each `Sprite` component of `play` with the React views of the product, from the bytes that the product construct gives through the workbench address.

#### Scenario: The first image

- **WHEN** `play` runs, and a `Sprite` component of the product names an asset with the 2 by 2 image `RING`
- **THEN** the stage shows an `img` element with the natural size 2 by 2 and the URL `/constructs/play/bytes/<hash of RING>` of the address of the page

#### Scenario: A new version while play runs

- **WHEN** a person replaces the file of the asset with the 3 by 1 image `RING2` while `play` runs
- **THEN** the stage shows the image with the natural size 3 by 1, with no reload and no new start of `play`

#### Scenario: A change that is undone

- **WHEN** the hub of the workbench goes back to the event before the new version
- **THEN** the stage shows the image with the natural size 2 by 2

#### Scenario: A step back of play

- **WHEN** `play` is paused and advances one tick with `RING`, the file becomes `RING2`, and `play` goes one tick back
- **THEN** the count of `play` is the count before the tick, and the stage shows `RING2`, because a step back keeps the authored changes

#### Scenario: A stop and a start of play

- **WHEN** the stage shows `RING2`, and the designer stops `play` and starts it again
- **THEN** the stage shows no image while `play` is stopped, and `RING2` after the start

#### Scenario: A new start of the workbench

- **WHEN** the workbench stops and starts again with the same folders, and the page connects again
- **THEN** after the start of `play` the stage shows the image of the model, with no reload by hand

### Requirement: A view on the stage sends the values of a custom event

The input port of the stage SHALL send an `update/send` with values to `play` as it is. The record of `play` SHALL hold the values in the payload. The stage SHALL need no other input type for a value of a player input.

#### Scenario: A button that sends a number

- **WHEN** `play` runs, the count is 3, and a product view on the stage calls `wishem.send('add', { by: 5 })`, and the script of its component type has the handler `add` that adds `context.event.values.by` to the count
- **THEN** the outcome is accepted, the record of `play` holds `update/send` with the name `add` and the values `{ by: 5 }`, and the stage shows the count 8

#### Scenario: Values that are not correct

- **WHEN** a product view on the stage sends `update/send` with the values `{ by: [5] }` through `wishem.submit`
- **THEN** the outcome is a rejection with the reason `invalid` and the problem of the product construct, and the count does not change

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

With no input map, the stage SHALL NOT read the keys: a view that reads the keys itself SHALL get them, and the stage SHALL send no event for a key. The stage frame SHALL have `tabIndex` `0` only when its picture overflows and holds no element that takes the focus. The stage frame SHALL have `tabIndex` `-1` when its picture holds no element that takes the focus and does not overflow, and no `tabIndex` when its picture holds one.

#### Scenario: The sample product

- **WHEN** the sample product, which has no input map, runs on the stage
- **THEN** the stage frame has no `tabIndex` of `0` unless its picture overflows, and the stage sends no event for a key

#### Scenario: A picture with a focusable element

- **WHEN** a product with no input map runs, and its picture holds a button
- **THEN** the stage frame has no `tabIndex`, and Tab does not stop on the stage frame

### Requirement: The stage connects again after a restart of play

A restart of `play` after an install SHALL keep the link address and the `startSeq` of `play`, so the page SHALL keep its link of the stage. The stage SHALL connect again with no reload of the page. While the link is down, the stage SHALL keep the last picture and SHALL show `The product is not reachable. The page tries again.`

#### Scenario: A restart of play

- **WHEN** the stage draws `play` with the count 57, and `play` starts again to load `noise`
- **THEN** the stage shows the count 57 or more, with no reload of the page, and the page opens no second link of the stage

### Requirement: The stage draws a smooth value between two ticks

The stage SHALL draw a smooth field of the product between two ticks, with the renderer and the frame source of the browser. The controls and the record of `play` SHALL show the values of the model, not the drawn values. A hand edit of the product folder that changes the key `smooth` SHALL change the drawing of `play` while it runs, with no reload of the page and no new start.

#### Scenario: A moving ball

- **WHEN** `play` runs a product whose script moves the smooth field `x` of a ball by 3 at each tick of 50 ms
- **THEN** in one second the stage draws more different values of `x` than the number of ticks in that second, some of them are not a multiple of 3, and each value of `x` in the part `store` of `play` is a multiple of 3

#### Scenario: Pause

- **WHEN** the designer presses `Pause`
- **THEN** within one second the stage draws the value of `x` of the part `store`, and the value does not change while `play` is paused

#### Scenario: Step back

- **WHEN** `play` is paused after 20 ticks or more, and the designer presses `Step back`
- **THEN** the stage draws the value of `x` of the tick before, with no value between the two

#### Scenario: A hand edit of the key smooth

- **WHEN** `play` runs, and a person removes `"smooth": true` from the definition file of the ball in the product folder
- **THEN** within 2 seconds the stage draws only multiples of 3, and the tick of the controls goes on from its value with no new start

#### Scenario: A hand edit of a value while paused

- **WHEN** `play` is paused, and a person sets `x` of the ball to `150` in the `state.json` of the product folder
- **THEN** the stage draws `150` within 2 seconds, with no value between the old value and `150`

#### Scenario: Stop and Run

- **WHEN** `play` ran to a value of `x` greater than `30`, and the designer presses `Stop` and then `Run`
- **THEN** the first picture of the new start draws `x` of the product model, with no value between the old value and that value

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

### Requirement: A product view file that cannot be loaded shows an error state

A view file of the product that the page server cannot transform, or that the page cannot load, SHALL show `ViewError` in the place of its view. The stage SHALL draw each other view, and each other part of the page SHALL stay usable. After a repair of the file, the stage SHALL draw the view with no action of the person.

#### Scenario: A view file with a syntax error

- **WHEN** play is paused, and a person saves a `Count.tsx` with a syntax error
- **THEN** the stage shows `The view Count.tsx cannot be drawn.`, the views `Sprite` and `ClearColor` draw, and the button `Step` works

#### Scenario: The repair of a syntax error

- **WHEN** the stage shows the error state of `Count` for a syntax error, and a person saves the original `Count.tsx`
- **THEN** the stage draws the view `Count` with no action of the person

### Requirement: The stage reads the gamepad of the input maps

While the stage frame has the focus and an input map of the product has a gamepad source, the stage SHALL read the gamepad with the player input subsystem and send each change of a value as `update/send` to `play`. A write of the agent or a hand edit of a map that adds or changes gamepad sources SHALL apply with no reload of the page.

#### Scenario: The stick on the stage

- **WHEN** the agent writes the input map of the fixture with gamepad sources, the person clicks the stage, and a gamepad pushes the left stick to `(0.6, 0)`
- **THEN** the stage shows `move 0.5,0` and `Controller ready`

#### Scenario: A hand edit of the dead zone

- **WHEN** the person changes the dead zone of `move` to `0.7` in the file of the input map, and the stick stays at `(0.6, 0)`
- **THEN** the stage shows `move 0,0` with no reload of the page

#### Scenario: The focus leaves the stage

- **WHEN** the stick is at `(1, 0)`, and the person clicks the wish box
- **THEN** the record gets one `update/send` with the released values, and a later move of the stick sends nothing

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

- **WHEN** the coin is selected, and the `x` of its `Position` changes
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

### Requirement: The zero state with no view names a type

In the zero state for no React views, the stage SHALL show the maker button `Go to New view of <label>` below the text. The type SHALL be the type of the first component of the selected product entity that is a type of the product. With no such component, it SHALL be the first type of the list `Component types` of the product panel. The label SHALL follow the selection with no press.

#### Scenario: A selected entity with a component

- **WHEN** the product has the types `Health bar` and `Player` and no view, `play` runs, and the selected entity has one `Player` component
- **THEN** the stage shows the button `Go to New view of Player`

#### Scenario: A new project

- **WHEN** a project from `wishem new` has one entity with no component, the entity is selected, and `play` runs
- **THEN** the stage shows the button `Go to New view of Image`

#### Scenario: A new selection

- **WHEN** the stage shows `Go to New view of Image`, and the designer selects an entity with a `Position` component
- **THEN** the button is `Go to New view of Position`

### Requirement: Go to New view opens the tab Code of the type

A press of `Go to New view of <label>` SHALL select the tab `Game` of the left column and open the component type panel of the type with the tab `Code` selected. The focus SHALL move to `New view`, or to the tab `Code` when `New view` does not show. An open panel of a different type SHALL close first, through the check `Leave with text that is not saved?` when its code has such text. An open panel of the same type SHALL stay open with its text, and SHALL select the tab `Code`.

#### Scenario: A press

- **WHEN** the stage shows `Go to New view of Player`, and the designer presses it
- **THEN** the region `Component type Player` shows, the tab `Code` is selected, and the focus is on `New view`

#### Scenario: The keyboard

- **WHEN** the button `Go to New view of Player` has the focus, and the designer presses Enter
- **THEN** the focus is on `New view` of the panel of `Player`

#### Scenario: A different type with text that is not saved

- **WHEN** the panel of `Health bar` is open with text that is not saved, and the designer presses `Go to New view of Player`
- **THEN** the check `Leave with text that is not saved?` shows; after `Leave` the panel of `Player` shows the tab `Code`, and after `Cancel` the panel of `Health bar` stays open with its text

#### Scenario: The same type on the tab Wish

- **WHEN** the panel of `Player` is open on the tab `Wish`, and the designer presses `Go to New view of Player`
- **THEN** the tab `Code` of the same panel is selected, and the focus is on `New view`

#### Scenario: Back to the product panel

- **WHEN** the designer opened the panel of `Player` with `Go to New view of Player`, makes no view, and presses `Back to the product panel`
- **THEN** the product panel shows, and the focus is on `Go to New view of Player`

#### Scenario: The view that the press leads to

- **WHEN** the designer presses `Go to New view of Player`, and then `New view`
- **THEN** after the reload of the page the stage shows the picture of the `Player` view, and the button `Go to New view of Player` is gone

### Requirement: Go to New component type opens its form

In the zero state for no component type, the stage SHALL show the maker button `Go to New component type` below the text. A press SHALL select the tab `Game` of the left column, close an open component type panel through the check `Leave with text that is not saved?` when its code has such text, set the select `Model` to `Game`, open the form of `New component type`, and move the focus to the field `Label`. With no input port, the button SHALL be disabled.

#### Scenario: A press

- **WHEN** the stage shows `Go to New component type`, and the designer presses it
- **THEN** the form of `New component type` is open in the product panel, and the focus is in `Label`

#### Scenario: The select Model at Workbench (tools)

- **WHEN** the select `Model` is `Workbench (tools)`, and the designer presses `Go to New component type`
- **THEN** the select `Model` is `Game`, and the form of `New component type` of the product is open

#### Scenario: The first type

- **WHEN** the designer presses `Go to New component type`, types `Player`, and presses `Create`
- **THEN** the stage shows the text of no React views and the button `Go to New view of Player`

#### Scenario: No input port

- **WHEN** the page has no input port
- **THEN** `Go to New component type` is disabled
