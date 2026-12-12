# wishem/sample-product/model Specification

## Purpose

Defines the sample product of Wishem: a small authored model with a color and a count, and the rule that makes the clock advance the count, so that the workbench, the construct manager, and the renderers have one product to mount, run, and draw.

## Requirements

### Requirement: The sample product has a model folder

The package `@thrashplay/wishem-sample-product` SHALL hold a model folder `model/`. The model SHALL hold the component type `Color` with one string field `color`, the component type `Counter` with one number field `count`, the component types `Image` and `Sprite`, no asset, and one enabled entity with an enabled `Counter` component and then an enabled `Color` component. The first values SHALL be the text `#1d4ed8` and the number `0`. The model SHALL be correct and SHALL have no warning.

#### Scenario: Validate the model

- **WHEN** a test validates the four definition files and `state.json` of `model/`
- **THEN** the model is correct, has no warning, has the labels `Color`, `Counter`, `Image`, and `Sprite`, has no asset, and has one entity with the color `#1d4ed8` and the count `0` as a number

#### Scenario: Start the sample product alone

- **WHEN** a person runs `wishem start nodejs/wishem/sample-product/model`
- **THEN** the command prints `wishem: 4 component types, 1 entity`

#### Scenario: A count that is text

- **WHEN** a person changes the count in `state.json` of a copy of the model folder to the text `"8"`
- **THEN** the model is not correct, and the problem names the field `count` of `Counter` and the type `number`

#### Scenario: The order and the flags in the file

- **WHEN** a person reads `state.json` of `model/`
- **THEN** the entity has `"enabled": true` and a `components` list of two items: the `Counter` component first and the `Color` component second, each with an `id` that starts with `c_`, its `type`, `"enabled": true`, and its `fields`

### Requirement: The IDs of the sample product do not change

The root entry of the package SHALL export the IDs of the four component types, of their fields, of the entity, and of its two components. The IDs SHALL be the IDs in the model folder.

#### Scenario: An ID in code and in the folder

- **WHEN** a test compares the exported ID of the component type `Counter` with the ID in its definition file
- **THEN** the two IDs are equal

#### Scenario: The ID of a component in code and in the folder

- **WHEN** a test compares the exported IDs of the `Counter` component and of the `Color` component with the IDs in `state.json`
- **THEN** the IDs are equal

#### Scenario: The IDs of the image types

- **WHEN** a test compares `IMAGE_TYPE`, `IMAGE_BYTES_FIELD`, `SPRITE_TYPE`, and `SPRITE_IMAGE_FIELD` with the definition files
- **THEN** each ID is equal to the ID in the file

### Requirement: A tick adds 1 to each count

The package SHALL give the script `Count`: `scripts/Count.ts` and `scripts/Count.script.json`, for the component type `Counter`. Its handler of `time/advance` SHALL add 1 to the `count` value of each `Counter` component when the value is a number. It SHALL NOT change a value that is not a number. It SHALL NOT refuse a tick.

#### Scenario: Three ticks

- **WHEN** a hub has the time subsystem first, the two subsystems of the update of the sample store with the scripts of the sample product after it, and it gets `update/start` and three ticks
- **THEN** the count of the sample entity is the number `3`

#### Scenario: A count that a person set

- **WHEN** the count is `41`, and the hub gets one tick
- **THEN** the count is `42`

#### Scenario: A count that is not an integer

- **WHEN** the count is `1.5`, and the hub gets one tick
- **THEN** the count is `2.5`

#### Scenario: A count that is not a number

- **WHEN** the definition of `Counter` gives `count` the type `string`, the count is `many`, and the hub gets one tick
- **THEN** the hub accepts the tick, the count stays `many`, and the part `time` has one more tick

#### Scenario: A tick with no counter

- **WHEN** no entity has a `Counter` component, and the hub gets one tick
- **THEN** the part of the store is the same object as before

#### Scenario: An input of the store

- **WHEN** the update subsystem with the scripts of the sample product gets `store/set-field` that sets the color to `#15803d`
- **THEN** the part holds `#15803d`, as with the store alone

### Requirement: The count follows the record

