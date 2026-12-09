# Design

## Context

- After #1446, `update/send` carries `values` (`EventValues`: at most 16 values, each a number, a text, or a boolean; a name matches `^[A-Za-z][A-Za-z0-9]*$` with at most 32 characters). `eventValuesProblem` and `EVENT_VALUE_LIMITS` are in `scripts/src/custom-event.ts`. `update/send` refuses a disabled component (`update/src/send.ts`). The handler of a custom name runs at once, also while the time is paused.
- The part `code` of `core` already accepts `views/<Name>.input.json`: a `.json` file is a code file of the views folder. The code storage of `host-nodejs` keeps it in the part `product-code`, and the workbench page reads that part through its link (`usePart(port, 'product-code')`, as `ComponentTypeTool` does).
- The stage (`workbench-app/src/tools/RunTool.tsx`) draws `play` with `Renderer` in `StageFrame`. Its input port (`createStageInput`) takes only `update/send` and `tasks/stop` and sends each to `play` as `constructs/send`. `StageFrame` gets `tabIndex` `0` only when the picture overflows and holds no focusable element.
- The product views of the stage come from `/@wishem/product-views.json` (only `.view.json` pairs). The page of a build gets its views from the virtual module `virtual:wishem-product-views` of `product-build/src/build/page-config.ts`, which reads only `.view.json` files.
- `ProductPage` shows a cover with `Start` while the time is paused. While the cover shows, the element of the views (`#root-views`, `tabIndex` `-1`) is `inert`, the button has the focus, and the button stops the propagation of its key events. After the start, the focus goes to `#root-views`.
- The code checker of the agent (`agent/src/check/`) reads the default export of a script with the TypeScript compiler API (`default-export.ts`) and runs no code of the designer.
- The view-api guide example `Pad` reads the arrow keys in a view. This is the logic that the input map replaces.

## Goals / Non-Goals

**Goals:**

- One input subsystem for the stage and for the page of a build, in `renderer-react`.
- An input map that the designer and the agent can read and change in one file, and that a change applies live on the stage.
- A record that holds only `update/send` inputs, so that a replay or `playTest` gives the same fields with no keyboard.

**Non-Goals:**

