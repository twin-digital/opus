# @thrashplay/wishem-renderer-react

The React renderer of Wishem. It draws React views from the joined state of a port of the hub. It also writes the TypeScript types of the props of the views.

The root entry uses no Node.js API, so it runs in a web browser. The generator is the separate entry `@thrashplay/wishem-renderer-react/view-types`. It runs in Node.js.

The package is private. React is a peer dependency. The package uses `@thrashplay/wishem-core` at run time. It uses `LinkClosedError` of `@thrashplay/wishem-hub` at run time.

## What the package does

- `Renderer` gets a port, a table of views, and an optional input port `input`. It reads the parts `store` and `tasks` of the joined state, and it draws one picture for each enabled component that has a view. The order is the order of the entities, and for one entity the order of its components. Two components of one type in one entity get two pictures. Each picture uses the view and the prop map of the component type, and the field values of its own component.
- With the prop `entities` (a list of entity IDs), `Renderer` draws at the top level only the entities of the list that it draws with no list, in the order of the entities of the part `store`. A held entity draws in the picture of its holder. A list with only a held entity draws nothing. With no prop, `Renderer` draws each top-level entity.
- `drawnEntities(views, model)` gives the IDs of the top-level entities that `Renderer` draws with no `entities`: each entity that is not held and has at least one enabled component with a view, in the order of the entities.
- `Renderer` draws nothing for a component with `enabled: false`, and nothing for each component of an entity with `enabled: false`. A held entity with `enabled: false` is drawn nowhere. A holder holds its entities also when the holder is disabled, so a disabled holder does not move its held entities to the top level.
- `Renderer` calls only `read` and `subscribe` of `port`. It calls `submit` of `input` only when a view calls its tools. It sends no input when it draws. It attaches no subsystem. It does not close a port.
- `Renderer` draws again only when the part `store` or the part `tasks` is a different object, and at each frame while a smooth value moves.
- `Renderer` draws a smooth value between two ticks. A `number` field with `smooth: true` that changes at the next tick (the part `time` has `ticks` plus 1) moves from the last value to the new value in the length of the tick. A tick that arrives during a blend queues its blend after the running blend (at most 3 blends; a fourth drops the oldest). A view gets the blended value at each frame. The part `store` always holds the new value. A rewind, a write with no tick, and a joined state with no part `time` give the new value at once.
- The prop `frames` of `Renderer` is a `FrameSource` (`now`, `request`, `cancel`). With no value, `Renderer` uses `browserFrames` (`performance.now()`, `requestAnimationFrame`, `cancelAnimationFrame`). `Renderer` asks for a frame only while a blend runs.
- A view with the same props is not called again. `Renderer` compares the view, the component, the definition, the prop map, the input port, the assets, the function `bytesUrl`, the part `tasks`, the blends, and each field value. The view of a holder is called again at each draw.
- `Renderer` wraps each picture in an element with the attributes `data-wishem-entity`, `data-wishem-component` (the ID of the component), and `data-wishem-component-type`. A view does not add them. The key of the element is the ID of the component.
- `Renderer` gives each view the prop `wishem` (see "The prop wishem").
- `Renderer` draws a held entity in the picture of its holder (see "Nested views").
- `Renderer` places a top-level entity that has an enabled `Position` component (the type with the ID `POSITION_TYPE_ID` of `@thrashplay/wishem-core`). It draws the wrappers of the entity in one `<div data-wishem-position="<entity>">` with `position: absolute`, `left: x`, and `top: y` in px. The label of the type does not matter, and a value that is not a finite number counts as 0. The box has no `z-index`: the later entity of the list is on top, and boxes paint above the views in the flow. An entity with no view has no box. An entity with no enabled `Position`, and a model with no definition of the type, draw in the flow as before. A held entity draws in the picture of its holder with no box. A change of the `Position` (add, remove, enable, disable) mounts the views of the entity again.
- `collectViews` builds the table of views from the sidecars and the view modules that the page loads.
- `guardViews` wraps each view of a table in an error boundary. A view that throws shows an error box in its place, and the guard writes one console line for each view file and message. The guard draws the view again when a field of its component changes. A page can give its own error box. `reportUnguarded` is the `onCaughtError` of the page's root: it writes only the errors that no guard caught.