The count SHALL depend only on the inputs of the record. A rewind and a replay SHALL give the same counts as the first run.

#### Scenario: A replay

- **WHEN** a hub with the time subsystem and the two subsystems of the update with the scripts of the sample product gets `update/start` and five ticks, and a new hub replays its record
- **THEN** the new hub has the same count

#### Scenario: A rewind

- **WHEN** a hub gets five ticks, and then `hub/rewind` returns to the state after the second tick
- **THEN** the count is `2`

#### Scenario: The clock advances the count

- **WHEN** a clock with a step length of 100 milliseconds starts on a hub with the time subsystem and the two subsystems of the update with the scripts of the sample product, the scripts started, and 500 milliseconds of real time pass
- **THEN** the count is `5`

### Requirement: The sample product package uses no Node.js API

The root entry of the package SHALL use no Node.js API and SHALL compile with no Node.js types. The package SHALL be private.

#### Scenario: A source file imports a Node.js module

- **WHEN** a source file of the package imports `node:path`
- **THEN** the build of the package fails

### Requirement: A tick sets each color

The package SHALL give the script `Color`: `scripts/Color.ts` and `scripts/Color.script.json`, for the component type `Color`. Its handler of `time/advance` SHALL set the `color` field of each `Color` component to the color at the position `ticks` modulo 4 of the list `#1d4ed8`, `#b91c1c`, `#15803d`, `#a16207`. The first color of the list SHALL be the color of the model folder. The handler SHALL be a pure function of the props and the event.

#### Scenario: One tick

- **WHEN** a hub has the time subsystem first, the two subsystems of the update of the sample store with the scripts of the sample product after it, and it gets `update/start` and one tick
- **THEN** the color of the sample entity is `#b91c1c`

#### Scenario: Four ticks

- **WHEN** the hub gets four ticks from tick 0
- **THEN** the color of the sample entity is `#1d4ed8`

#### Scenario: A color that a person set

- **WHEN** an input `store/set-field` sets the color to `#000000` at tick 1, and the hub gets one tick
- **THEN** the color is `#15803d`

#### Scenario: A rewind

- **WHEN** a hub gets three ticks, and then `hub/rewind` returns to the state after the first tick
- **THEN** the color is `#b91c1c`, and the count is `1`

### Requirement: The sample product has React views

The folder `views/react/` of the sample product SHALL hold three React views, each with a sidecar of the kind `react`. The view `ClearColor` SHALL attach to the component type `Color` (`ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512`) and SHALL fill a box of 320 by 180 CSS pixels with the value of the prop `color`. The view `Count` SHALL attach to the component type `Counter` and SHALL show the text `Count <value>`. The view `Sprite` SHALL attach to `Sprite`. A view with no value SHALL draw nothing.

#### Scenario: The color

- **WHEN** the view `ClearColor` gets the prop `color` with `#1d4ed8`
- **THEN** it draws an element with the role `img`, the name `Color #1d4ed8`, and the background color `#1d4ed8`

#### Scenario: The count

- **WHEN** the view `Count` gets the prop `count` with `42`
- **THEN** it shows the text `Count 42`

#### Scenario: No value

- **WHEN** a view of the sample product gets no value for its field
- **THEN** it draws nothing, and no error occurs

#### Scenario: The sidecars

- **WHEN** the React renderer collects the views of `views/react/`
- **THEN** the table has one view for `Color`, one view for `Counter`, and one view for `Sprite`, and no error

### Requirement: The views of the sample product are not in its root entry

The root entry of the sample product SHALL NOT import or export a view. The React views SHALL use only React, the types of the React renderer, and the standard library. The PixiJS view SHALL use only PixiJS, the types of the PixiJS renderer, and the standard library.

#### Scenario: The root entry

- **WHEN** a package imports the root entry of the sample product
- **THEN** it loads no module of React, of PixiJS, or of a renderer

### Requirement: The sidecars of the sample product have prop maps

