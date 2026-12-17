# The guide of a Wishem project

This guide helps you to make a game in a Wishem project. It has two parts. Part 1 gives the steps of a first game in the page of the workbench. Part 2 gives the format of each file of the project.

To make a project, run `wishem new <folder>`. To start the workbench, go into the folder and run `wishem workbench`.

## Part 1: Make a game in the page

The steps of this part use only the page. Each step names a control by its label and gives the result that you see. The code of the script and of the view is in part 2, in the blocks `Player.ts` and `Player.tsx` of the section "The example game".

1. Run `wishem new my-game`. Run `cd my-game`. Run `wishem workbench`. Open the address that the command prints in a browser. Result: the page shows the text `No entities yet.` and the button `Create entity`.
2. Select `Create entity`. Result: the list `Entities` shows one entity, and the inspector shows the heading `No components`.
3. Select `New component type`. Type `Player` in the field `Label`. Select `Create`. Result: the panel `Component type Player` opens and shows `No fields`.
4. Make four fields, one after the other, with the labels `x`, `move`, `coinX`, and `score`. For each field, select `Add field`, type the name in the field `Label`, select `number` in the select `Type`, and select `Add`. Result: the panel shows `x · number`, `move · number`, `coinX · number`, and `score · number`.
5. Select `Back to the product panel`. Select the entity in the list `Entities`. In the select `Component type`, select `Player`. Select `Add component`. Result: the inspector shows the component `Player` with its four fields.
6. In the inspector, select the button `Player`. In the panel, select the tab `Code`. Select `New script`. Result: the page shows `Made scripts/Player.ts.`, and the editor has the focus.
7. Press `Ctrl+A` in the editor. Type the code of the block `Player.ts` of part 2. Press `Ctrl+S`. Result: the page shows `Saved.`
8. Select `New view`. Result: the page loads again, the panel stays open, and it shows `Made views/Player.tsx.` Press `Ctrl+A` in the editor. Type the code of the block `Player.tsx` of part 2. Press `Ctrl+S`. Result: the page shows `Saved.`
9. Select `Back to the product panel`. Reload the page in the browser, so that the stage shows the new view. In the toolbar `Product controls`, select `Run`. Result: the state is `Running`. The stage shows `Score 0`, the button `Player`, and the text `Coin`.
10. Click the stage. Hold the key `ArrowRight`. Result: the button `Player` moves to the right. When it reaches the coin, the score grows by 1: the stage shows `Score 1`, and the coin moves to a new place. When you hold the key, the player can reach the new coin, and the score grows again. Release the key.

## Part 2: The files of the project

Part 2 gives the layout of the project and the format of each file. The last section is a full game. Each file of the game is one block, and the line `File:` before the block gives its path.

### The layout of the project

A new project has these files and folders:

```text
README.txt                   the next commands, with the paths of the project
PROJECT-GUIDE.md             this guide
.gitignore                   .wishem/, build/, and node_modules/
pnpm-workspace.yaml          the pnpm workspace of the project
workbench/                   the model, the scripts, and the views of the workbench
product/package.json         the packages of the product scripts
product/model/definitions/   the component types of the product
product/model/state.json     the entities of the product
product/scripts/             the scripts of the product
product/views/react/         the React views of the product
product/tests/               the kept play-tests of the product
```

You write the files of the folder `product/`. Do not edit the folder `workbench/`, the folder `.wishem/`, or a file `<Name>.script.gen.ts` or `<name>.view.gen.ts`. The workbench writes them.

### The IDs

<!-- shared: ids -->

Each ID has a prefix, an underscore, and a UUID in lowercase.

| Kind           | Prefix |
| -------------- | ------ |
| Component type | `ct`   |
| Field          | `fld`  |
| Entity         | `e`    |
| Asset          | `a`    |
| Component      | `c`    |

<!-- /shared -->

To make a new ID for a file that you write by hand, run `wishem id <kind>`. The kind is `entity`, `component`, `component-type`, `field`, or `asset`. The command prints one ID. It writes no file. Each run prints a different ID.

```bash
wishem id entity
```

### The model files

<!-- shared: model-files -->

- `definitions/<ID>.json`: one component type. The name of the file is the ID of the type. The file holds the `id`, the `label`, and the list `fields` of the type.
- `state.json`: the entities with their components and the values of their fields, in the list `entities`. It can also hold the list `assets`.