## What the page does

The renderer knows no address, no link, no folder, and no workbench. The page, or the application, does these tasks:

- It makes the port, and the input port. It opens a link, or it makes a hub in the page and attaches an output subsystem and an input subsystem.
- It closes the ports and the link, and it connects again after a link ends.
- It holds the views and the sidecars, and it loads them.
- It holds the fixed content, such as the zero state, and the layout.
- It runs the generator, and it gives the definitions and the command.

## The sidecar

A view has a sidecar, `<name>.view.json`:

```json
{
  "kind": "react",
  "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
  "props": { "title": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }
}
```

This renderer uses the sidecars of the kind `react`. It ignores a sidecar of a different kind. The file `<name>.tsx` next to the sidecar holds the view as its default export.

The entry `props` is the prop map. It maps the name of each prop to the ID of a field of the component type. A name has only ASCII letters and digits, and starts with a letter. Two names can map to one field. The empty map `{}` is correct. `parseSidecar` gives no value for an entry `props` that is not correct.

A sidecar of the kind `react` with no prop map is an error: `collectViews` throws a `ViewCollectionError` that names the sidecar and tells the person to run the generator. No view is drawn. To write the map for a sidecar of a product, run this command from the root of the repository:

```bash
pnpm --filter @thrashplay/wishem-workbench-app generate --model <model folder> --views <views folder>
```

## The names of props

A view gets one prop for each name of the prop map, in the order of the map. The value is the value of the field that the map gives for that name. A label never gives the name of a prop, and a change of a label does not change the props. A field that the map does not name gives no prop.

- A name whose field the definition does not have gives the prop with no value, and the warning `field-not-defined`.
- The names `wishem` and `key` are reserved (`RESERVED_PROP_NAMES`). A reserved name in the map gives no prop, and the warning `reserved-name`.
- `viewWarnings` also reports a sidecar whose component type has no definition (`component-type-not-defined`).

The label rule (`fieldName`, `propNames`, `newPropMap`, `mappedProps`, `isPropName`) is in `@thrashplay/wishem-core`. This package calls it with the reserved names `wishem` and `key`.

`mappedProps` gives the names of a map with their fields and the problems of the map. `newPropMap` makes the map of a new sidecar from the labels with `fieldName` and `propNames`: it gives the problems of a label (an empty name, a name that starts with a digit, a reserved name, the same name of two fields).

## Nested views

The prop of a `reference` field is the picture of the entity that the field names: one wrapper for each enabled component of that entity that has a view, in the order of its components. The picture of an entity with `enabled: false` draws nothing. The view decides where it puts the picture. The prop has no value when the component omits the field. The picture draws nothing when the entity has no component with a view.

The prop of a `reference-list` field is a list with one picture for each ID of the value, in the order of the value. Item `i` is the picture of the ID at index `i`. Each picture is in a fragment with the ID of its entity as key. The prop is an empty list for an empty value, and has no value when the component omits the field. An item whose entity is on the path from the top level is `null`.

```tsx
const ListView = ({ first }: Props) => <section>{first}</section>
```

An entity is held when a `reference` field or a `reference-list` field of a component of a different entity names it, and the component type of that component has a view. The renderer draws a held entity only in the picture of its holder, and not at the top level. An entity with two holders is drawn in the place of each holder. A reference or list in a component type that has no view holds nothing. The `wishem` of a held view sends its inputs for the held entity.

A cycle of references draws each entity one time on its path. When a reference or an item of a list names an entity that is already on the path from the top level, the renderer draws nothing for it. An entity that names itself is a cycle. `holdWarnings` gives one `reference-cycle` warning for each such reference, and `Renderer` writes it to the console with the other warnings. The renderer writes the warnings again only when the set of warnings changes. The renderers of one port write one set of warnings one time, also a renderer that mounts later.

## The prop wishem

Each view gets the prop `wishem` with seven functions and the value `task`. The functions `setField`, `send`, `submit`, and `stopTask` send:

- `wishem.setField(name, value)` sends one `store/set-field` input for the field that the prop map gives for that name, in the component of the view (the ID of that component). The view states no ID. A name that the map does not have, a reserved name, and a name whose field the definition does not have give the outcome `invalid`, and send no input.
- `wishem.send(name, values)` sends one `update/send` input with the ID of the component of the view, the name, and the values. The view states no ID. `values` is optional, for example `wishem.send('move', { x: 1, y: 0 })`. With no `values`, the payload has no key `values`. A name that is not a custom name (`isCustomEventName` of `@thrashplay/wishem-scripts`) gives the outcome `invalid` with a problem that names the name, and sends no input. Values that are not correct (`eventValuesProblem` of `@thrashplay/wishem-scripts`) give the outcome `invalid` with the problem of that check, and send no input.
- `wishem.submit(input)` sends the input as it is.
- `wishem.stopTask()` sends one `tasks/stop` input with the ID of the component of the view. A task that does not work gives the refusal of the task subsystem.

The value `task` and the functions `assetComponent`, `bytesUrl`, and `taskOf` read. They send no input and no request:

- `wishem.task` is the `TaskView` of the component of the view, from the part `tasks` (`taskView` of `@thrashplay/wishem-core`). A component with no entry, and a construct with no part `tasks`, give `IDLE_TASK`.
- `wishem.taskOf(component)` gives the `TaskView` of the component with that ID. It gives no value when the argument is not a string. It throws no error.

- `wishem.assetComponent(asset, componentType)` gives the first enabled component of that type in the enabled asset with that ID, from the assets of the part that the renderer draws. It gives no value when the argument is not a string, when no asset has the ID, when the asset is disabled, or when it has no enabled component of the type. It throws no error.
- `wishem.bytesUrl(hash)` gives the URL that `bytesUrl` of the port gives for the hash. The port is `PortReader`: `read`, `subscribe`, and the optional `bytesUrl` (a remote port of a link has it). It gives no value when the argument is not `sha256-` and 64 lowercase hexadecimal digits, when the port has no `bytesUrl`, when the port throws, or when the result is not a string. The renderer makes one function for each port. A new port gives a new function.

Each call gives a promise that never rejects. The promise resolves to an `InputOutcome`:

- `{ ok: true, seq }`: the hub accepted the input.
- `{ ok: false, reason, problems }`: the hub refused the input. The `reason` is `not-permitted`, `not-running`, `unknown-type`, or `invalid`. `not-permitted` also means that the renderer has no `input`.
- `reason: 'unknown'`: the link ended before the result. The hub can have accepted the input or not. The renderer does not send the input again.
- `reason: 'failed'`: the hub failed to apply the input.

`wishem` is the same object while the component, the definition, the prop map, the input port, the read port, the list of assets, and the part `tasks` do not change. A new list of assets or a new part `tasks` gives a new object with the same `bytesUrl`. Two components of one type get two different objects. A call goes to the input port of the time when the view got `wishem`. The renderer keeps no state of an input.

```tsx
const AppBarView = ({ title, wishem }: Props) => (
  <button type='button' onClick={() => void wishem.setField('title', 'Wishem studio')}>
    {title}
  </button>
)
```

`stubViewTools` gives a `wishem` for a test of a view, with no hub, no port, and no renderer. It records each call that sends in `calls`.

```tsx
const { tools, calls } = stubViewTools<Values>({ ok: false, reason: 'not-running', problems: [] })
render(<AppBarView title='Wishem' wishem={tools} />)
// ...the person changes the title
expect(calls).toEqual([{ kind: 'setField', name: 'title', value: 'Wishem studio' }])
```

A call of `wishem.send('reset-title')` records `{ kind: 'send', name: 'reset-title' }`. A call of `wishem.send('move', { x: 1, y: 0 })` records `{ kind: 'send', name: 'move', values: { x: 1, y: 0 } }`. The stub records a copy of the values, and does not check them. A call of `wishem.stopTask()` records `{ kind: 'stopTask' }`.

The argument of `stubViewTools` is an outcome, or a function that gives an outcome or a promise for a call. With no argument, the outcome is `{ ok: true, seq: <number of the call> }`.

The second argument `images` (`StubImages`) gives the functions `assetComponent` and `bytesUrl`. Each default gives no value. The stub does not record their calls.

```ts
const { tools } = stubViewTools(undefined, {
  assetComponent: () => component,
  bytesUrl: (hash) => `/bytes/${String(hash)}`,
})
```