Each sidecar of `views/react/` of the sample product SHALL hold a prop map. The prop map of `ClearColor.view.json` SHALL map `color` to the field `color` (`fld_694d6cb2-97e8-444e-961e-aa76744837fb`). The prop map of `Count.view.json` SHALL map `count` to the field `count` (`fld_ef085a2e-22ef-4409-bac4-9cd5648d0705`). The prop map of `views/react/Sprite.view.json` SHALL map `image` to the field `image` of the component type `Sprite`.

#### Scenario: The prop maps

- **WHEN** a test reads `views/react/ClearColor.view.json`, `views/react/Count.view.json`, and `views/react/Sprite.view.json`
- **THEN** the first has the prop map `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`, the second has the prop map `{ "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" }`, and the third maps `image` to the ID `SPRITE_IMAGE_FIELD` of the root entry

#### Scenario: A new label of the count

- **WHEN** the label of the field `count` of the component type `Counter` changes to `Total`, and the React renderer draws a `Counter` component with the value `42`
- **THEN** the view `Count` gets the prop `count` with `42`, and it shows the text `Count 42`

### Requirement: The sample product has scripts

The folder `scripts/` of the sample product SHALL hold the scripts `Color` and `Count`, each with a sidecar that has a prop map, and the generated files `Color.script.gen.ts` and `Count.script.gen.ts`. The sidecar of `Color` SHALL map `color` to `fld_694d6cb2-97e8-444e-961e-aa76744837fb`. The sidecar of `Count` SHALL map `count` to `fld_ef085a2e-22ef-4409-bac4-9cd5648d0705`. The root entry SHALL NOT import a script.

#### Scenario: The sidecars

- **WHEN** a test reads `scripts/Color.script.json` and `scripts/Count.script.json`
- **THEN** the first has the component type `ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512` and the prop map `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`, and the second has the component type `ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d` and the prop map `{ "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" }`

#### Scenario: The generated files are current

- **WHEN** a test runs the generator of the script types with `check: true` on `scripts/` and the definitions of `model/`
- **THEN** each file has the status `current`

#### Scenario: The product construct runs the scripts

- **WHEN** the workbench names `nodejs/wishem/sample-product/scripts` as the product scripts, and a product construct gets three ticks
- **THEN** the count of the sample entity is three more than the count at the start, and the color is `#a16207`

### Requirement: The sample product has a PixiJS view

The folder `views/pixi/` of the sample product SHALL hold one PixiJS view, `Sprite`, with a sidecar of the kind `pixi` that attaches it to the component type `Sprite` and maps `image` to its field `image`.

#### Scenario: The sidecar

- **WHEN** a test reads `views/pixi/Sprite.view.json`
- **THEN** it has the kind `pixi`, the ID of the component type `Sprite`, and a prop map from `image` to its field `image`

### Requirement: The PixiJS view Sprite draws the image of an asset

The PixiJS view `Sprite` SHALL draw the image of the asset that the prop `image` names at the point (0, 0) of the viewport, with the size of the image in pixels, made smaller in proportion when it does not fit in the viewport. While a texture loads, the view SHALL keep the picture that it drew before. With no image, with an asset that has no enabled `Image` component, or with a texture that failed, it SHALL draw nothing.

#### Scenario: An image that is ready

- **WHEN** the view gets the asset of a 2 by 2 image whose texture is ready, in a viewport of 640 by 360
- **THEN** its display object is visible, has the texture, and is 2 by 2

#### Scenario: A large image

- **WHEN** the view gets an image of 1280 by 360 whose texture is ready, in a viewport of 640 by 360
- **THEN** its display object is 640 by 180

#### Scenario: A new image that loads

- **WHEN** the view drew one texture, and the texture of the new hash loads
- **THEN** the display object stays visible with the first texture and its size

#### Scenario: A texture that failed

- **WHEN** the texture of the hash failed
- **THEN** the display object is not visible and holds no texture of the cache

### Requirement: The React view Sprite draws the image of an asset

The React view `Sprite` SHALL draw an `img` element with the URL of the bytes of the asset that the prop `image` names, at most as wide as its container. When the load of a URL fails, the view SHALL draw nothing for this URL. It SHALL draw the image of a different URL, and of each URL of a new link.

#### Scenario: The image