<!-- /shared -->

A definition file holds one component type. A field has an `id`, a `label`, and a `type`. Some types have more keys, for example `accept` for a `bytes` field and `smooth` for a `number` field.

The file `state.json` holds a list of entities. An entity has an `id`, the flag `enabled`, and a list `components`. A component has an `id`, a `type` (the ID of a component type), the flag `enabled`, and a record `fields`. The record `fields` maps a field ID to a value. A component can omit a field. The order of the entities and of the components is part of the model.

### The field types

A field has one of eleven types. The type of the field decides which values the field can hold.

<!-- shared: field-types -->

| Type             | Value                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `string`         | Text.                                                                                        |
| `number`         | A number.                                                                                    |
| `boolean`        | `true` or `false`.                                                                           |
| `reference`      | The ID of an entity of the model.                                                            |
| `reference-list` | A list of entity IDs, with no ID two times. The order is a value.                            |
| `bytes`          | A content hash: `sha256-` and 64 hexadecimal digits in lowercase.                            |
| `asset`          | The ID of an asset of the model.                                                             |
| `asset-list`     | A list of asset IDs of the model, with no ID two times. The order is a value.                |
| `image-list`     | A list of items with the keys `image`, `candidate`, and `notes`. See "The image-list field". |
| `component`      | The ID of a component of an entity or of an asset.                                           |
| `component-list` | A list of component IDs, with no ID two times. The order is a value.                         |

<!-- /shared -->

#### The image-list field

An `image-list` value is a list of items. An item has the key `image` (the content hash of an image), the optional key `candidate` (the ID of an asset), and the key `notes` (an object, `{}` is correct).

### A script and its sidecar

A script is code that runs in the running product. A script has handlers. A handler runs for an event of a component. It reads the props of the component, and it returns the props that it changes.

<!-- shared: script-files -->

- `<Name>.ts`: the code file. Its default export is an object of handlers.
- `<Name>.script.json`: the sidecar. It holds the `componentType` (the ID of one component type) and the prop map `props`.

<!-- /shared -->

The sidecar has the key `componentType` and the prop map `props`. The prop map is in "The prop map".

The default export is an object. Each key is the name of an event: `time/advance` (a tick of the clock) or a custom name that a view sends. A handler has two arguments, `props` and `context`. The object `context.event` is the event. For a custom event, `context.event.values` has the values that the view sent. A handler returns an object with the props that it changes, or `undefined`.

- A handler is a pure function. Use only the props, the context, and constants.
- Use `random()` of the context. Never use `Math.random` or `Date.now`.
- Keep no state at module level. Keep state in a field of the component.
- Import types with `import type`. The types of the props are in `./<Name>.script.gen.js`, which the workbench writes.

### A view and its sidecar

A view draws one component. It is a React component.

<!-- shared: view-files -->

- `<name>.tsx`: the code file. Its default export is the React component.
- `<name>.view.json`: the sidecar. It holds `kind` (`react`), the `componentType`, and the prop map `props`.

<!-- /shared -->

A view gets one prop for each name of the prop map. A field with no value gives a prop with no value, so declare each prop with `| undefined`. A view also gets the prop `wishem`. The call `wishem.send(name, values)` sends a custom event to the script of the component type. The type of `wishem` is `ViewTools` of `@thrashplay/wishem-renderer-react`. A view imports only `react`, files of its folder, and types of `@thrashplay/wishem-renderer-react`.

<!-- shared: view-sidecar -->

```json
{
  "kind": "react",
  "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
  "props": { "title": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }
}
```

The entry `kind` names the renderer: `react`, `pixi`, or `godot`. A renderer ignores a sidecar of a different kind.
<!-- /shared -->

### The prop map

<!-- shared: prop-map -->

The entry `props` is the prop map. It maps the name of each prop to the ID of a field of the component type.

- A name matches `^[A-Za-z][A-Za-z0-9]*$`.
- Two names can map to one field.
- The empty map `{}` is correct.
- A sidecar with no prop map is an error.
- A view cannot use the names `wishem` and `key`.
- A name whose field the component type does not have gives a prop with no value, and a warning.

<!-- /shared -->

### The input map

