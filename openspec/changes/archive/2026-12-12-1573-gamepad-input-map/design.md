# Design

## Context

- This change builds on #1572 (plan on the branch `1572-keyboard-input-map`). Its code must be on `main` before Task 1 starts. The names below come from its design: `InputMap`, `InputAction`, `inputMapProblems`, `valueNames`, `InputState`, `actionValues`, `releasedValues`, `collectInputMaps` in `renderer-react/src/input-map.ts`; `attachPlayerInput` and `usePlayerInput` in `src/player-input.ts` and `src/use-player-input.ts`; the fixture `sample-product/fixtures/input-map/`; the e2e mode `--input-map` of `workbench-app` with its scripted wishes in `tests/fixtures/input-map/scripts.json`; `expected-fields.json` of the fixture.
- The stage (`RunTool`) and the page of a build (`ProductPage`) run `usePlayerInput` with the maps of the table. A map with a problem is not in the table. The agent check (`checkInputMap`, `writeInputMap`) starts with `inputMapProblems`, and the builder starts with `collectInputMaps`, which runs `inputMapProblems`. So a new rule in `inputMapProblems` applies to the agent, the builder, and the stage with no new code there.
- The standard mapping of the Gamepad API (W3C) gives `buttons[0..16]` and `axes[0..3]` (left stick x and y, right stick x and y). The `y` axis points down, as `moveY` of #1572. A browser gives a gamepad to a page only after a button press on it, and only in a secure context (`127.0.0.1` is one).
- In the hands-on test #1382, the game scaled the stick again after the dead zone (0.6 gave 32 of 70). The report of #1381 gives the dead zone 0.25.

## Goals / Non-Goals

**Goals:**

- One gamepad rule for the stage and the page of a build, in the existing player input subsystem.
- A record that gets one event for each change of a step, not one for each frame.
- The same values from the keys as in #1572 when no gamepad is there.

**Non-Goals:**

- Full screen from an action (owner, 2026-12-08), vibration, more than one player, a gamepad on a different computer of the network (HTTPS), a screen that changes the buttons, the PixiJS page and the Godot application.
- An action with no keys. Each action stays playable with the keyboard.
- A gamepad that the browser does not give with the standard mapping.

## Decisions

### D1: The member `gamepad` of an action

The member is optional and sits next to the keys. Its form follows the kind of the action. Example (the fixture):

```json
{
  "componentType": "ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14",
  "event": "player-input",
  "actions": {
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
}
```

- Button: `{ "buttons": [name, ...] }` (one name or more).
- Axis: optional `negative`, `positive` (lists of names), `stick` (`LeftX`, `LeftY`, `RightX`, `RightY`), `deadZone`.
- Direction: optional `left`, `right`, `up`, `down` (lists of names), `stick` (`Left`, `Right`), `deadZone`.
- The D-pad is four buttons (`DpadUp`, `DpadDown`, `DpadLeft`, `DpadRight`). No special member: "the D-pad wins over the stick" is the rule "a button wins over the stick" (D4).
- The keys of the action stay required. Reason: each action keeps a keyboard source, so a game always works with no gamepad. Rejected: keys optional. It changes a rule of #1572, and no item of the issue needs it.

### D2: Button names are positions

`GAMEPAD_BUTTONS`, in the order of the indexes 0 to 15 of the standard mapping:

| Name            | Xbox | PlayStation | Name         | Xbox  | PlayStation |
| --------------- | ---- | ----------- | ------------ | ----- | ----------- |
| `FaceDown`      | A    | Cross       | `Select`     | View  | Share       |
| `FaceRight`     | B    | Circle      | `Start`      | Menu  | Options     |
| `FaceLeft`      | X    | Square      | `StickLeft`  | LS    | L3          |
| `FaceUp`        | Y    | Triangle    | `StickRight` | RS    | R3          |
| `ShoulderLeft`  | LB   | L1          | `DpadUp`     | Up    | Up          |
| `ShoulderRight` | RB   | R1          | `DpadDown`   | Down  | Down        |
| `TriggerLeft`   | LT   | L2          | `DpadLeft`   | Left  | Left        |
| `TriggerRight`  | RT   | R2          | `DpadRight`  | Right | Right       |