- **WHEN** the view `Sprite` gets the prop `image` with an asset whose `Image` component has the hash `H1`
- **THEN** it draws one `img` element whose `src` is the URL of the bytes of `H1`

#### Scenario: A new version of the image

- **WHEN** the same asset gets the hash `H2`
- **THEN** the same `img` element has the URL of the bytes of `H2`

#### Scenario: An image that does not load

- **WHEN** the `img` element reports an error for the URL of `H2`, then the asset gets `H1`, and then `H2` again with a new link
- **THEN** the view draws nothing after the error, it draws the image of `H1`, and it draws an `img` element with the URL of `H2` of the new link

#### Scenario: An asset with no image

- **WHEN** the prop `image` has no value, or the asset does not exist, or its `Image` component is disabled or has no hash
- **THEN** the view `Sprite` draws nothing, and no error occurs

### Requirement: The sample product has the types of an image

The component type `Image` of the sample product SHALL have one field `bytes` of the type `bytes` that accepts `image/*`. The component type `Sprite` SHALL have one field `image` of the type `asset` that requires the component type `Image`.

#### Scenario: A sprite with an asset

- **WHEN** a person adds an asset with an `Image` component and a `Sprite` component with that asset to `state.json` of a copy of the model folder
- **THEN** the model is correct and has no warning

#### Scenario: A sprite with an asset that has no image

- **WHEN** the asset that the `Sprite` component names has no `Image` component
- **THEN** the validation gives the result that `wishem/core/model` gives for a required component type that the asset does not have

### Requirement: The sample product holds the fixture input-map

The package SHALL hold the fixture product `fixtures/input-map/` with `model/`, `scripts/`, and `views/`. The model SHALL hold the component type `Runner` with the fields `moveX`, `moveY`, `x` (numbers), `sword` (a boolean), `swings` (a number), and `pad` (a boolean), and one entity with one enabled `Runner` component. The views folder SHALL hold a React view of `Runner` and `Runner.input.json` with the direction `move` (the arrow keys; the D-pad and the left stick with the dead zone 0.25) and the button `sword` (`Space`; `FaceDown` and `FaceLeft`), for the event `player-input`. The view SHALL show `Controller ready` when `pad` is `true`.

#### Scenario: The fixture is correct

- **WHEN** a test validates the model of the fixture and reads `Runner.input.json`
- **THEN** the model is correct with no warning, and the input map names `RUNNER_TYPE`, the event `player-input`, and the values `moveX`, `moveY`, `sword`, and `gamepad`

### Requirement: The root entry exports the IDs of the fixture

The root entry SHALL export `RUNNER_TYPE`, `RUNNER_ENTITY`, `RUNNER_COMPONENT`, and the IDs of the six fields of the fixture, and no view and no Node.js API.

#### Scenario: The IDs

- **WHEN** a test compares the exported IDs with the files of the fixture
- **THEN** each ID is equal to the ID in the file

### Requirement: The script of the fixture puts the values into the fields

The script `Runner` of the fixture SHALL write `moveX`, `moveY`, and `sword` from the values of the event `player-input`, write `pad` as `true` only when the value `gamepad` is `true`, add 1 to `swings` when `sword` changes from `false` to `true`, and add `70 × moveX × ms / 1000` to `x` at each `time/advance`.

#### Scenario: 900 ms

- **WHEN** a hub with the scripts of the fixture gets `update/send` with `moveX` `1`, then 18 ticks of 50 ms, then `update/send` with `moveX` `0`
- **THEN** `x` is `63`

#### Scenario: A replay with no keyboard

- **WHEN** a test makes a new hub from the record of that hub with `createHub({ record })`
- **THEN** the fields of the `Runner` component are the same as in the first hub

#### Scenario: A replay of gamepad values

- **WHEN** a hub gets `update/send` with `{ moveX: 0.5, moveY: 0, sword: false, gamepad: true }`, ticks, `{ moveX: -1, moveY: 0, sword: true, gamepad: true }`, ticks, and `{ moveX: 0, moveY: 0, sword: false, gamepad: false }`, and a test makes a new hub from its record with no gamepad
- **THEN** the fields of the `Runner` component are the same as in the first hub, and `pad` is `false`