<!-- shared: input-map -->

An input map gives the keys and the gamepad sources of the player. The file is `views/<Name>.input.json`, in the folder of the React views of the product. The name `<Name>` matches `^[A-Za-z][A-Za-z0-9]*$`. The workbench has no input map.

When a key changes a value, the game sends the custom event of the map to each enabled component of the component type. The handler of that event in the script of the type changes the fields. No view reads the keys.
<!-- /shared -->

<!-- shared: input-map-properties -->

The object has these properties. A different property is a problem, also in an action.

- `componentType`: the ID of the component type.
- `event`: the custom name of the event.
- `actions`: one action or more, by name. Each action has one of `button`, `axis`, or `direction`.

<!-- /shared -->

The example game of this guide has no input map. Its view reads the keys.

### A kept play-test

A kept play-test is a check that stays in the project. The file is `product/tests/<name>.playtest.json`. The name has lowercase letters, digits, and single hyphens. The keys of the file are:

- `rule`: one sentence that says what the test checks.
- `steps`: 1 to 200 steps. A step is `{ "set": { "component", "field", "value" } }`, `{ "send": { "component", "name", "values" } }`, or `{ "advance": { "ticks" } }`. `ticks` is an integer from 1 to 1000.
- `expect`: 1 to 50 values. Each has the number `step` (from 1, the position of an `advance` step), the ID `component`, the ID `field`, and the `value` that the field must have after that step.

A kept play-test names a component and a field by ID. It changes no file of the project. To run the kept play-tests, go into the project and run `wishem test`.

### The example game

The example is a player and a coin. The arrow keys move the player. When the player reaches the coin, the score grows by 1 and the coin moves to a new place. The game has one entity `Player` with one component of the type `Player`. The type has four fields with numbers: `x`, `move`, `coinX`, and `score`.

To use the example, write each block to its path in the project. Then run `wishem test`.

File: `product/model/definitions/ct_e46bb8f7-9f83-4a32-8bb6-f8bfa4025ae1.json`

```json
{
  "id": "ct_e46bb8f7-9f83-4a32-8bb6-f8bfa4025ae1",
  "label": "Player",
  "fields": [
    { "id": "fld_f81bda8e-7a80-4531-9b9e-72bb896bf07c", "label": "x", "type": "number" },
    { "id": "fld_a6eaad87-1ad0-40c6-a80c-35711a3cfa9e", "label": "move", "type": "number" },
    { "id": "fld_62a2e233-9d20-4608-b610-d2cdc0e73c79", "label": "coinX", "type": "number" },
    { "id": "fld_22218704-c9da-4f90-9451-f2ecc6ce8f09", "label": "score", "type": "number" }
  ]
}
```

The file `state.json` has the entity with its component. The values are the start values of the game.

File: `product/model/state.json`

```json
{
  "entities": [
    {
      "id": "e_31bc0b99-872a-47c8-89d3-f11630e03ba5",
      "enabled": true,
      "components": [
        {
          "id": "c_4de1ea33-31fa-4eba-a7a0-d5d54b02216a",
          "type": "ct_e46bb8f7-9f83-4a32-8bb6-f8bfa4025ae1",
          "enabled": true,
          "fields": {
            "fld_f81bda8e-7a80-4531-9b9e-72bb896bf07c": 20,
            "fld_a6eaad87-1ad0-40c6-a80c-35711a3cfa9e": 0,
            "fld_62a2e233-9d20-4608-b610-d2cdc0e73c79": 200,
            "fld_22218704-c9da-4f90-9451-f2ecc6ce8f09": 0
          }
        }
      ]
    }
  ]
}
```

The script has two handlers. The handler `move` stores the direction that the view sent. The handler `time/advance` moves the player at each tick. When the player is at most 12 from the coin, the score grows by 1 and the coin moves to a new place.

File: `product/scripts/Player.ts`

```ts
import type { Handlers } from './Player.script.gen.js'

const START_X = 20
const START_COIN = 200
const SPEED = 4
const WIDTH = 300
const REACH = 12

export default {
  move: (_props, { event }) => {
    const { direction } = event.values
    return { move: direction === -1 || direction === 1 ? direction : 0 }
  },
  'time/advance': ({ x, move, coinX, score }, { random }) => {
    const next = Math.min(Math.max((x ?? START_X) + (move ?? 0) * SPEED, 0), WIDTH)
    const coin = coinX ?? START_COIN
    const caught = Math.abs(next - coin) <= REACH
    return {
      x: next,
      coinX: caught ? Math.floor(random() * WIDTH) : coin,
      score: (score ?? 0) + (caught ? 1 : 0),
    }
  },
} satisfies Handlers<'move'>
```