- A position is the same on each controller, as a key name of #1572 is a position (`KeyboardEvent.code`). A label is not: the X of Xbox is left, the X of Nintendo is up. Rejected: Xbox labels (`A`, `B`, ...).
- Index 16 (the Home button) is not in the list: the system uses it.
- A button is pressed when the browser gives `pressed` `true`. A trigger is a button.

### D3: The value of a stick

Rescale, then steps of 1/8, then hysteresis.

- Axis (one stick axis `v`, dead zone `d`, default `DEFAULT_DEAD_ZONE` 0.25): `|v| <= d` gives 0, else `sign(v) × min(1, (|v| − d) / (1 − d))`.
- Direction (stick `(x, y)`): the length `m = hypot(x, y)`. `m <= d` gives `(0, 0)`, else each part is multiplied by `min(1, (m − d) / (1 − d)) / m`. A radial dead zone keeps the angle of a diagonal.
- Steps: each scaled part goes to the nearest multiple of `STICK_STEP` (1/8), clamped to −1 and 1. Hysteresis: the step changes only when `|scaled − last| > 5/64`, where `last` is the last step that this stick gave (`StickSteps`), not the value of the last event (the point of change is 1/64 past the middle of two steps). A stick that shakes at the middle of two steps sends nothing. The stick steps are computed at each frame, also when a key or a button gives the value.
- Results: 0.2 gives 0; 0.6 gives 0.5 (0.467 to the nearest step); 1 gives 1. A full diagonal gives `(0.75, 0.75)` (the length is 1.06; a direction of keys gives exactly 1).
- Rescale: chosen, as the game of #1382. With no rescale, the value jumps from 0 to 0.25 at the edge of the dead zone, and the smallest walk is a quarter of the speed. Rejected: no rescale (the report of #1381).
- The step is fixed. Rejected: a step for each map. No game needs it, and a map member is easy to add later.

### D4: The order of the sources

For an axis and a direction, the value is the value of the first source in the order keys, gamepad buttons, stick that is not zero (for a direction: not `(0, 0)`). Keys and buttons of a direction give `x = right − left`, `y = down − up`, with `Math.SQRT1_2` on a diagonal, as #1572 D1. A button action is `true` when one of its keys or gamepad buttons is pressed. For a direction, both values SHALL come from the first source whose vector is not (0, 0).

- Reason: a digital source is an intent of the player, and the stick of a hand that holds the controller is often a little off. The issue asks that the D-pad wins over the stick. The keys come first for the same reason. Rejected: the sum of the sources, clamped to 1. A stick at 0.3 and a left key would give an odd value.

### D5: The value `gamepad`

- A map with at least one gamepad source gives the boolean value `gamepad` after the values of the actions (`GAMEPAD_VALUE`). `valueNames`, `actionValues`, and `releasedValues` include it. It counts in the limit of 16.
- It is `true` while the subsystem reads a gamepad (D6). The released value is `false`: the subsystem reads no gamepad while it does not hold the focus.
- A map with no gamepad source does not give it. So each map of #1572 gives the same values as before.
- A fixed name. Rejected: a member of the map that names the value. It adds a rule, and the issue asks for one value.

### D6: The gamepad poll of the player input subsystem

