# wishem/renderer-pixi/renderer Specification

## Purpose

Defines the PixiJS renderer package: how it draws PixiJS views from the joined state that it reads through a port, how a view attaches to its component type, which display objects it keeps, and what it leaves to the page that uses it.

## Requirements

### Requirement: The PixiJS renderer is a package

The PixiJS renderer SHALL be the private package `@thrashplay/wishem-renderer-pixi` in `nodejs/wishem/renderer-pixi`. It SHALL use no Node.js API, so that it runs in a web browser. It SHALL NOT know the address of a hub, a link, a folder of views, or a clock. The page SHALL give it the port, the table of views, the PixiJS container to draw in, and the size of the viewport.

#### Scenario: A source file imports a Node.js module

- **WHEN** a source file of the package, other than a test file, imports a `node:` module
- **THEN** the lint of the package fails

#### Scenario: The renderer runs with no window

- **WHEN** a test in Node.js, with no web browser and no graphics card, starts the renderer on a PixiJS container
- **THEN** the renderer adds the display objects of the views to the container

### Requirement: The renderer reads the joined state through a port

The renderer SHALL read the joined state only through the `read` and `subscribe` operations of the port that it gets. The port MAY have `bytesUrl`, and the renderer SHALL get each URL of bytes only from it. A direct port of a hub in the same process and a remote port of a link SHALL give the same display objects for the same joined state.

#### Scenario: A direct port

- **WHEN** a hub with the store holds one entity with a `Clear color` component whose color is `#1d4ed8`, and the renderer starts with a port of that hub
- **THEN** the container holds one display object of the `ClearColor` view, with the color `#1d4ed8`

#### Scenario: A remote port

- **WHEN** the same hub serves a link, and the renderer starts with the remote port of an output subsystem of that link
- **THEN** the container holds the same display object with the same color

### Requirement: The renderer only reads

The renderer SHALL send an input only when a view calls `stopTask()` of its tools, and only through the input port that it gets. It SHALL attach no subsystem, and SHALL NOT close a port. The code that gives the ports attaches them and closes them.

#### Scenario: The record after the renderer draws

- **WHEN** the renderer draws from a direct port of a hub, and the hub applies inputs from a different subsystem
- **THEN** the record of the hub holds no input that the renderer sent

#### Scenario: A stop of a view

- **WHEN** the renderer has an input port, and a view calls `tools.stopTask()` in a pointer handler after its `update`
- **THEN** the record holds one `tasks/stop` with the component of the view, from that input port

### Requirement: The renderer draws each component that has a view

The renderer SHALL keep one display object for each enabled component, of each entity in the part `store`, whose component type has a view in the table of views. The order of the display objects in the container SHALL be the order of the entities, and for one entity the order of its components. A later display object SHALL be drawn over an earlier one. The renderer SHALL draw nothing for a component type that has no view, and this SHALL NOT be an error.

#### Scenario: Two entities

- **WHEN** the part `store` has two entities that each have a `Clear color` component
- **THEN** the container holds two display objects, and the object of the second entity is after the object of the first entity

#### Scenario: A component type with no view

- **WHEN** an entity has a component whose type has no view
- **THEN** the renderer adds no display object for it and reports no error

#### Scenario: A joined state with no part store

- **WHEN** the joined state of the port has no part `store`
- **THEN** the container holds no display object of the renderer, and the renderer reports no error

### Requirement: The display objects follow the part store

After each event of the port, the renderer SHALL read the part `store`. When the part is a different object, the renderer SHALL make a display object for each new component, SHALL set each display object again from its props, and SHALL remove and destroy the display object of each component that is gone or that is not enabled now. When the part is the same object, the renderer SHALL change nothing, except at the end of a load of a texture and when the part `tasks` is a different object.

#### Scenario: An input that changes the color

- **WHEN** an input subsystem sends `store/set-field` that sets the color to `#b91c1c`
- **THEN** the display object of the component has the color `#b91c1c`, and it is the same object as before

#### Scenario: An input of a different model subsystem

- **WHEN** the hub applies an input after which the part `store` and the part `tasks` are the same objects
- **THEN** the renderer does not set a display object again

#### Scenario: An entity is removed