The sidecar of the script maps each prop to a field.

File: `product/scripts/Player.script.json`

```json
{
  "componentType": "ct_e46bb8f7-9f83-4a32-8bb6-f8bfa4025ae1",
  "props": {
    "x": "fld_f81bda8e-7a80-4531-9b9e-72bb896bf07c",
    "move": "fld_a6eaad87-1ad0-40c6-a80c-35711a3cfa9e",
    "coinX": "fld_62a2e233-9d20-4608-b610-d2cdc0e73c79",
    "score": "fld_22218704-c9da-4f90-9451-f2ecc6ce8f09"
  }
}
```

The view draws the score, the button `Player`, and the coin. The button sends the event `move` when the player presses or releases an arrow key. The button must have the focus to get the keys. A click on the stage gives the focus to the button.

File: `product/views/react/Player.tsx`

```tsx
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  x: number | undefined
  coinX: number | undefined
  score: number | undefined
  wishem: ViewTools<Record<string, never>>
}

const DIRECTIONS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 }

const Player = ({ x, coinX, score, wishem }: Props) => (
  <div style={{ position: 'relative', height: 80 }}>
    <p>Score {score ?? 0}</p>
    <button
      type='button'
      style={{ position: 'absolute', top: 40, left: x ?? 20 }}
      onKeyDown={(event) => {
        const direction = DIRECTIONS[event.key]
        if (direction !== undefined && !event.repeat) {
          void wishem.send('move', { direction })
        }
      }}
      onKeyUp={(event) => {
        if (event.key in DIRECTIONS) {
          void wishem.send('move', { direction: 0 })
        }
      }}
    >
      Player
    </button>
    <span style={{ position: 'absolute', top: 40, left: coinX ?? 200 }}>Coin</span>
  </div>
)

export default Player
```

The sidecar of the view maps the props of the view to fields.

File: `product/views/react/Player.view.json`

```json
{
  "kind": "react",
  "componentType": "ct_e46bb8f7-9f83-4a32-8bb6-f8bfa4025ae1",
  "props": {
    "x": "fld_f81bda8e-7a80-4531-9b9e-72bb896bf07c",
    "coinX": "fld_62a2e233-9d20-4608-b610-d2cdc0e73c79",
    "score": "fld_22218704-c9da-4f90-9451-f2ecc6ce8f09"
  }
}
```

The kept play-test puts the player 10 from the coin and moves it to the right for one tick. The player moves 4, reaches the coin, and the score is 1.

File: `product/tests/coin.playtest.json`

```json
{
  "rule": "The player at 190 moves to 194 in one tick and takes the coin at 200, so the score is 1",
  "steps": [
    {
      "set": {
        "component": "c_4de1ea33-31fa-4eba-a7a0-d5d54b02216a",
        "field": "fld_f81bda8e-7a80-4531-9b9e-72bb896bf07c",
        "value": 190
      }
    },
    {
      "set": {
        "component": "c_4de1ea33-31fa-4eba-a7a0-d5d54b02216a",
        "field": "fld_62a2e233-9d20-4608-b610-d2cdc0e73c79",
        "value": 200
      }
    },
    { "send": { "component": "c_4de1ea33-31fa-4eba-a7a0-d5d54b02216a", "name": "move", "values": { "direction": 1 } } },
    { "advance": { "ticks": 1 } }
  ],
  "expect": [
    {
      "step": 4,
      "component": "c_4de1ea33-31fa-4eba-a7a0-d5d54b02216a",
      "field": "fld_f81bda8e-7a80-4531-9b9e-72bb896bf07c",
      "value": 194
    },
    {
      "step": 4,
      "component": "c_4de1ea33-31fa-4eba-a7a0-d5d54b02216a",
      "field": "fld_22218704-c9da-4f90-9451-f2ecc6ce8f09",
      "value": 1
    }
  ]
}
```