- The gamepad (#1573), the pointer, touch, a screen that changes the keys, full screen from an action, a key that stops the sound, and a declared type of the values.
- The PixiJS page and the Godot application. They keep their own key code.
- An input map of the workbench target. The workbench has no player.
- A check of the handler name by the builder. The builder checks the rules and the model; the agent check also checks the handler.

## Decisions

### D1: The input map file

The file is `views/<Name>.input.json` of the product views folder, next to the view sidecars. The name `<Name>` has the rule of a code name (`^[A-Za-z][A-Za-z0-9]*$`). Example (the fixture):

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

- Each slot of an action is a list of one key name or more. The issue asks for one key for each direction of an axis and a direction. A list is a superset of that form, and it lets a game use the arrow keys and `WASD` together.
- Values: a button gives `<action>` (boolean). An axis gives `<action>`: `-1` when only a `negative` key is held, `1` when only a `positive` key is held, else `0`. A direction gives `<action>X` and `<action>Y`: `x = right - left`, `y = down - up` (each `0` or `1`), and when both are not `0`, each is multiplied by `Math.SQRT1_2`. The `y` axis points down, as on the screen.
- The order of the values in an event is the order of the actions, and `X` before `Y`.
- Each value name is in one action only. A second action that gives the same name is a problem of the second action: `The value name "<value>" is in more than one action.`
- Each event holds all the values of the map. A handler reads the full state in each event, so it needs no memory of earlier events.
- Released values: `false` for a button, `0` for an axis and a direction.
- An unknown key at the top level or in an action is a problem. This finds a typing error such as `"buton"`.

### D2: Key names are positions (`KeyboardEvent.code`)

A key name is a `KeyboardEvent.code`, not a `KeyboardEvent.key`.

- A position works on each keyboard layout: `KeyW`, `KeyA`, `KeyS`, `KeyD` are the same four keys on a QWERTY and on an AZERTY keyboard. A character changes with the layout, with Shift, and with Caps Lock (`w` and `W`), so a held key could miss its release.
- The list `KEY_NAMES` holds: `KeyA`–`KeyZ`, `Digit0`–`Digit9`, `Numpad0`–`Numpad9`, `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight`, `Space`, `Enter`, `NumpadEnter`, `Backspace`, `ShiftLeft`, `ShiftRight`, `ControlLeft`, `ControlRight`, `AltLeft`, `AltRight`, `Minus`, `Equal`, `BracketLeft`, `BracketRight`, `Backslash`, `Semicolon`, `Quote`, `Backquote`, `Comma`, `Period`, `Slash`, `NumpadAdd`, `NumpadSubtract`, `NumpadMultiply`, `NumpadDivide`, `NumpadDecimal`.
- `Tab` and `Escape` are not in the list: `Tab` moves the focus (a person must always leave the stage with the keyboard), and `Escape` leaves a dialog and full screen. The function keys and `Meta` are not in the list: the browser and the system use them.
- The guide names the keys by position and gives the US label of each, for example "`KeyW` is the key W on a US keyboard".

### D3: Each enabled component of the type gets the event

When a value changes, the subsystem sends one `update/send` to each enabled component of the component type, in the order of the part `store` (entities, then components). A component of a disabled entity and a disabled component get nothing, because `update/send` refuses them.

- One component (the player) is the usual case, and it gets one input for each change.
- Two components of one type (two players with one keyboard, a group that moves together) each get the values. A script that wants only one of them reads a field.
- With no enabled component, the subsystem sends nothing, but it keeps the held keys, so a component that appears later gets the next change.

The alternative "only the first component" makes a silent choice that a designer cannot see. The alternative "one input with a list of components" needs a new input type.

### D4: One input map for each component type

A component type has at most one input map. A second map for the same type is a problem of the second map in the order of the file names: `The component type <id> already has the input map <Name>.` One map can hold each action of the type. Two maps would send two events for one key and make the order of the two events a rule. The builder and the stage (`collectInputMaps`) give this problem to the second map in the order of the file names. The agent check refuses a write when the code part has any other map of the type (D10 rule 3), so a write of the agent never makes a second map. When the state already has two maps of one type, the agent asks the designer to remove one file.

### D5: The pause and the focus

The player input subsystem does not read the time. It takes the keys while its element has the focus.

- On the stage, the keys work while the time is paused. A key changes the fields through its handler, and a step then moves the game. The program tests use this to hold a key for an exact number of ticks. A click on **Step** moves the focus out of the stage, so the held keys are released: this is the same rule as for each other loss of focus.
- On the page of a build, a pause shows the cover. The `Start` button takes the focus, so `#root-views` loses it, and the subsystem sends the released values one time. While the cover shows, `#root-views` is `inert`, so no key reaches it.
- The released values go out at `focusout` of the element when the new focus is outside the element, at `blur` of the window, at `visibilitychange` to `hidden`, and when the subsystem stops (a new map, an unmount). They go out only when a value is not released.
- A keydown of a key that the subsystem holds does nothing. This filters the key repeat of the system with no use of `event.repeat`, and a key that was held before the focus came is taken at its next keydown, also when that keydown is a repeat.

### D6: The keys that the subsystem leaves alone

- A key that is in no input map: the subsystem does nothing (no `preventDefault`).
- A key event whose target is an `input`, a `textarea`, a `select`, or an element with `isContentEditable`: nothing. A view can hold a text box.
- A key event with `defaultPrevented` `true`: nothing. A view that handles a key itself and calls `preventDefault` keeps that key. The subsystem listens in the bubble phase on its element, so the handler of the view runs first.
- For a key of a map: `preventDefault` on `keydown` and on `keyup`, so `Space` and the arrows do not scroll. The subsystem does not stop the propagation.
- A keydown with `ctrlKey` or `metaKey` `true`: nothing, except a keydown of `ControlLeft` or `ControlRight`. The shortcuts of the browser keep their keys. While Control is held, the other keys of the map do not act.
- A keyup of a key that the subsystem holds always releases the key and sends the change, also when its target is a text control or a view prevented it. The subsystem calls `preventDefault` on that keyup only when the rules above do not ignore the event.

### D7: The player input subsystem in renderer-react

The subsystem is a function of `renderer-react` with no React (`src/player-input.ts`), and a hook for the two pages in its own file (`src/use-player-input.ts`). Each input source of a page joins this one subsystem. It reads the part `store` through a `PortReader` and sends through an `InputPort`. It calls `submit` for each component in order and does not wait between two calls, so the order of the inputs is the order of the changes. A refused send gives one `console.error` line `wishem: the player input was not sent: <reason>` and changes no state.

`collectInputMaps` makes the table from the files. It takes texts or parsed objects by path, so the stage gives it the texts of the part `product-code`, and the page gives it the imported JSON objects. A map with a problem is not in `maps`; it is in `problems` with its name.

Node.js code (`agent` and `build-product.ts`) imports from `@thrashplay/wishem-renderer-react/input-map` (the package has the `./*` export), not from the root entry. `src/input-map.ts` imports no React and no DOM. The hook is not in `input-map.ts`.

### D8: The stage

- `RunTool` reads the part `product-code` of the workbench port and keeps `views/*.input.json`. It calls `collectInputMaps` in a `useMemo` on the part, so a write of the agent or a hand edit applies at once, with no reload.
- `StageFrame` gets the props `takesKeys` and `frameRef`. With `takesKeys`, the frame has `tabIndex` `0` and the focus look of a text control (see "UI"). `RunTool` sets `takesKeys` when the table has a map and the frame draws the product, and runs `usePlayerInput` with the element of `frameRef`, the stage port, and the stage input (`createStageInput`). A key of an input map does not scroll the stage. Each other key (for example PageUp, PageDown, Home, End) scrolls it.
- `StageFrame` gets `notes` (a list of lines) in place of `note`. `RunTool` gives the line of the link that is down first, then one line for each input map with a problem: `The input map <Name> is not correct: <first problem>`. All note lines are in one element below the picture (one element with a line for each note), because `fit()` measures only the next sibling of the picture box.
- The wish box is outside the stage frame, so a key typed there never reaches the subsystem.

### D9: The page of a build

- `page-config.ts` adds the virtual module `virtual:wishem-product-input-maps`. Its default export is `collectInputMaps(...)` of each `<Name>.input.json` of the views folder, imported as JSON. The bundle holds the maps; the page reads no file.
- `main.tsx` gives `ProductPage` the prop `inputMaps` (the `maps` of the table). `ProductPage` runs `usePlayerInput` on `#root-views` with the output port and the input port of its link.
- `buildProduct` runs `collectInputMaps` on the input map files of the views folder before it writes a file. Each problem of the table (name, JSON, rules, one map per type), and a component type of a map of `maps` that the model does not have, prints the line `wishem: the input map <Name> is not correct: <message>`. A problem stops the build with exit code 1, as the other checks of the build.

### D10: The agent tools and the check

- `checkScript` gives the handler names. `CodeCheck` gets `handlers?: readonly string[]`: the keys of the default export of a script, in the order of the code, from the same walk of `default-export.ts`. A view gives no `handlers`. When the default export reaches no object literal, the handler names are the required properties of its type, in the order of the type (a union gives only the names that each member requires). Such a script can get the problem `has no handler` also when it has the handler at run time: write the default export as an object literal. Only the object literal counts. A change of the value after the literal (an assignment of a key, `Object.assign`, `delete`, a second value of a `let`) is not seen.
- Each of the three tools first refuses a `name` that does not match `^[A-Za-z][A-Za-z0-9]*$` with the error result `The name "<name>" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.`, as the code tools do.
- `writeInputMap` then refuses, before the check, as the code tools do: a views folder that is only read; a name that differs only in case from an input map of the state (`The name <name> differs only in case from the input map <Other>. Use the name <Other>, or a different name.`); an entry of the disk at `views/<name>.input.json` that the state does not have (`The file views/<name>.input.json of the product is not in the state (for example a link, or a file that is not text or is too large), so the input map <name> was not written. Remove or rename the file, and write the input map again.`).
- `checkInputMap(target, name, inputMap)` gives the problems in this order, and stops after the first group that has a problem: (1) the rules of `inputMapProblems`; (2) the component type is in the model of the target; (3) a second map of the type in the code part (only a map whose name matches the name rule counts; a map with the same `name` is not a second map); (4) the script of the type (the script sidecar in the code part whose `componentType` is the type) exists, else `The component type <id> has no script. Write the script first.`; (5) the script has the handler `event`, from `handlers` of a check of the current script text with the code checker. A script check with problems still gives its handler names.
- The two tools give at most 50 problems (`MAX_PROBLEMS` of the code check), and `more`: the count of the problems that are not in the list.
- `writeInputMap` runs the same check, and then submits one `product-code/set-files` with `views/<name>.input.json` through the input of the wish session (`submit` of `tools/change.ts`). The text is `JSON.stringify(map, null, 2) + '\n'`, with the keys `componentType`, `event`, `actions` in this order. A text that equals the text of the part sends nothing and gives `ok` with `unchanged: true`.
- After the check, and before the input, `writeInputMap` reads the code part again. When the text of `views/<name>.input.json` already equals the new text, it sends nothing and gives `ok` with `unchanged: true`, also when a hand edit during the check made that text. Else, when the text of `views/<name>.input.json` differs from the text before the check, it sends no input and gives the error result `The input map <name> changed while the check ran, so it was not written. Read it again, and keep each hand edit.` A second map of the type that an input added during the check gives the problem of rule 3.
- `readInputMap(target, name)` gives `{ text, inputMap }` or the error result. `inputMap` is the parsed object, or no value when the text is not JSON.
- The target `workbench` gives the error result `The workbench takes no player input. An input map is only for the product.` for each of the three tools.
- The zod schema of `inputMap` is a plain object with any keys. The check gives the problems with their paths, so that the agent reads the same messages as the designer.
- The check reads the state before the input. A change of the script, its sidecar, or the model while the check runs does not stop the write. The result is the same state as a change just after the write (see "Failure Modes").

### D11: The guide and the system prompt

- `sidecars`: a new section "The input map" with D1, D2 (the list and the US labels), D3, D4, the limits, the three tools, the rule that the default export of the script is an object literal (D10), what to do when the check says `already has the input map` (write that map with its name, or ask the designer to remove the other file), and the `send` step of `playTest` with the values of the fixture.
- `view-api`: the section "A player input" says that the keys of the player go into an input map (topic `sidecars`), and a view sends `wishem.send` for a click or a pointer. The example `Pad` becomes a view with four buttons that send `move` with `{ x, y }` at `pointerdown` and `{ x: 0, y: 0 }` at `pointerup` and `pointerleave`. It keeps the requirement "The topic view-api gives the values of a custom event".
- System prompt: the rule of a player input says: "Put the keys of the player into an input map with `writeInputMap`, not into a view. Write the script with the handler first." The text of `wishem.send(name)` and `wishem.send(name, values)` applies only to a click or a pointer input of a view: the words "a key" leave the rule. The rest of the rule stays.

### D12: The fixture `input-map`

`sample-product/fixtures/input-map/` holds `model/` (component type `Runner` with `moveX`, `moveY`, `x`, `swings` as numbers and `sword` as a boolean; one entity with one `Runner`, `x` `0`, `swings` `0`), `scripts/Runner.ts` and its sidecar, and `views/Runner.tsx` (it shows `x <x.toFixed(1)> · move <moveX>,<moveY> · sword <sword> · swings <swings>`, each move value as `Number(value.toFixed(2))`), its generated `Runner.script.gen.ts`, its sidecar, and `Runner.input.json` (D1). The script:

```ts
export default {
  'player-input': ({ sword, swings }, { event }) => {
    const { moveX, moveY, sword: next } = event.values
    const pressed = next === true && sword !== true
    return {
      moveX: typeof moveX === 'number' ? moveX : 0,
      moveY: typeof moveY === 'number' ? moveY : 0,
      sword: next === true,
      ...(pressed ? { swings: (typeof swings === 'number' ? swings : 0) + 1 } : {}),
    }
  },
  'time/advance': ({ x, moveX }, { event }) => ({
    x: (typeof x === 'number' ? x : 0) + (typeof moveX === 'number' ? moveX : 0) * 70 * (event.ms / 1000),
  }),
} satisfies Handlers<'player-input'>
```

The files of the fixture hold no time: `state.json` of a model folder holds only `entities` and `assets`. The construct of the product gives the part `time`, with the step 50 ms (the default) and `running` `true` after **Run** on the stage.

The root entry exports `RUNNER_TYPE`, `RUNNER_COMPONENT`, `RUNNER_ENTITY`, and the five field IDs. The tests find the folder by its path in the repository, as they find the sample product now.

## Interfaces

`renderer-react` (`src/input-map.ts`, root entry and the subpath `/input-map`; no React, no DOM):

```ts
import type { EventValues } from '@thrashplay/wishem-scripts'

export const INPUT_MAP_SUFFIX = '.input.json'
export const KEY_NAMES: ReadonlySet<string>

export type InputAction =
  | { readonly button: readonly string[] }
  | { readonly axis: { readonly negative: readonly string[]; readonly positive: readonly string[] } }
  | {
      readonly direction: {
        readonly left: readonly string[]
        readonly right: readonly string[]
        readonly up: readonly string[]
        readonly down: readonly string[]
      }
    }

export interface InputMap {
  readonly componentType: string
  readonly event: string
  readonly actions: Readonly<Record<string, InputAction>>
}

export interface InputMapProblem {
  readonly message: string
  readonly path: readonly (string | number)[]
}

/** The problems of the rules of D1 and D2. No model, no other map. Empty: correct. */
export const inputMapProblems: (value: unknown) => InputMapProblem[]
/** The value names of a correct map, in the order of D1. */
export const valueNames: (map: InputMap) => string[]
export interface InputState {
  readonly keys: ReadonlySet<string>
}
export const actionValues: (map: InputMap, state: InputState) => EventValues
export const releasedValues: (map: InputMap) => EventValues

export interface NamedInputMap {
  readonly name: string
  readonly map: InputMap
}
export interface InputMapTable {
  readonly maps: readonly NamedInputMap[]
  readonly problems: readonly { readonly name: string; readonly problem: InputMapProblem }[]
}
/** `files`: path or file name → JSON text or parsed value. Keeps only names that end with `.input.json`. */
export const collectInputMaps: (files: Readonly<Record<string, unknown>>) => InputMapTable
```

`renderer-react` (`src/player-input.ts`, root entry):

```ts
export interface PlayerInputOptions {
  readonly element: HTMLElement
  readonly maps: readonly InputMap[]
  /** Reads the part `store`. */
  readonly port: PortReader
  readonly input: InputPort
}
/** Starts the subsystem. The function that it returns stops it and sends the released values. */
export const attachPlayerInput: (options: PlayerInputOptions) => () => void
```

`renderer-react` (`src/use-player-input.ts`, root entry):

```ts
/** Attaches when the element, the port, and the input exist and `maps` is not empty. */
export const usePlayerInput: (
  element: HTMLElement | null,
  maps: readonly InputMap[],
  port: PortReader | undefined,
  input: InputPort | undefined,
) => void
```

`agent` (`src/check/problems.ts`, `src/tools/input-map.ts`, `src/tools/schemas.ts`):

```ts
export interface CodeCheck {
  // ...the current members
  /** The keys of the default export of a script. No value for a view. */
  readonly handlers?: readonly string[]
}

export const readInputMapSchema: z.ZodObject<{ target: typeof targetSchema; name: z.ZodString }>
export const checkInputMapSchema: z.ZodObject<{
  target: typeof targetSchema
  name: z.ZodString
  inputMap: z.ZodRecord<z.ZodString, z.ZodUnknown>
}>
export const writeInputMapSchema: typeof checkInputMapSchema

export const readInputMap: Tool<ReadInputMapArgs>
export const checkInputMap: Tool<CheckInputMapArgs>
export const writeInputMap: Tool<WriteInputMapArgs>
```

`workbench-app` (`src/components/StageFrame.tsx`):

```ts
export interface StageFrameProps {
  message?: string
  /** Lines below the picture: a link that is down, an input map that is not correct. */
  notes?: readonly string[]
  /** `tabIndex` 0 and the focus look. */
  takesKeys?: boolean
  frameRef?: (element: HTMLElement | null) => void
  children?: ReactNode
}
```

`product-build` (`src/page/ProductPage.tsx`, `src/page/input-maps-module.d.ts`):

```ts
export interface ProductPageProps {
  // ...the current members
  /** Default: no map. */
  inputMaps?: readonly InputMap[]
}

declare module 'virtual:wishem-product-input-maps' {
  import type { InputMapTable } from '@thrashplay/wishem-renderer-react'
  const table: InputMapTable
  export default table
}
```

`sample-product` (root entry): `RUNNER_TYPE`, `RUNNER_ENTITY`, `RUNNER_COMPONENT`, `MOVE_X_FIELD`, `MOVE_Y_FIELD`, `X_FIELD`, `SWORD_FIELD`, `SWINGS_FIELD`.

## Data Model

New types: `InputMap`, `InputAction`, `InputMapTable`. No change of the model of `core` and no persisted schema: the input map is a code file.

```mermaid
classDiagram
  class InputMap {
    componentType: string
    event: string
    actions: Record~string, InputAction~
  }
  class InputAction {
    <<union>>
    button: string[]
    axis: negative, positive
    direction: left, right, up, down
  }
  class ComponentTypeDefinition
  class Script {
    handlers
  }
  InputMap "0..1" --> "1" ComponentTypeDefinition : componentType
  InputMap "1" --> "1..*" InputAction : actions
  InputMap ..> Script : event names a handler
  InputMapTable "1" --> "*" InputMap : maps
```

## The flow of a key

```mermaid
sequenceDiagram
  participant P as Person
  participant K as Player input subsystem (page)
  participant I as Input port (stage or page link)
  participant H as Hub of play / of the build
  participant U as Update subsystem
  P->>K: keydown ArrowRight (focus in the element)
  K->>K: held += ArrowRight; values change (moveX 1)
  K->>I: submit update/send {component, name: player-input, values}
  I->>H: constructs/send (stage) or link input (page)
  H->>U: run handler player-input
  U-->>H: fields moveX, moveY, sword
  P->>K: keydown ArrowRight (repeat)
  K->>K: already held: nothing
  P->>K: focus leaves (click on the wish box)
  K->>I: submit update/send with the released values
  I-->>K: refused (product stopped)
  K->>K: console.error one line; held keys stay cleared
```

## Failure Modes

| Failure                                        | Behavior                                                                             | Recovery                                     |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------- |
| A send is refused (link down, `play` stopped)  | One `console.error` line. The held keys stay as the person holds them.               | The next change sends the full values again. |
| The focus goes while the link is down          | The released send is refused and logged.                                             | The next press sends the full values.        |
| An input map text is not JSON or breaks a rule | The stage: a note, the map is not used. The build: exit code 1. The agent: problems. | Correct the file. The stage applies it live. |
| A component type of a map is removed           | The stage sends to no component. The agent check gives the problem.                  | Write the map again or remove the file.      |
| A write of the agent is refused by the hub     | The tool result is not `ok`, nothing is written.                                     | The agent reads the problem.                 |

Each send holds the full values, so a lost or a repeated send leaves the fields correct after the next send. `writeInputMap` is one input: it is all or nothing, and a repeated write of the same text sends nothing.

## Examples

`writeInputMap` that passes:

```json
{
  "target": "product",
  "name": "Runner",
  "inputMap": { "componentType": "ct_9a1c…", "event": "player-input", "actions": { "sword": { "button": ["Space"] } } }
}
```

Result: `{ "ok": true, "text": "The input map Runner was written.", "value": { "ok": true, "seq": 42 } }`

`writeInputMap` with two problems:

```json
{
  "target": "product",
  "name": "Runner",
  "inputMap": {
    "componentType": "ct_9a1c…",
    "event": "player-input",
    "actions": { "move-left": { "button": ["Tab"] } }
  }
}
```

Result: `ok` `false`, text:

```text
The check found problems, so the input map Runner was not written.
- actions.move-left: The action name "move-left" is not a valid name of a value.
- actions.move-left.button.0: The key "Tab" is not a valid key name.
```

A build with a wrong map:

```text
$ pnpm --filter @thrashplay/wishem-workbench exec wishem build --product "$F/model" --product-scripts "$F/scripts" --product-views "$F/views" --out "$WORK/out/runner"
wishem: the input map Runner is not correct: The key "Tab" is not a valid key name.
$ echo $?
1
```

The record of a press and a release of the right key: `update/send {component: c_…, name: "player-input", values: {moveX: 1, moveY: 0, sword: false}}`, ticks, `update/send {…, values: {moveX: 0, moveY: 0, sword: false}}`.

## UI

The look follows the existing rule "Focus on a text control": the stage takes typing like a text control, so it uses the same look, for each focus, also after a click. Option chosen by the lead agent: the focus look of the text control. Rejected: the focus ring of a button (it does not show after a click, so a person who clicks the stage does not see that the stage takes the keys) and a new token (no need).

```text
┌ Run bar ───────────────────────────────────────────────┐
│ RUNNING  [Stop] [Pause] [Step] [Step back]             │
└────────────────────────────────────────────────────────┘
╔ Stage (focus: border maker-text + inner pixel) ════════╗
║  x 12.6 · move 1,0 · sword false · swings 2            ║
║  The input map Jumper is not correct: The key "Tab" …  ║  ← note, text-fg-muted
╚════════════════════════════════════════════════════════╝
```

- `StageFrame` with `takesKeys`: `tabIndex` `0`; `:focus` sets the border to `maker-text` and an inset shadow of 1 pixel in `maker-text`, with the same rule and force attribute as the text control of `ui`. The size does not change.
- States: no input map (as today), taking keys and not focused (as today), taking keys and focused, an input map that is not correct (a note). Loading, empty, and error states of the frame stay as today. Each in light and dark.
- Style guide: two new specimens, "Stage, taking keys" (forced focus) and "Stage, an input map that is not correct", with screenshot baselines and the axe test.
- Keyboard: Tab reaches the stage frame; a click on the picture focuses the frame; Tab leaves it. A focusable element of a view keeps its own focus inside the frame, and its keys bubble to the frame.
- Narrow viewport: no change; the note wraps.
- The page of a build gets no new visible element. `#root-views` keeps `tabIndex` `-1` and gets the focus after `Start` as today.

## Package Impact

| Package             | Published | Bump  | Why                                                                                     |
| ------------------- | --------- | ----- | --------------------------------------------------------------------------------------- |
| `renderer-react`    | private   | minor | The input map, `collectInputMaps`, the player input subsystem, `usePlayerInput`.        |
| `workbench-app`     | private   | minor | The stage takes the keys, `StageFrame` props, style guide, e2e mode `--input-map`.      |
| `product-build`     | private   | minor | The virtual module of the maps, the check of the builder, `ProductPage` takes the keys. |
| `agent`             | private   | minor | `handlers` of a script check, the three tools, the guide, the system prompt.            |
| `sample-product`    | private   | minor | The fixture `input-map` and its IDs.                                                    |
| `workbench-archive` | private   | patch | It depends on the changed packages (the archive holds them).                            |
| `command`           | private   | patch | It runs `buildProduct`, which now checks the input maps.                                |

Each package of Wishem is private. No breaking change: a product with no input map works as before. The gate runner adds each dependent that `check-change.mjs` names.

## Architecture

No new package, process, store, or dependency between packages: `workbench-app`, `product-build`, and `agent` already import `renderer-react`, and `workbench-app` and `product-build` already have `sample-product` as a development dependency. The C4 levels do not change, and `render.mjs` needs no new run. The row "Stage" of the table in `docs/architecture/README.md` gets the words "and the player input subsystem with the input maps of the part `product-code`". `docs/concepts.md` names the keyboard as an input subsystem: its text changes from **Proposed** to the built input map. `docs/glossary.md` gets **Input map**. The README files of `renderer-react`, `workbench-app`, `product-build`, `agent`, and `sample-product` give the new parts.

## Tests and fixtures

The margin rule applies to each test with a browser or a real process: each wait has its own limit of at least 3 times the expected time, each limit is less than the test timeout, the `finally` block stops `play` (or the build process) and closes the links, and no process stays. The implementer runs each new or changed test of this kind 5 times (3 plain, 2 with `under-load.mjs`) and reports the 5 result lines.

- `renderer-react/src/input-map.test.ts`: each scenario of the rules, the values of each kind, the diagonal, both keys of an axis, left and right of a direction, a key in two places, 17 values, an unknown key, `collectInputMaps` with texts, objects, a text that is not JSON, and a second map of a type.
- `renderer-react/src/player-input.test.ts` (jsdom): one send for a press and one for the release; a repeat keydown sends nothing; `preventDefault` only for a mapped key; a text input target and a prevented event send nothing; `focusout` to outside, window `blur`, `visibilitychange`, and the stop send the released values once, and nothing when all values are released; two enabled components get two inputs in order; a disabled one gets none; no component sends nothing. The restored-values rule: the test of the release holds two keys first, so each released value differs from the value before.
- `sample-product/src/input-map-fixture.test.ts`: the model and the map are correct; a hub with the time subsystem and the scripts of the fixture gives `x` `63` for the steps of the scenario "900 ms"; `createHub({ record })` gives the same fields; the press and the release of `sword` twice give `swings` `2`.
- `workbench-app/tests/input-map.guide.spec.ts` (e2e mode `--input-map`, project `input-map`): AC 1–6, 8, 12, 13 on the stage. The mode `--input-map` is an e2e server mode with the scripted adapter of the wish box (`createWishBoxAdapter`, as `--wish-box`) and the scripts of `tests/fixtures/input-map/scripts.json`. The product is a copy of the fixture `input-map` with no `Runner.input.json`, in the new folders `.e2e-input-map-{model,product,scripts,views}-<id>/`. The mode has the routes of `--wish-box`. The test does the steps of the test guide in order: (a) it types the wish `add the keys of the runner`, the scripted agent calls `writeInputMap`, and the stage takes the keys with no reload; (b) it changes a key in the `Runner.input.json` that the write made on the disk, and the stage uses the hand edit; (c) it presses **Stop**, then **Run**, and the edited map still works. For the scroll, the test makes the root element of its copy of `Runner.tsx` 1200 px high, so the scaled picture overflows: with the focus on the stage, ArrowDown sends the value and does not scroll the stage, and PageDown scrolls it. AC 1 is exact: the time is paused, the test holds `ArrowRight` with `page.keyboard.down`, sends 18 `time/advance` of 50 ms through the workbench link (`constructInputs.send('play', …)`), and waits for the 18th tick before the release. AC 5 counts the applied `update/send` inputs that a link to `play` sees. AC 6 types `ArrowRight Space` into the wish box. AC 13 runs axe on the page with the focused stage. The test collects the applied inputs of `play` from its link and checks that they hold only `update/send` and `time/advance` with the expected values (the replay of AC 9 is in `sample-product`).
- `workbench-app` style guide: the two new specimens and their baselines.
- `product-build/tests/input-map.page.ui.test.ts`: a build of the fixture, `run.mjs` on port 0, the page; `Start`, the steps of the scenario "The same steps", the same expected fields as the stage test (one table in the fixture folder, `expected-fields.json`), no scroll for `Space` and `ArrowDown`, Tab leaves the element of the views, and axe. `build-product.test.ts`: the refused map and a build with no map.
- `product-build/src/page/ProductPage.test.tsx`: the keys after `Start` reach the input port; while the cover shows, no key reaches it.
- `agent`: `check/default-export` gives `handlers`; `tools/input-map.test.ts` gives each problem of AC 11, the write as one input of the wish, the unchanged write, the workbench target; `tool-server.test.ts` gives the new list; `play-test.process.test.ts` gets one test: the fixture, a `send` step with `{ moveX: 1, moveY: 0, sword: false }`, 18 ticks, a `send` with the released values: `x` is `63` (AC 10); the guide tests of D11.
- The implementer of a Playwright test that comes after its code removes the call of `attachPlayerInput` for a moment, shows the failing run, and restores it.

## The test guide

Each result is the result after the change. Port 4797 and 4798 are examples: use free ports that the table of `docs/flow/ports.md` does not hold, and no port from 4771 to 4773. `$F` is `$PWD/nodejs/wishem/sample-product/fixtures/input-map`, and `$WORK` is a new empty folder.

1. Terminal 1: `cd nodejs/wishem/workbench-app && node scripts/e2e-server.ts --input-map --port 4797`. Result: the last line is `wishem: workbench at http://127.0.0.1:4797/`.
2. Open the address. Press **Run**. Result: the stage shows `x 0.0 · move 0,0 · sword false · swings 0`, and the run bar shows that the time runs. When the run bar shows that the time is paused, press **Resume**. The product has no input map, so a click on the stage shows no focus look.
3. Type the wish `add the keys of the runner` into the wish box and send it. Result: the scripted agent calls `writeInputMap` and replies. The stage takes the keys with no reload of the page.
4. Click the stage. Result: the stage border shows the focus look (`maker-text`, two pixels).
5. Hold the right arrow key for about one second, then release it. Result: `x` grows by about 70, `move` shows `1,0` while the key is held and `0,0` after, and the page does not scroll.
6. Hold the up arrow key and the right arrow key together. Result: `move` shows `0.71,-0.71`. Release the up key. Result: `move` shows `1,0`. Release the right key.
7. Press and release Space two times. Result: `swings 2`.
8. Hold the right arrow key, and click the wish box while you hold it. Result: `move` shows `0,0`, and `x` stops. Type `Space and arrows` in the wish box. Result: no value on the stage changes.
9. Press Tab until the stage has the focus, then press Tab again. Result: the focus goes to the stage, then to the next control.
10. In an editor, open the input map that the write made on the disk, `nodejs/wishem/workbench-app/.e2e-input-map-views-<id>/Runner.input.json` (one folder matches). Change `"Space"` to `"Tab"` and save. Result: the note `The input map Runner is not correct: The key "Tab" is not a valid key name.` shows below the stage, and Space changes nothing. Change it to `"KeyJ"` and save. Result: the note goes, and J swings the sword, with no reload of the page.
11. Press **Stop**, then **Run**. When the run bar shows that the time is paused, press **Resume**. Click the stage, then press and release J. Result: `swings 1`, so the edited map works.
12. Stop terminal 1 with Ctrl+C. Result: the process ends and leaves no process.
13. Build the fixture: `pnpm --filter @thrashplay/wishem-workbench exec wishem build --product "$F/model" --product-scripts "$F/scripts" --product-views "$F/views" --name runner --out "$WORK/out/runner"`. Result: exit code 0 and the line `wishem: build at /.../out/runner`.
14. `node "$WORK/out/runner/run.mjs" --port 4798`, then open `http://127.0.0.1:4798/`. Press Enter. Result: `Start` goes. Repeat steps 5 to 7 with no click. Result: the same values as on the stage.
15. Copy the fixture to `$WORK/bad`, put `"Tab"` into `$WORK/bad/views/Runner.input.json`, and build it as in step 13 with `--out "$WORK/out/bad"`. Result: the line `wishem: the input map Runner is not correct: The key "Tab" is not a valid key name.`, exit code 1, and no folder `$WORK/out/bad`.
16. Programs: `WISHEM_E2E_SERVERS=input-map node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/workbench-app run test:ui --project=input-map`; then `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/product-build exec node scripts/browser-server.ts playwright test tests/input-map.page.ui.test.ts`; then `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run test --filter @thrashplay/wishem-sample-product --filter @thrashplay/wishem-agent --filter @thrashplay/wishem-renderer-react`. Result: each run ends with exit code 0 and no failed test.

Steps 2–11 are the test of step 16 for the stage (steps 5 and 8 with exact ticks), steps 13–15 are its tests for the build.

## Open work in the same files

- #1602 (the script check passes a helper file whose value import names a missing `.js` file) and #1603 (the script check skips a specifier that is not a string literal) are open Bugs of the script check in `agent/src/check/`. This change does not fix them. Task 4 edits that folder: merge `main` before Task 4 starts.
- No open issue of the type `Bug` names the stage keys, `StageFrame`, `ProductPage`, or the views list. #1567 (`fix(wishem)`, PR #1581) changes `workbench-app/README.md`, `product-build/README.md`, `docs/architecture/README.md`, and `agent/guide/script-api.md`. This change edits the first three: merge `main` before each task that edits them.
- PR #1595 (#1556, the draw between two ticks) plans changes of `renderer-react` (`Renderer`), the stage, and the page of a build. Its plan adds requirements to `workbench/stage` and `distribution/product-page`, and no requirement that this change modifies. The code of the two changes can meet in `RunTool.tsx` and `ProductPage.tsx`.
- PR #1601 (#1258) and PR #1566 (#975) add requirements to `agent/guide`; no requirement here is the same.

## Risks / Trade-offs

- [Real time on the page of a build] The page test cannot step the clock. → The page test checks only fields that do not depend on the count of ticks; the exact ticks are in the stage test and in `sample-product`.
- [A key held while the window loses the focus] The browser sends no `keyup`. → The subsystem releases at window `blur` and `visibilitychange`.
- [Two components of a type] Each gets the event (D3). A designer who wants one player must use one component, or a field in the script. The guide says this.
- [The handler check runs the code checker] It can take seconds. → The same limits as `checkScript` apply; a timeout of the check is the error result of the code checker.
- [A map written before its script] The check refuses it (no script). The guide says to write the script first.
- [A key released while Meta is down on macOS] The browser can send no `keyup`. → The key is released at its next keyup, or when the focus leaves.

## Migration Plan

No data changes. A product with no input map works as before: no `tabIndex` change on the stage, no new key behavior on the page. A record with `update/send` from the keyboard replays as each other `update/send`.