- **WHEN** an input removes an entity that has a `Clear color` component
- **THEN** the container no longer holds its display object, and that object is destroyed

#### Scenario: A component is disabled and enabled again

- **WHEN** an input sets `enabled` of a `Clear color` component to `false`, and a later input sets it to `true`
- **THEN** after the first input its display object is removed and destroyed, and after the second input the container holds a new display object for it, in the order of the components

#### Scenario: The link of a remote port ends

- **WHEN** the renderer draws from a remote port and the link ends
- **THEN** the display objects stay as they were

#### Scenario: A rewind of the hub

- **WHEN** the hub goes back to an earlier event, which is an `applied` event of the port
- **THEN** the renderer draws the part `store` of that event, and it needs no other signal for the rewind

#### Scenario: A texture is loaded

- **WHEN** the part `store` is the same object, and the load of a texture ends
- **THEN** the renderer sets each display object again as the requirement "The end of a load sets the display objects again" gives, and it makes and removes no display object

### Requirement: A PixiJS view is attached by a sidecar

A PixiJS view SHALL be a module whose default export makes one display object and sets that object from its props, the viewport, and the asset tools. The sidecar of the view file `<name>.ts` SHALL be `<name>.view.json`, with `kind` `pixi`, `componentType`, the ID of one component type, and `props`, the prop map, in the form that the requirement "A sidecar attaches a view to its component type" of `wishem/renderer-html/views` gives. The renderer SHALL ignore a sidecar of a different kind.

#### Scenario: The sidecar of the clear-color view

- **WHEN** the views of a page have `ClearColor.ts` and `ClearColor.view.json` with the kind `pixi`, the ID of the `Clear color` component type, and the prop map `{ "color": "<ID of the field>" }`
- **THEN** the table of views has the `ClearColor` view for that component type

#### Scenario: A sidecar of the kind react

- **WHEN** the views of a page have a sidecar with the kind `react`
- **THEN** the table of views does not use it, and no error occurs

### Requirement: A PixiJS sidecar that is not correct is an error

A sidecar that is not a JSON object with a `kind` and a `componentType` that are text, a sidecar whose entry `props` is not a correct prop map, a sidecar of the kind `pixi` with no prop map, a sidecar of the kind `pixi` with no view file, a view file whose default export is not a view, and two sidecars of the kind `pixi` for one component type SHALL each give one error that names the sidecar files. After such an error, the table of views SHALL NOT be made.

#### Scenario: A sidecar with no view file

- **WHEN** the views of a page have `Header.view.json` with the kind `pixi` and no `Header.ts`
- **THEN** the table of views is not made, and the error names `Header.view.json`

#### Scenario: Two sidecars for one component type

- **WHEN** two sidecars of the kind `pixi` name the same component type
- **THEN** the table of views is not made, and the error names the two sidecar files

#### Scenario: A sidecar with no prop map

- **WHEN** the views of a page have `ClearColor.view.json` with the kind `pixi`, a `componentType`, and no entry `props`
- **THEN** the table of views is not made, and the error names `ClearColor.view.json` and the generator

#### Scenario: A name that is not a name

- **WHEN** the prop map of `ClearColor.view.json` is `{ "2ndLine": "<ID of a field>" }`
- **THEN** the table of views is not made, and the error names `ClearColor.view.json`

### Requirement: A PixiJS view gets the fields of its component type by name

The renderer SHALL give a view one prop for each name of the prop map of its sidecar, with the value in the component of the field that the map gives for that name. A prop SHALL have no value when the component omits the field, or when the definition has no such field. The renderer SHALL NOT use the label of a field to name a prop, and a field that the map does not name SHALL give no prop.

#### Scenario: A component with a color

- **WHEN** an entity has a `Clear color` component whose field `Color` holds `#1d4ed8`, and the prop map maps `color` to that field
- **THEN** the view gets the prop `color` with the value `#1d4ed8`

#### Scenario: A component that omits the field

- **WHEN** an entity has a `Clear color` component with no value for the `Color` field
- **THEN** the view gets the prop `color` with no value

#### Scenario: A label that gives an empty name

- **WHEN** the label of the field of the prop `color` changes to `???`, and the component holds `#1d4ed8` in that field
- **THEN** the view gets the prop `color` with the value `#1d4ed8`