- When one of the maps has a gamepad source (`usesGamepad`), `attachPlayerInput` starts a loop of `requestAnimationFrame`. The stop function cancels it.
- At each frame: when the element does not hold `document.activeElement`, or `document.visibilityState` is not `visible`, the frame does nothing. Else it calls `navigator.getGamepads()` (looked up at each frame, so a fake that a person sets in the console works), takes the first entry that is not `null`, has `connected` `true`, and has `mapping` `'standard'`, and makes a `GamepadSnapshot`. No such entry: no snapshot.
- Which gamepad: the lowest index of the standard mapping, at each frame. Rejected: the gamepad of the last press. It needs a memory of each gamepad, and one player is the scope of the milestone.
- Another mapping: the subsystem does not read it, and writes `console.warn` one time for each `id`: `wishem: the gamepad "<id>" has no standard mapping. The player input does not read it.` Rejected: a guess of the layout. The buttons of such a gamepad have no known positions. The guide topic `sidecars` and the milestone test guide say: No `Controller ready`: open the console. A gamepad with no standard mapping is not read.
- For each map, the frame computes `sticks = stickSteps(map, snapshot, memory)`, keeps `sticks` as the memory of the map, then calls `actionValues(map, { keys, gamepad }, sticks)`. The memory is set to `{}` at each release of #1572 D5 and when the gamepad goes away. The frame sends an event to each enabled component (#1572 D3) only when a value differs from the last event of the map. A key event calls `actionValues(map, { keys, gamepad }, memory)` with the snapshot and the stick steps of the last frame. A key event does not call `stickSteps` and does not change the memory. The subsystem clears the snapshot at each release of #1572 D5 and at each frame that does nothing.
- The gamepad goes away: the next frame has no snapshot, so the gamepad sources give their released values and `gamepad` is `false`. This sends one event. The keys that are held keep their values.
- The focus leaves: #1572 D5 sends the released values (with `gamepad` `false`). The frames then do nothing. When the focus comes back, the next frame sends `gamepad` `true` and the stick values. The window `blur` of #1572 D5 releases the values, and the next frame reads the gamepad again, because the element still holds the focus.
- `navigator.getGamepads` that does not exist gives no snapshot. A call that throws gives no snapshot and one `console.warn` line: `wishem: the page cannot read gamepads: <message>`.

### D7: The rules of the gamepad sources

`inputMapProblems` adds these problems, each with the path of the value:

- `The button "<name>" is not a valid button name.`
- `The stick "<name>" is not valid. Use one of: Left, Right.` (direction) or `Use one of: LeftX, LeftY, RightX, RightY.` (axis)
- `The dead zone <n> is not from 0 to less than 1.` (also for a value that is not a number)
- `A dead zone needs a stick.`
- `The gamepad sources of the action "<action>" are empty.`
- `The key "<member>" is not a valid member of gamepad sources.` (path of the member)
- `The button "<name>" is in more than one place.`
- `The stick <name> is in more than one place.` (`Left` holds `LeftX` and `LeftY`)
- `The action name "gamepad" is the name of the gamepad value.` (only when the map has a gamepad source; path `actions.gamepad`). It replaces the value-name problem of #1572 R1 for the same name.
- An empty list of buttons: `The list of buttons is empty.`
- The count of values includes `gamepad`: `The input map gives 17 values. The limit is 16.`

### D8: The fake gamepad

`renderer-react/test-support/fake-gamepad.js` is a plain browser script with no import. It defines `navigator.getGamepads` (with `Object.defineProperty`) and `globalThis.wishemFakeGamepad`:

```ts
interface WishemFakeGamepad {
  /** Default: index 0, mapping 'standard'. */
  connect(options?: { index?: number; mapping?: string; id?: string }): void
  /** `axes`: LeftX, LeftY, RightX, RightY. `pressed`: the button names of D2 that are pressed. Members that are not given keep their value. */
  set(state: { axes?: number[]; pressed?: string[] }): void
  disconnect(): void
}
```

The Playwright tests load it with `page.addInitScript({ path })`. A person pastes its text into the console of the developer tools (see "The test guide"). It holds its own copy of the 16 names; a unit test compares it with `GAMEPAD_BUTTONS`.

### D9: The fixture and the agent