The third argument `tasks` (`StubTasks`) gives `task` (default: `IDLE_TASK`) and `taskOf` (default: no value). The package exports `IDLE_TASK` and the type `TaskView`.

```ts
const { tools } = stubViewTools(undefined, undefined, { task: { ...IDLE_TASK, status: 'working' } })
```

`sendInput(input, message)` gives the same outcome rule to code that is not a view. It sends the input to an input port and gives an `InputOutcome`. The promise never rejects. When `input` is `undefined`, the outcome is `not-permitted`.

```ts
const outcome = await sendInput(port, { type: 'time/set-running', payload: true })
if (!outcome.ok) {
  console.warn(outcome.reason)
}
```

## The input map

An input map gives the values of an event from the keys and the gamepad that the player holds. It is the file `<Name>.input.json` of a product views folder. `<Name>` has only ASCII letters and digits, and starts with a letter.

```json
{
  "componentType": "ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14",
  "event": "player-input",
  "actions": {
    "move": {
      "direction": { "left": ["ArrowLeft"], "right": ["ArrowRight"], "up": ["ArrowUp"], "down": ["ArrowDown"] }
    },
    "sword": { "button": ["Space"] }
  }
}
```

- `componentType` is the ID of a component type. A component type has at most one input map.
- `event` is a custom name (`isCustomEventName` of `@thrashplay/wishem-scripts`).
- `actions` maps each action name to one action. Each slot of an action is a list of one key name or more.

| Action                                               | Values                                               |
| ---------------------------------------------------- | ---------------------------------------------------- |
| `{ "button": keys }`                                 | `<action>`: `true` while a key is held, else `false` |
| `{ "axis": { "negative", "positive" } }`             | `<action>`: `-1` or `1` for one side, else `0`       |
| `{ "direction": { "left", "right", "up", "down" } }` | `<action>X` and `<action>Y`, each from `-1` to `1`   |

The y axis of a direction points down. A diagonal gives `Math.SQRT1_2` in each of the two values, with its sign.

The rules:

- A key name is a `KeyboardEvent.code` of the set `KEY_NAMES`: a position of the keyboard, not a character. `Tab`, `Escape`, the function keys, and the `Meta` keys are not in the set.
- A key is in one place of the map only.
- A map has one action or more.
- A value name is in one action only. For example, a button `moveX` and a direction `move` cannot be in one map.
- A value name has only ASCII letters and digits, starts with a letter, and has at most 32 characters.
- A map gives at most 16 values.
- The map, an axis, a direction, and an action have no unknown key.

### The gamepad sources

An action can have the optional member `gamepad` next to its keys. The keys stay required.

```json
{
  "move": {
    "direction": { "left": ["ArrowLeft"], "right": ["ArrowRight"], "up": ["ArrowUp"], "down": ["ArrowDown"] },
    "gamepad": {
      "left": ["DpadLeft"],
      "right": ["DpadRight"],
      "up": ["DpadUp"],
      "down": ["DpadDown"],
      "stick": "Left",
      "deadZone": 0.25
    }
  },
  "sword": { "button": ["Space"], "gamepad": { "buttons": ["FaceDown", "FaceLeft"] } }
}
```

| Action    | Members of `gamepad`                                                                              |
| --------- | ------------------------------------------------------------------------------------------------- |
| Button    | `buttons`: a list of button names                                                                 |
| Axis      | `negative`, `positive` (button names), `stick` (`LeftX`, `LeftY`, `RightX`, `RightY`), `deadZone` |
| Direction | `left`, `right`, `up`, `down` (button names), `stick` (`Left`, `Right`), `deadZone`               |

- A button name is one of `GAMEPAD_BUTTONS`, in the order of the indexes 0 to 15 of the standard mapping: `FaceDown`, `FaceRight`, `FaceLeft`, `FaceUp`, `ShoulderLeft`, `ShoulderRight`, `TriggerLeft`, `TriggerRight`, `Select`, `Start`, `StickLeft`, `StickRight`, `DpadUp`, `DpadDown`, `DpadLeft`, `DpadRight`. A name is a position, not a label. A button is pressed when the browser gives `pressed` `true`.
- `gamepad` has at least one source and no unknown member. A button and a stick are in one place of the map only (`Left` uses `LeftX` and `LeftY`).
- A dead zone is a number from 0 to less than 1 (default `DEFAULT_DEAD_ZONE`, 0.25), and needs a stick.
- A map with a gamepad source has no action `gamepad`. It gives the boolean value `gamepad` after the values of the actions: `true` while the subsystem reads a gamepad, `false` in `releasedValues`. It counts in the limit of 16 values. A map with no gamepad source does not give it.