#### Scenario: A label that starts with a digit

- **WHEN** the label of the field of the prop `color` is `2nd line`
- **THEN** the view gets the prop `color`, and the renderer gives no warning for it

#### Scenario: A field that the map does not name

- **WHEN** a component type has the fields `Color` and `Alpha`, the component holds a value in each field, and the prop map names only the field `Color`
- **THEN** the view gets the prop `color`, and it gets no other prop

### Requirement: The PixiJS renderer warns about a sidecar whose component type has no definition

For each view in the table of views whose component type has no definition in the part `store`, the renderer SHALL give one warning in the browser console, and SHALL continue to draw the other views. The warning SHALL name the sidecar file and the component type ID, with the same text as the warning of the React renderer. When the joined state has no part `store`, the renderer SHALL give no warning.

#### Scenario: A sidecar for a component type that is not defined

- **WHEN** the sidecar `ClearColor.view.json` names a component type ID that no definition of the part `store` has
- **THEN** the browser console has one warning that names `ClearColor.view.json` and the ID, and the renderer draws the other views

#### Scenario: The definition is added

- **WHEN** the renderer gave the warning for a sidecar whose component type has no definition, and an input then adds the definition of that component type
- **THEN** the browser console gets no new warning, and the renderer draws the components of that type

#### Scenario: An input that leaves the definitions as they were

- **WHEN** the renderer gave the warning for a sidecar whose component type has no definition, and an input then changes the value of a field
- **THEN** the browser console gets no new warning

#### Scenario: A joined state with no part store

- **WHEN** the joined state of the port has no part `store`, and the table of views has a view
- **THEN** the browser console gets no warning from the renderer

### Requirement: A view that fails does not stop the other views

When the code of a view throws while it makes or sets its display object, the renderer SHALL hide that display object, SHALL give the error to the error handler of the page, and SHALL continue with the other views. The default error handler SHALL write the error to the console.

#### Scenario: A view throws

- **WHEN** one of two views throws while it sets its display object
- **THEN** the display object of that view is hidden, the error handler gets the error one time, and the other view is set

### Requirement: The renderer gives the entity at a point

The renderer SHALL give the entity ID, the component ID, and the component type ID of the top display object that contains a point of the viewport. A point that no visible display object of the renderer contains SHALL give no value.

#### Scenario: A point on the clear-color view

- **WHEN** the clear-color view of the entity `e_5b0e2c4a-9d13-4f7e-8a26-3c1d4e5f6a7b` fills the viewport
- **THEN** the point (10, 10) gives that entity, its `Clear color` component, and the `Clear color` component type

#### Scenario: A point outside each display object

- **WHEN** no display object of the renderer contains the point
- **THEN** the renderer gives no value

### Requirement: The renderer stops

When the page stops the renderer, the renderer SHALL remove its listener from the port, and SHALL remove and destroy each display object that it made. It SHALL abort each load and release each texture of its cache. It SHALL NOT close the port, and it SHALL NOT change a display object that it did not make. A second stop SHALL do nothing. After the stop, an event of the port SHALL change nothing, and no point SHALL give an entity.

#### Scenario: The renderer is stopped

- **WHEN** the page stops the renderer
- **THEN** the port has no listener of the renderer and is still open, and the container holds no display object of the renderer

#### Scenario: The renderer is stopped two times

- **WHEN** the page stops the renderer a second time
- **THEN** nothing changes and no error occurs

#### Scenario: Two renderers on one container

- **WHEN** two renderers draw in one container and the page stops one of them
- **THEN** the display objects of the other renderer stay in the container

#### Scenario: A stop during a load

- **WHEN** the page stops the renderer while one texture is ready and one load waits
- **THEN** the signal of the load is aborted, the ready texture is released, and the error handler gets no error

### Requirement: A PixiJS view gets a list of references as a list of IDs

The prop of a `reference-list` field SHALL be the list of the entity IDs of its value, in the order of the value. The PixiJS renderer SHALL hold no entity: it SHALL draw each entity that a list names by the rules of an entity that nothing names.

#### Scenario: A deck of two cards

- **WHEN** the `reference-list` field `Cards` of the component of a view holds the IDs of `goat` and `owl`
- **THEN** the view gets the prop `cards` with the list of the two IDs, the ID of `goat` first