- The fixture `input-map` gets the gamepad sources of D1, the field `pad` (boolean, `false`), and `pad: event.values.gamepad === true` in the handler `player-input`. The view adds ` · Controller ready` after its text when `pad` is `true`, so the text of #1572 does not change with no gamepad.
- The scripted wish `add the gamepad to the runner` of the e2e mode `--input-map` calls `writeInputMap` with the map of D1.
- The agent tools need no code: their check starts with `inputMapProblems`. Task 4 adds the tests of AC 10 and the guide text.

## Interfaces

`renderer-react` (`src/input-map.ts`, root entry and `/input-map`; additions to #1572):

```ts
export const GAMEPAD_BUTTONS: readonly string[] // 16 names, index = standard mapping index
export const GAMEPAD_VALUE = 'gamepad'
export const STICK_STEP = 0.125
export const DEFAULT_DEAD_ZONE = 0.25

export interface GamepadButtonSources {
  readonly buttons: readonly string[]
}
export interface GamepadAxisSources {
  readonly negative?: readonly string[]
  readonly positive?: readonly string[]
  readonly stick?: 'LeftX' | 'LeftY' | 'RightX' | 'RightY'
  readonly deadZone?: number
}
export interface GamepadDirectionSources {
  readonly left?: readonly string[]
  readonly right?: readonly string[]
  readonly up?: readonly string[]
  readonly down?: readonly string[]
  readonly stick?: 'Left' | 'Right'
  readonly deadZone?: number
}
export type InputAction =
  | { readonly button: readonly string[]; readonly gamepad?: GamepadButtonSources }
  | {
      readonly axis: { readonly negative: readonly string[]; readonly positive: readonly string[] }
      readonly gamepad?: GamepadAxisSources
    }
  | {
      readonly direction: {
        readonly left: readonly string[]
        readonly right: readonly string[]
        readonly up: readonly string[]
        readonly down: readonly string[]
      }
      readonly gamepad?: GamepadDirectionSources
    }

export interface GamepadSnapshot {
  /** `pressed` of buttons 0 to 15 of the standard mapping. */
  readonly buttons: readonly boolean[]
  /** LeftX, LeftY, RightX, RightY. */
  readonly axes: readonly number[]
}
export interface InputState {
  readonly keys: ReadonlySet<string>
  /** No value: the subsystem reads no gamepad. */
  readonly gamepad?: GamepadSnapshot
}
export const usesGamepad: (map: InputMap) => boolean
/** The last step of each stick, by action: a number for an axis, a pair for a direction. */
export type StickSteps = Readonly<Record<string, number | readonly [number, number]>>
/** D3 for each stick of the map. No gamepad gives {}. */
export const stickSteps: (map: InputMap, gamepad: GamepadSnapshot | undefined, last: StickSteps) => StickSteps
/** `sticks`: the result of `stickSteps` of the last frame. */
export const actionValues: (map: InputMap, state: InputState, sticks?: StickSteps) => EventValues
/** D3 for one axis value. `last`: the last step of this stick. */
export const axisValue: (value: number, deadZone: number, last: number) => number
/** D3 for a stick of a direction. `last`: the last step of this stick. */
export const stickValue: (
  x: number,
  y: number,
  deadZone: number,
  last: readonly [number, number],
) => readonly [number, number]
```

`PlayerInputOptions`, `attachPlayerInput`, and `usePlayerInput` keep the signatures of #1572.

## Data Model

New types: `GamepadButtonSources`, `GamepadAxisSources`, `GamepadDirectionSources`, `GamepadSnapshot`, `StickSteps`. Modified: `InputAction` (member `gamepad`), `InputState` (member `gamepad`). No persisted schema: the input map is a code file. The model of the fixture gets the field `pad`.

```mermaid
classDiagram
  class InputAction {
    <<union>>
    button / axis / direction: keys
    gamepad?: GamepadSources
  }
  class GamepadSources {
    <<union>>
    buttons, negative, positive, left, right, up, down
    stick?
    deadZone?
  }
  class InputState {
    keys
    gamepad?: GamepadSnapshot
  }
  class GamepadSnapshot {
    buttons: boolean[16]
    axes: number[4]
  }
  InputAction "1" --> "0..1" GamepadSources : gamepad
  InputState "1" --> "0..1" GamepadSnapshot : gamepad
```

## The flow of a frame

```mermaid
sequenceDiagram
  participant G as navigator.getGamepads
  participant K as Player input subsystem (page)
  participant I as Input port (stage or page link)
  participant H as Hub
  loop each animation frame
    K->>K: element holds the focus and the page is visible?
    K->>G: getGamepads()
    G-->>K: first connected gamepad with the standard mapping
    K->>K: snapshot<br/>sticks = stickSteps(map, snapshot, memory)<br/>memory = sticks<br/>actionValues(map, { keys, gamepad }, sticks)
    alt a value changed
      K->>I: submit update/send {values with gamepad true}
      I->>H: constructs/send or link input
    else no change
      K->>K: nothing
    end
  end
  Note over G,K: the gamepad goes away
  K->>G: getGamepads()
  G-->>K: no gamepad
  K->>K: sticks = stickSteps(map, undefined, memory)<br/>memory = sticks<br/>actionValues(map, { keys }, sticks)
  K->>I: submit update/send {released gamepad values, gamepad false}
  I-->>K: refused (link down)
  K->>K: console.error one line (#1572 D7)
```

## Failure Modes

| Failure                                             | Behavior                                                                  | Recovery                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------- |
| `navigator.getGamepads` throws (permissions policy) | No snapshot. One `console.warn` line.                                     | The keys work. A reload tries again.         |
| A gamepad with another mapping                      | Not read. One `console.warn` line for each `id`. `gamepad` stays `false`. | Another gamepad or the keys.                 |
| The gamepad goes away                               | One event with the released gamepad values and `gamepad` `false`.         | The next connect sends `gamepad` `true`.     |
| A send is refused                                   | One `console.error` line (#1572). The last values stay as computed.       | The next change sends the full values again. |
| A map with a wrong gamepad source                   | Stage: a note, the map is not used. Build: exit code 1. Agent: problems.  | Correct the file. The stage applies it live. |

Each event holds the full values, so a lost event leaves the fields correct after the next event.

## Examples

`checkInputMap` with three problems:

```json
{
  "target": "product",
  "name": "Runner",
  "inputMap": {
    "componentType": "ct_9a1c…",
    "event": "player-input",
    "actions": {
      "move": {
        "direction": { "left": ["KeyA"], "right": ["KeyD"], "up": ["KeyW"], "down": ["KeyS"] },
        "gamepad": { "stick": "LeftX", "deadZone": 1.5 }
      },
      "sword": { "button": ["Space"], "gamepad": { "buttons": ["A"] } }
    }
  }
}
```

Result: `passes` `false`, problems:

```text
- actions.move.gamepad.stick: The stick "LeftX" is not valid. Use one of: Left, Right.
- actions.move.gamepad.deadZone: The dead zone 1.5 is not from 0 to less than 1.
- actions.sword.gamepad.buttons.0: The button "A" is not a valid button name.
```

A build with a wrong dead zone:

```text
$ pnpm --filter @thrashplay/wishem-workbench exec wishem build --product "$WORK/bad/model" --product-scripts "$WORK/bad/scripts" --product-views "$WORK/bad/views" --name bad --out "$WORK/out/bad"
wishem: the input map Runner is not correct: The dead zone 2 is not from 0 to less than 1.
$ echo $?
1
```

The record of a stick push to 0.6 and a disconnect: `update/send {…, values: {moveX: 0.5, moveY: 0, sword: false, gamepad: true}}`, ticks, `update/send {…, values: {moveX: 0, moveY: 0, sword: false, gamepad: false}}`.

## UI

No new component, token, or state. The stage frame keeps the look of #1572: it takes the gamepad when it takes the keys, with the same focus look. The style guide does not change. The fixture view adds the text ` · Controller ready` (a product view, not the workbench UI). Keyboard and focus: as #1572; the gamepad works only while the stage frame or the element of the views has the focus.

## Package Impact

| Package             | Published | Bump  | Why                                                                  |
| ------------------- | --------- | ----- | -------------------------------------------------------------------- |
| `renderer-react`    | private   | minor | Gamepad sources, their rules and values, the poll, the fake gamepad. |
| `sample-product`    | private   | minor | The fixture `input-map` gets gamepad sources and the field `pad`.    |
| `agent`             | private   | patch | The guide topic `sidecars`; tests of the check.                      |
| `workbench-app`     | private   | patch | A scripted wish of the e2e mode `--input-map`; a Playwright test.    |
| `product-build`     | private   | patch | A Playwright test of the page.                                       |
| `workbench-archive` | private   | patch | It depends on the changed packages.                                  |
| `command`           | private   | patch | Its build refuses a map with a wrong gamepad source.                 |
| `workbench`         | private   | patch | It depends on the changed packages.                                  |

No breaking change: a map of #1572 gives the same values. The gate runner adds each dependent that `check-change.mjs` names.

## Architecture

No new package, process, store, or dependency between packages. The C4 levels do not change, and `render.mjs` needs no new run. `docs/concepts.md` and `docs/glossary.md` name the gamepad as a source of the player input subsystem. The README of `renderer-react` gives the gamepad sources and the fake gamepad.

## Tests and fixtures

The margin rule applies to each test with a browser or a real process: each wait has its own limit of at least 3 times the expected time, each limit is less than the test timeout, the `finally` block stops `play` (or the build process) and closes the links, and no process stays. The implementer runs each new or changed test of this kind 5 times (3 plain, 2 with `under-load.mjs`) and reports the 5 result lines. No fixed wait: a hold of 2 seconds waits for 40 applied `time/advance` inputs.

- `renderer-react/src/input-map.test.ts`: each problem of D7 with its path; `valueNames` with and without a gamepad source; `axisValue` and `stickValue` (0.2, 0.6, 1, −1, a diagonal, the dead zone 0, the default 0.25); the hysteresis: a slow move from 0 to 1 in steps of 0.01 gives each step once, and a shake of ±0.01 around 0.5625 gives no change; keys on a diagonal, then a release with the stick at a scaled 0.72 gives 0.75; a key at 1, then a release with the stick at a scaled 0.93 (stick steps computed while the key is held, from 0) gives 0.875; `stickSteps` with no gamepad gives `{}`; the order of D4 for an axis and a direction; a button with two gamepad buttons; `releasedValues` with `gamepad` `false`.
- `renderer-react/src/player-input.test.ts` (jsdom, a fake `navigator.getGamepads`, fake timers for `requestAnimationFrame`): a held stick for 120 frames sends one event; a connect sends `gamepad` `true`; a disconnect while the stick is at 1 sends one event with `moveX` `0` and `gamepad` `false`; no poll while the focus is outside, and the next frame after the focus comes back sends; the lowest index of the standard mapping; one warning for another mapping over 10 frames; a `getGamepads` that throws; no gamepad: the keys give the values of #1572; the stop cancels the frame loop; a key event while the stick is held at a scaled 0.72 sends the stick value 0.75 of the last frame and no other stick change; after the focus comes back, a key event before the first frame sends `gamepad` `false` and no stick value. The restored-values rule: each release test pushes the stick and presses a button first, so each released value differs from the value before.
- `renderer-react/src/fake-gamepad.test.ts`: the names of the file equal `GAMEPAD_BUTTONS`; `connect`, `set`, `disconnect` change the result of `navigator.getGamepads()`.
- `sample-product/src/input-map-fixture.test.ts`: the map passes the rules and gives four values; the scenario "A replay of gamepad values"; the existing scenarios still pass.
- `agent/src/tools/input-map.test.ts`: each scenario of the gamepad requirement; `agent/src/guide-topics.test.ts`: the scenarios of the topic.
- `workbench-app/tests/gamepad.guide.spec.ts` (project `input-map-gamepad`, which runs after the project `input-map` on the same server and keeps the input map that the project `input-map` leaves; the fake by `addInitScript`): the wish `add the gamepad to the runner`; AC 1, 2, 4, 5, 6 on the stage text; AC 3: the time runs, the stick goes to 0.6, the test waits for 40 applied `time/advance`, and the applied inputs of `play` hold one `update/send` for that position; a slow move of 40 frames from 0 to 1 gives at most 8 `update/send`; the hand edit of the dead zone; **Stop** then **Run**; the steps of the scenario "The same gamepad steps" against `expected-fields-gamepad.json`.
- `product-build/tests/gamepad.page.ui.test.ts`: a build of the fixture, `run.mjs` on port 0, the fake; no event while the cover shows; `Start`; the scenario "The same gamepad steps" against the same `expected-fields-gamepad.json`; the disconnect.
- An implementer of a Playwright test that comes after its code removes the frame loop for a moment, shows the failing run, and restores it.

## The test guide

Each result is the result after the change. Port 4797 and 4798 are examples: use free ports that the table of `docs/flow/ports.md` does not hold, and no port from 4771 to 4773. `$F` is `$PWD/nodejs/wishem/sample-product/fixtures/input-map`, `$WORK` is a new empty folder, and `$FAKE` is the text of `nodejs/wishem/renderer-react/test-support/fake-gamepad.js`. "The console" is the console of the developer tools of the page.

1. Terminal 1: `cd nodejs/wishem/workbench-app && node scripts/e2e-server.ts --input-map --port 4797`. Result: the last line is `wishem: workbench at http://127.0.0.1:4797/`.
2. Open the address. Press **Run**. When the run bar shows that the time is paused, press **Resume**. Result: the stage shows `x 0.0 · move 0,0 · sword false · swings 0`.
3. Type the wish `add the gamepad to the runner` and send it. Result: the scripted agent calls `writeInputMap` and replies, with no reload of the page.
4. Click the stage. In the console, paste `$FAKE`, then run `wishemFakeGamepad.connect()`. Result: the stage text ends with `· Controller ready`.
5. Run `wishemFakeGamepad.set({ axes: [0.2, 0, 0, 0] })`. Result: `move 0,0`. Run `wishemFakeGamepad.set({ axes: [0.6, 0, 0, 0] })`. Result: `move 0.5,0`, and `x` grows. Run `wishemFakeGamepad.set({ axes: [1, 0, 0, 0] })`. Result: `move 1,0`.
6. Run `wishemFakeGamepad.set({ pressed: ['DpadLeft'] })`. Result: `move -1,0`. Run `wishemFakeGamepad.set({ pressed: [] })`. Result: `move 1,0`.
7. Run `wishemFakeGamepad.set({ pressed: ['FaceDown'] })`, then `set({ pressed: ['FaceDown', 'FaceLeft'] })`, then `set({ pressed: ['FaceLeft'] })`. Result: `sword true · swings 1` after each of the three. Run `set({ pressed: [] })`. Result: `sword false`.
8. Run `wishemFakeGamepad.disconnect()` while the stick is at 1. Result: `move 0,0`, `Controller ready` goes, and `x` stops.
9. Run `wishemFakeGamepad.connect()` and `set({ axes: [0.6, 0, 0, 0] })`. Click the wish box. Result: `move 0,0` and no `Controller ready`. Click the stage. Result: `move 0.5,0 · … · Controller ready`.
10. In an editor, open `nodejs/wishem/workbench-app/.e2e-input-map-views-<id>/Runner.input.json` (one folder matches). Change `"deadZone": 0.25` to `0.7` and save. Go back to the browser window and read the stage text. Result: `move 0,0`, with no reload. Change it to `2` and save. Go back to the browser window and read the stage text. Result: the note `The input map Runner is not correct: The dead zone 2 is not from 0 to less than 1.` shows below the stage. Change it to `0.25` and save. Go back to the browser window and read the stage text. Result: the note goes, and `move 0.5,0`.
11. Press **Stop**, then **Run**, then **Resume**. Click the stage, and run `wishemFakeGamepad.set({ axes: [1, 0, 0, 0] })`. Result: `move 1,0 · … · Controller ready`.
12. Stop terminal 1 with Ctrl+C. Result: the process ends and leaves no process.
13. Build the fixture: `pnpm --filter @thrashplay/wishem-workbench exec wishem build --product "$F/model" --product-scripts "$F/scripts" --product-views "$F/views" --name runner --out "$WORK/out/runner"`. Result: exit code 0 and the line `wishem: build at /.../out/runner`.
14. `node "$WORK/out/runner/run.mjs" --port 4798`, then open `http://127.0.0.1:4798/`. In the console, paste `$FAKE`, run `wishemFakeGamepad.connect()` and `set({ axes: [1, 0, 0, 0] })`. Result: the cover stays, and nothing moves. Click `Start`. Result: `Start` goes, and the text shows `move 1,0` and `Controller ready`. Repeat steps 5 to 8 in the console. Result: the same text as on the stage.
15. Copy the fixture to `$WORK/bad`, put `"deadZone": 2` into `$WORK/bad/views/Runner.input.json`, and build it as in step 13 with `--out "$WORK/out/bad"`. Result: the line `wishem: the input map Runner is not correct: The dead zone 2 is not from 0 to less than 1.`, exit code 1, and no folder `$WORK/out/bad`.
16. Programs: `WISHEM_E2E_SERVERS=input-map node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/workbench-app run test:ui -- --project=input-map-gamepad`; then `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/product-build exec node scripts/browser-server.ts playwright test tests/gamepad.page.ui.test.ts`; then `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run test --filter @thrashplay/wishem-renderer-react --filter @thrashplay/wishem-sample-product --filter @thrashplay/wishem-agent`. Result: each run ends with exit code 0 and no failed test.

Steps 2–11 are the test of step 16 for the stage, steps 13–15 are its tests for the build. A real controller is a step of the test guide of the milestone (`docs/milestones/player-input.md`), which the owner does.

## Open work in the same files

- #1572 must be merged first. Each task merges `main` before it starts and reports each conflict.
- PR #1595 (#1556, the draw between two ticks) changes `Renderer`, `RunTool.tsx`, and `ProductPage.tsx`. This change edits none of them.
- #1567 (`fix(wishem)`, PR #1581) changes `workbench-app/README.md` and `product-build/README.md`. This change edits one line of `workbench-app/README.md` (the project `input-map-gamepad`) and does not edit `product-build/README.md`.
- #1520 (test hygiene of `renderer-react`) and #1541 (gaps in the values of a custom event) are open Tasks in nearby files. This change does not fix them.
- No open issue of the type `Bug` names the input map, the player input subsystem, or the gamepad.

## Risks / Trade-offs

- [A real controller differs from the fake] → The test guide of the milestone has a step with a real controller on the stage and in a build, which the owner does.
- [The diagonal of a stick has a length up to 1.06] → The guide says it. A script that needs the length 1 divides by the length.
- [A frame loop on each page with a gamepad map] → The loop does one call and a compare for each frame, and does nothing while the focus is outside.
- [The window loses the focus, the element keeps it] → The gamepad still works (a stick does not need the keyboard). The release of #1572 D5 sends one event, and the next frame sends the gamepad values.

## Migration Plan

No data changes. A map of #1572 gives the same values. A record with gamepad values replays as each other `update/send`.