The value of a stick:

- Inside the dead zone the value is 0. Outside it, the value is scaled from the edge of the dead zone to 1. A direction uses the length of the stick vector, so a diagonal keeps its angle (a full diagonal gives `0.75` in each part).
- The scaled value goes to the nearest step of `STICK_STEP` (1/8). A step changes only when the scaled value is more than 5/64 from the last step of that stick (`StickSteps`, made by `stickSteps`).
- `axisValue(value, deadZone, last)` and `stickValue(x, y, deadZone, last)` give these values for one stick.

The order of the sources: for an axis and a direction, the value comes from the first source that is not zero, in the order keys, gamepad buttons, stick. A direction takes both values from the first source whose vector is not (0, 0). A button is `true` when one of its keys or gamepad buttons is pressed.

The entry `@thrashplay/wishem-renderer-react/input-map` uses no React and no DOM, so Node.js code can import it. The root entry has the same exports.

```ts
import { actionValues, collectInputMaps } from '@thrashplay/wishem-renderer-react/input-map'

const { maps, problems } = collectInputMaps({ 'views/Runner.input.json': text })
const values = maps.map(({ map }) => actionValues(map, { keys: new Set(['ArrowRight']) }))
// [{ moveX: 1, moveY: 0, sword: false }]
```

- `inputMapProblems(value)` gives the problems of the content of one map, each with a `message` and a `path`. It reads no model and no other map.
- `valueNames(map)` gives the names of the values, in the order of the actions, with `X` before `Y`.
- `actionValues(map, { keys, gamepad }, sticks)` gives all the values for the held keys and the snapshot of a gamepad (`GamepadSnapshot`: `buttons` and `axes` of the standard mapping). `sticks` is the result of `stickSteps(map, gamepad, last)` of the last frame. `releasedValues(map)` gives the values with no held key and no gamepad.
- `usesGamepad(map)` is `true` when an action has a gamepad source. `valueNames(map)` ends with `gamepad` then.
- `collectInputMaps(files)` takes the JSON text or the parsed value of each file by its path. It ignores a file that does not end with `.input.json` (`INPUT_MAP_SUFFIX`). `maps` holds the correct maps in the order of their names. `problems` holds each problem of each other map, with its name. A second map of a component type has a problem, also when the first map is not correct. A file with a name that is not valid owns no component type.

## The player input subsystem

The player input subsystem is the input subsystem of a page. It reads the keys of the input maps and sends their values to the hub. The page gives it the element that takes the keys, the maps, a port that reads the part `store`, and an input port.

```ts
const stop = attachPlayerInput({ element, maps: maps.map(({ map }) => map), port, input })
```

A React page uses the hook `usePlayerInput(element, maps, port, input)`. It starts the subsystem when the element, the port, and the input exist and `maps` is not empty. A new element, list of maps, port, or input stops the subsystem and starts it again. Keep `maps` the same list while the maps do not change.

```tsx
const [element, setElement] = useState<HTMLElement | null>(null)
usePlayerInput(element, maps, port, input)
return <div ref={setElement} tabIndex={0} />
```

The values:

- The subsystem reads the keys while the element, or an element in it, has the focus. It does not read the time.
- When a key changes a value of a map, it sends one `update/send` with the event name and all the values of the map. A key that changes no value sends nothing. A keydown of a held key, such as a key repeat, sends nothing.
- A key that the player held before the focus came counts from its next keydown.
- The input goes to each enabled component of the component type in the part `store`, in the order of the entities and of their components. With no such component, the subsystem sends nothing, and it keeps the held keys.
- The subsystem does not wait for the result of one send before the next.

The gamepad:

- When a map has a gamepad source, the subsystem reads the gamepads at each animation frame while the element holds the focus and the page is visible. It reads the first connected gamepad with the standard mapping, by index, and looks up `navigator.getGamepads()` at each frame.
- It sends an event only when a value changes. A stick that stays at one position sends one event.
- A gamepad with another mapping is not read. The subsystem writes one `console.warn` line for each `id`: `wishem: the gamepad "<id>" has no standard mapping. The player input does not read it.` A `navigator.getGamepads` that throws gives no snapshot and one `console.warn` line.
- When the gamepad goes away, the subsystem sends one event with the values of the held keys, the released values of the gamepad sources, and `gamepad` `false`.
- A key event uses the snapshot and the stick steps of the last frame. It does not change the memory of the sticks.

The loss of the focus:

- The subsystem forgets the held keys when the focus moves out of the element, when the window loses the focus, when the page is hidden, and when the subsystem stops. The function that `attachPlayerInput` returns stops it.
- If a value was not at its released value, the subsystem then sends the released values one time.

The other keys:

- For a key of a map, the subsystem calls `preventDefault` at `keydown` and at `keyup`, so the key does not scroll the page. It does not stop the propagation. It does not call `preventDefault` for an event that it ignores.
- It leaves each other key alone, so `Tab` moves the focus.
- It ignores a key event of an `input`, a `textarea`, a `select`, or an element that a person can edit.
- It ignores a key event whose default action is already prevented. A view that calls `preventDefault` at the `keydown` of a key keeps that key.
- It ignores a keydown with the Meta modifier, and a keydown with the Control modifier and no Alt modifier, except a keydown of `ControlLeft` or `ControlRight`, so the browser keeps its shortcuts. A keydown with Control and Alt (an AltGr key) acts. While the player holds Control with no Alt, the other keys of a map do not act.
- A keyup of a held key always releases the key and sends the change, also when the subsystem ignores the event.
- On macOS, the browser can send no `keyup` for a key that the player releases while Meta is down. The key stays held until its next keyup, or until the focus leaves.

A refused send gives one `console.error` line `wishem: the player input was not sent: <reason>`. The reason is the `reason` of an `InputOutcome`. The subsystem keeps the held keys, and the next change sends all the values again.

## The fake gamepad

`test-support/fake-gamepad.js` is a plain browser script with no import. It defines `navigator.getGamepads` and `globalThis.wishemFakeGamepad`. A Playwright test loads it with `page.addInitScript({ path })`. A person pastes its text into the console of the developer tools.

```ts
wishemFakeGamepad.connect() // index 0, mapping 'standard'
wishemFakeGamepad.set({ axes: [1, 0, 0, 0], pressed: ['FaceDown'] }) // LeftX, LeftY, RightX, RightY
wishemFakeGamepad.disconnect()
```

`connect` takes `{ index, mapping, id }`. `set` keeps the member that it does not get. `set` before `connect` throws, and so does a button name that does not exist.

## The generator

`generateViewTypes` writes `<name>.view.gen.ts` next to each sidecar of the kind `react`. The members follow the prop map of the sidecar, in the order of the map. The comment of a member names the current label of its field, so a new label changes only the comment. The file exports the type `Values`, with the type that `setField` takes for each field, and the type `Props`, with the type of each prop and the member `wishem: ViewTools<Values>`. A field of the type `string`, `number`, or `boolean` has that type. A `reference` field has the type `string` in `Values` (the ID of an entity) and the type `ReactNode` in `Props` (the picture of the entity, see "Nested views"). A `reference-list` field has the type `readonly string[]` in `Values` and the type `readonly ReactNode[] | undefined` in `Props`. A `bytes` field has the type `string` in `Values` (the content hash) and the type `string | undefined` in `Props`. An `asset` field has the type `string` in `Values` (the ID of an asset) and the type `string | undefined` in `Props`. An `asset-list` field has the type `readonly string[]` in `Values` (the IDs of assets) and the type `readonly string[] | undefined` in `Props`. An `image-list` field has the type `readonly { readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }[]` in `Values` and the same type with `| undefined` in `Props`. The renderer gives the hash, the ID, or the list as it is, and the file does not import `ReactNode` for it. The view reads each asset with `wishem.assetComponent`. A `component` field has the type `string` in `Values` (the ID of a component) and the type `string | undefined` in `Props`. The renderer gives the ID as it is, and holds no entity for it. A `component-list` field has the type `readonly string[]` in `Values` (the IDs of components) and the type `readonly string[] | undefined` in `Props`. The renderer gives the list as it is, and holds no entity for it. A sidecar whose component type has no definition gets `Props` with only `wishem`, and `Values` with no member.