#### Scenario: The entities of the list have views

- **WHEN** the components of `goat` and `owl` have views, and a list of `deck` names them
- **THEN** the renderer draws `goat` and `owl` at the top level

### Requirement: The PixiJS renderer warns about a name whose field does not exist

For each name of the prop map of a view in the table of views whose field the definition of its component type does not have, the renderer SHALL give one warning in the browser console, and SHALL continue to draw. The warning SHALL name the sidecar file, the name, the field ID, and the component type ID, with the same text as the warning of the React renderer. The renderer SHALL give the warnings again only when their text changes.

#### Scenario: A name whose field does not exist

- **WHEN** the prop map of `ClearColor.view.json` maps `alpha` to `fld_00000000-0000-4000-8000-000000000000`, which the definition of `Clear color` does not have
- **THEN** the browser console has one warning that names `ClearColor.view.json`, `alpha`, the field ID, and the component type ID, and the view draws with the prop `color`

#### Scenario: An input that leaves the definitions as they were

- **WHEN** the renderer gave the warning for the name `alpha`, and an input then changes the value of the field `Color`
- **THEN** the browser console gets no new warning

#### Scenario: The field is added

- **WHEN** the renderer gave the warning for the name `alpha`, and an input then adds the field `fld_00000000-0000-4000-8000-000000000000` to the definition
- **THEN** the browser console gets no new warning, and the view gets the prop `alpha`

#### Scenario: A component type with no component

- **WHEN** a prop map has a name whose field does not exist, and no entity has a component of its type
- **THEN** the browser console has one warning for that name

### Requirement: The PixiJS renderer draws each enabled component

The renderer SHALL keep one display object for each component, also for two components of one type in one entity. It SHALL keep no display object for a component that has `enabled: false`, and none for a component of an entity that has `enabled: false`.

#### Scenario: Two components of one type

- **WHEN** an entity has two `Clear color` components with the colors `#1d4ed8` and `#b91c1c`
- **THEN** the container holds two display objects, the object of `#b91c1c` is after the object of `#1d4ed8`, and it is drawn over it

#### Scenario: A disabled entity or component

- **WHEN** an entity has `enabled: false`, or a component has `enabled: false`
- **THEN** the container holds no display object for each component of that entity, or for that component, and the renderer reports no error

### Requirement: The PixiJS renderer draws no asset

The renderer SHALL keep no display object for a component of an asset, also when the component type has a view. A view SHALL get the value of a `bytes` field or of an `asset` field as a string prop.

#### Scenario: An asset with a component that has a view

- **WHEN** the part `store` has one entity with a `Clear color` component and one asset with a `Clear color` component
- **THEN** the container holds one display object, the object of the component of the entity, and the renderer reports no error

#### Scenario: An asset field

- **WHEN** a component with a view has an `asset` field whose value is `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`, and the prop map maps `image` to that field
- **THEN** the view gets the prop `image` with the value `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`

### Requirement: A PixiJS view gets tools for assets

The renderer SHALL give `update` a fourth argument with two functions. `assetComponent(asset, componentType)` SHALL give the result that the requirement "A view reads a component of an asset" of `wishem/renderer-html/views` gives. `texture(hash)` SHALL give one of three states: `loading`, `ready` with a PixiJS texture, or `failed`. A call of `texture` after the `update` that got the tools SHALL throw an error. A view with three parameters SHALL work with no change.

#### Scenario: A texture that loads

- **WHEN** a view calls `texture(H1)` in the first update of its component
- **THEN** it gets `loading`, and after the load it gets one more update in which `texture(H1)` is `ready` with the texture, with no event of the port

#### Scenario: A value that is not a hash

- **WHEN** a view calls `texture` with no value, a number, `../state.json`, or a hash with uppercase letters
- **THEN** it gets `failed`, no request is sent, and the error handler gets no error

#### Scenario: A call after the update

- **WHEN** a view keeps the tools and calls `texture` after the update ended
- **THEN** the call throws an error, and no load starts

#### Scenario: A port that gives no URL

- **WHEN** the port has no `bytesUrl`, or its `bytesUrl` throws, and a view calls `texture(H1)`
- **THEN** the view gets `failed`, the error handler gets one error, and no request is sent