```ts
import { generateViewTypes, viewTypesLines } from '@thrashplay/wishem-renderer-react/view-types'

const result = await generateViewTypes({
  definitions,
  views: '/absolute/path/to/views',
  command: 'pnpm --filter my-product generate',
})
viewTypesLines(result).forEach((line) => console.log(line))
```

The generator also writes the prop map of a new sidecar. A sidecar of each kind (`react`, `pixi`, `godot`) that has no entry `props`, and whose component type has a definition, gets a map with one name for each field, in the order of the fields. The names come from the labels with `newPropMap`. The generator keeps the other entries of the sidecar in their order, and writes the file as JSON with an indent of two spaces. The result lists the sidecar as a file with the status `changed` and the new names in `addedProps`. A second run changes no file.

The generator never changes a prop map that exists, also after a new label, a new field, or a removed field. For a name whose field the definition does not have, it gives a warning, and the types have no member for that name. For a field that the map does not name, it gives a warning that tells the person to add a name to `props`.

A new map with a label that gives no usable name is an error, and the generator writes no map and no generated file for that sidecar. The labels that give no usable name are: an empty name (for example `???`, #664), a name that starts with a digit, a reserved name (`wishem` or `key`), and two fields of one component type with the same name. A map that is not correct, and a reserved name in the map of a `react` sidecar, are errors. A sidecar with no definition gets no map and a warning. With `check`, a sidecar with no map is not current, and the generator changes no file. The generator writes a sidecar only when the file did not change after it read the file. Otherwise it gives an error, and the next run writes the map.

The option `command` is the text in the header of each generated file: `// To write this file again: <command>`. The option `check` changes no file and marks each file that is not current. The option `types` has the default `true`. With `types: false`, the generator writes only the prop maps of the sidecars, as it does with `types: true`. It writes, changes, and removes no `.view.gen.ts` file, and the result names none. A React sidecar with no `props` whose component type has no definition gives the warning `<sidecar>: the component type <id> has no definition, so the prop map is not written`. With `check` and `types: false`, a sidecar with no `props` is not current, and no file changes. `viewTypesLines` gives one line for each warning, each error, and each file that is written, changed, removed, or not current.

`viewSidecarTypes(file, text, definitions, command)` makes the generated file of one sidecar in memory. `file` is the name of the sidecar file, and `text` is its text. The generator calls it, so the text is the text that the generator writes. It returns `SidecarTypes` and the `kind` of the sidecar:

- `text`: the text of the generated file. A sidecar of a kind other than `react` has no text. A `react` sidecar with no definition has the text of the empty type.
- `props`: the prop map. With no `props` in the sidecar, `props` is the map of the labels, and `isNewMap` is `true`. With no definition, `props` has no value.
- `componentType`: the component type of the sidecar, when the sidecar names one.
- `hasDefinition`: `false` for an error in the sidecar, or for a component type with no definition. A component type with no definition gives no warning in the result.
- `errors` and `warnings`: the texts of the generator.
- `unnamedFieldWarnings`: one text for each field that the prop map does not name. The generator reports these texts. The check does not.

## Example

```tsx
import { createRoot } from 'react-dom/client'
import { createStore } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { collectViews, Renderer } from '@thrashplay/wishem-renderer-react'

const hub = createHub({ subsystems: [createStore({ model })] })
hub.start()
const port = hub.attach({ id: 'screen', kind: 'output' })
const input = hub.attach({ id: 'screen-input', kind: 'input' })
const views = collectViews(
  import.meta.glob('./views/*.view.json', { eager: true }),
  import.meta.glob(['./views/*.tsx', '!./views/*.test.tsx'], { eager: true }),
)

createRoot(document.getElementById('root')!).render(<Renderer port={port} input={input} views={views} />)
```

The same `Renderer` takes the remote ports of a link: `const link = await openLink(channel, [{ id: 'screen', kind: 'output' }, { id: 'screen-input', kind: 'input' }])`, then `port={link.ports.screen}` and `input={link.ports['screen-input']}`.

`src/readme-example.test.tsx` runs this code with view modules that the test gives.