### Requirement: The renderer keeps one texture for each hash in use

The renderer SHALL load the bytes of a hash one time while one or more views use the hash, also for two components with one hash. A hash is in use when the last update of a drawn component asked for it. For an update that threw, the asks of the last update that did not throw stay too. While a hash of that update loads, a texture that was ready in an earlier update of the component SHALL stay usable, so that the view can keep its picture.

#### Scenario: Two components with one hash

- **WHEN** two components ask for `H1`
- **THEN** one request is sent, and both get the same texture

#### Scenario: A new version of the image

- **WHEN** a component shows `H1`, and the hash of the asset becomes `H2`
- **THEN** the display object keeps the texture of `H1` until `H2` is ready, then it has the texture of `H2`, and the texture of `H1` is released one time

#### Scenario: A change back during a load

- **WHEN** a component shows `H1`, the hash becomes `H2`, and becomes `H1` again before the load of `H2` ends
- **THEN** the load of `H2` is aborted, the display object has the texture of `H1`, and no request for `H1` is sent again

### Requirement: The renderer checks the bytes of an image

The renderer SHALL NOT trust the bytes, the media type, the size, or the dimensions of an image. It SHALL send each request with no credentials. It SHALL give the state `failed`, and one error that names the hash and the reason, for a status that is not 200 to 299, a `Content-Type` that does not start with `image/`, bytes that the decoder refuses, and a load of more than 30 seconds.

#### Scenario: Bytes that are not an image

- **WHEN** the response has `Content-Type: image/png` and bytes that no decoder reads
- **THEN** the state is `failed`, and the error handler gets one error

#### Scenario: A media type that is not an image

- **WHEN** the response has `Content-Type: text/html` or no `Content-Type`
- **THEN** the state is `failed`, and no decoder gets the bytes

### Requirement: The end of a load sets the display objects again

At the end of the load of a texture that a drawn component uses, the renderer SHALL set the display objects again from the same part `store`, with no event of the port.

#### Scenario: The end of a load

- **WHEN** the load of a texture ends, and the part `store` is the same object
- **THEN** the renderer sets each display object again one time, and makes or removes no display object

### Requirement: The renderer releases a hash that is not in use

At the end of each draw, the renderer SHALL release each hash that is not in use: it SHALL abort its load, or unload its texture from the graphics card. A release SHALL NOT destroy a texture. A hash that failed SHALL NOT load again while it is in use, except a hash that a limit refused.

#### Scenario: The last use ends

- **WHEN** the only component that uses `H1` is removed, disabled, or gets no image
- **THEN** its texture is released, and a later use of `H1` sends one new request

#### Scenario: A view destroyed the texture

- **WHEN** a view destroys the texture of `H1`, or its source, and then its component is removed, or the page stops the renderer
- **THEN** no error is thrown, the other views are drawn, and a source that is not destroyed is unloaded one time

#### Scenario: A view destroyed the texture that it uses

- **WHEN** a view destroys the texture of `H1` and asks for `H1` again
- **THEN** it gets `failed`, the error handler gets one error, no request is sent while the hash is in use, and the pixels of `H1` do not count

#### Scenario: A rewind

- **WHEN** a component shows `H2`, and the hub goes back to an event at which the hash was `H1`
- **THEN** the display object gets the texture of `H1`, and the texture of `H2` is released

#### Scenario: A load that ends after the stop

- **WHEN** the page stops the renderer while a load waits, and then the load ends
- **THEN** no view gets an update, no texture is made, and no error occurs

#### Scenario: A failed load

- **WHEN** the response has the status 404, and 10 more events of the port change the part `store`
- **THEN** one request is sent, the error handler gets one error with the hash and the status, and the other views are drawn

### Requirement: The renderer limits the size of an image

An image with more than 32 MiB, from the byte index, from `Content-Length`, or from the bytes that arrived, and an image with a side of 0 or more than 4096 pixels, from the byte index before the request or from the decoded image, SHALL have the state `failed`, with one error that names the hash and the reason. A byte index entry that is not correct SHALL be ignored.

#### Scenario: Dimensions above the limit

- **WHEN** the byte index gives a width of 4097, or the decoded image has a width of 4097
- **THEN** the state is `failed`; in the first case no request is sent, and in the second case the decoded image is closed

#### Scenario: A body above the limit

- **WHEN** a response with no `Content-Length` sends more than 32 MiB
- **THEN** the request is aborted, the state is `failed`, and no decoder gets the bytes

#### Scenario: An index that is not correct

- **WHEN** the part `bytes` is missing, `null`, or a text, or has no own entry for the hash, or its entry is `null` or has a width that is not a number
- **THEN** the renderer loads the image with no early check, and no error occurs

### Requirement: The renderer limits the textures and the loads

At one time, a renderer SHALL have at most 4 loads, at most 256 hashes, and at most 134217728 decoded pixels of the textures that the last updates asked for. All its textures together SHALL have at most 2 times these pixels. An aborted load does not count. A hash above the limit of loads SHALL wait. A hash above another limit SHALL fail with one error, and SHALL load when a later release gives room for it.

#### Scenario: A fifth load

- **WHEN** five different hashes are asked for in one draw
- **THEN** four requests are sent, and the fifth is sent after one of the four ends

#### Scenario: Too many pixels

- **WHEN** eight images of 4096 by 4096 are ready, and a ninth image is decoded
- **THEN** the ninth is closed and has the state `failed`, and the eight stay

#### Scenario: Too many hashes

- **WHEN** 257 components ask for 257 different hashes
- **THEN** the last hash has the state `failed` with no request, and the error handler gets one error

#### Scenario: A replacement at the limit of pixels

- **WHEN** the textures in use have exactly 134217728 pixels, and the hash of one image becomes the hash of an image of the same size
- **THEN** the display object keeps the old texture until the new one is ready, the new one is drawn, the old one is released, and no error occurs

#### Scenario: A replacement at the limit of hashes

- **WHEN** 256 hashes are in use, and the hash of one image becomes a 257th hash
- **THEN** the view gets `failed` in that update with one error, the old hash is released, the new one loads, and the view gets `ready` after the load

#### Scenario: A refused hash gets room

- **WHEN** a limit refused a hash that stays in use, and then a different hash is released and gives room
- **THEN** one request for the refused hash is sent, the view gets `ready` after the load, and no second error occurs

#### Scenario: No release

- **WHEN** a limit refused a hash, and 10 more events of the port change the part `store` with no release
- **THEN** no request is sent for the hash

### Requirement: PixiJS draws no SVG image

The PixiJS renderer SHALL NOT draw an image of the media type `image/svg+xml`. Its state SHALL be `failed`, and the error SHALL say that PixiJS cannot draw an SVG image and that the React renderer can. The README of the package, the guide topic `renderers`, and `nodejs/wishem/docs/concepts.md` SHALL say it.

#### Scenario: An SVG image

- **WHEN** the response has `Content-Type: image/svg+xml; charset=utf-8`
- **THEN** the state is `failed`, no decoder gets the bytes, and the error handler gets one error with the text `PixiJS cannot draw an SVG image`

### Requirement: A PixiJS view gets the tools of a task

The fourth argument of `update` SHALL also have `task`, `stopTask()`, and `taskOf(component)`, with the values and the outcomes that the requirements "A view reads the status of its own task", "stopTask sends tasks/stop for the component of the view", and "A view reads the status of a different component" of `wishem/renderer-html/views` give. `stopTask` and `taskOf` SHALL stay valid after the `update`. With no input port in `RendererOptions`, `stopTask()` SHALL give `not-permitted`.

#### Scenario: A working task

- **WHEN** the entry of the component of a view is `working`
- **THEN** `tools.task.status` in `update` is `working`

#### Scenario: No input port

- **WHEN** the page gives the renderer no input port, and a view calls `tools.stopTask()`
- **THEN** the outcome is `{ ok: false, reason: 'not-permitted', problems: [] }`

### Requirement: The display objects follow the part tasks

When the part `tasks` is a different object after an event of the port, the renderer SHALL call `update` of each drawn view again, also when the part `store` is the same object. It SHALL make and remove no display object for it.

#### Scenario: A progress message

- **WHEN** the hub applies `tasks/progress` for a component of a view, and the part `store` is the same object
- **THEN** the renderer calls `update` of that view again with `tools.task.progress` set to the message, and the display object is the same object
