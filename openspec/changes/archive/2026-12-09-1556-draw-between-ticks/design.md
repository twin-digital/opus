# Design

## Context

The React renderer (`renderer-react/src/Renderer.tsx`) reads the part `store` and the part `tasks` of a port with `useSyncExternalStore`, and draws each view when one of them is a different object. A tick is one `applied` event of `time/advance`: the part `time` (`now`, `ticks`, `running`, `stepMs`) and the part `store` change in the same event. So the picture changes only at a tick. The measurement report of #1441 (`docs/milestones/smooth-motion-measurement.md`) gives `fail` for the limit 3 (motion of 2 logical pixels or less).

`docs/concepts.md` holds the **Agreed** decision "interpolation in a renderer": the renderer keeps the last two states and draws a value between them from its own real time, one tick late. The model says which fields move between two values and which fields jump. This drawing state is derived from two states of the model, so it is not state of the product (rule R1).

The frame case of the bench checks that the commit of a tick draws the `x` of that tick. With a draw between two ticks, the commit of a tick draws the old position, so the check must use a field that jumps.

Open issue #1627 (type Bug) is about a view that throws on the page of a build and the three-renderers page. This change does not change it: it adds no view guard.

## Goals / Non-Goals

**Goals:**

- A `number` field with `smooth: true` moves between two ticks on the stage and on the page of a product build.
- The values of the model do not change. Only the drawing changes.
- The frame time stays below 8 ms at the 95th percentile on the production page, and the motion is 2 logical pixels or less between two frames.
- The measurement report holds the new numbers.

**Non-Goals:**

- The PixiJS renderer and the Godot renderer. They ignore the key `smooth`. No new Godot feature.
- A control of the workbench to set `smooth`. The designer gets it through a wish (the agent tools) or the definition file. No UI component or token changes, so this change has no UI section and no change of the style guide.
- A blend of an angle, a color, or a value that is not a number.
- Extrapolation (a draw ahead of the last tick).

## Decisions

### D1: The key smooth of a number field

`FieldDefinition` gets the optional key `smooth?: boolean`. `validateModel` reads it like `accept`:

- On a `number` field, `true` puts `smooth: true` in the validated field. `false` puts no key.
- On another field type, the problem is `<field> has \`smooth\`, but only a field of the type "number" has it`at the path`[..., 'smooth']`.
- A value that is not a boolean gives `<field> has \`smooth\` <describeValue(value)>, which is not true or false`.

The store needs no new code: `replace-definitions` compares only `type`, `accept`, and `requires` to keep a value (`core/src/store.ts`, the function near "Replaces the definitions"). The tests prove it. `add-field` and `add-component-type` validate the new model, so they refuse a wrong key. `construct-manager` (`productChanges`) also compares only `type`, `accept`, and `requires`, so a hand edit of `smooth` while `play` runs goes as one `store/replace-definitions` with the live values. It needs no change.

The definition files of `host-nodejs` hold the JSON of each definition, so the key goes through a write and a read with no change of `host-nodejs`. `docs/glossary.md` (the term **Field**) names the key.

### D2: The agent tools

`newFieldShape` in `agent/src/tools/schemas.ts` gets `smooth: z.boolean().optional()` with the description: `Only for the type "number": true makes a renderer draw the value between two ticks, one tick late. Use it for a position or another value that moves at each tick. Leave it out for a value that jumps.` `toField` in `agent/src/tools/definitions.ts` copies `smooth` when it is given. The store refuses a wrong key, and the tool gives the problem of the store, as for `accept`.

The topic `model-contract` gets a paragraph after the paragraph of `accept`. The topic `view-api` gets one paragraph on the prop of a smooth field. `requirementSchema` (the items of `requires`) does not get the key: a requirement matches by name and type only.

### D3: When the renderer starts a blend

The renderer keeps the last state that it read: the model, the time point (`now` and `ticks` of the part `time`), and one blend for each smooth value that moves. A blend is a chain of segments `{ from, to, start, length }`. The value at the time `t` is `from + (to - from) × min(1, max(0, (t - start) / length))` of the segment that runs at `t`. A segment starts when the segment before it ends.

At each event of the port, when the part `store` or the part `time` is a different object, the renderer reads the arrival time `at = frames.now()` and makes the next state:

1. The new state is the **next tick** when the last and the new time point exist, `ticks` is the last plus 1, and `now` is greater than the last `now`.
2. For each component of each entity of the new model, and each field of its definition with `smooth: true` and a number value `v`:
   - The last model has the same component ID, with the same type and a number value `w`.
   - If `v === w`: keep the blend of the value, if it has one.
   - If `v !== w` and the new state is the next tick: queue a segment from `w` to `v`, with `length = new now - last now`. It starts at the larger of `at` and the end of the running chain. With no running chain, `start = at`. A chain holds at most 3 segments. A new segment beyond that drops the oldest segment, and the rest start at `at`, one after the other.
   - Else: no blend. The view gets `v` at once.
3. A chain that ended (`at >=` the end of its last segment) is removed. The leading segments of a chain that ended are removed. A blend whose field is no longer smooth, or whose component is gone, is removed.

A new port, a new prop `views`, or a new frame source starts with no last state, so its first picture draws each value at once. A component of an asset never moves: the renderer does not draw assets.

A length and a start are in milliseconds of the frame source. A jump has `ticks` smaller (rewind, step back), the same (a write that is not a tick), or 2 or more above the last `ticks`. The key of a blend is the component ID and the field ID. A held entity uses the same key, so the picture of a holder draws the blended value of each held view.

The renderer reads the part `time` as data (`now` and `ticks` are numbers). It does not import `@thrashplay/wishem-clock`, so the package dependency view does not change.

### D4: The frame source and the frame loop

```ts
export interface FrameSource {
  now(): number
  request(callback: (time: number) => void): number
  cancel(handle: number): void
}
```

`browserFrames` uses `performance.now()`, `requestAnimationFrame`, and `cancelAnimationFrame`. The time of the callback and `now()` have the same origin.

The motion state lives in a small external store in `renderer-react` (`src/motion.ts`), made for each port, views, and frame source. It makes the next state of D3 at each event of the port, and has a second store, the frame time. The `Renderer` reads the model from the motion store, and the part `tasks` from the port with its own `useSyncExternalStore`. So one `Renderer` has two listeners on the port. While one blend or more has not ended, it keeps one frame request. At each callback it sets the frame time to the time of the callback, removes the blends that ended, and asks again only when a blend remains. When the last blend ends, the frame time is set to the end, so that each view gets the value of the model.

`ViewHost` of a component with a blend reads the frame time with `useSyncExternalStore`. React commits an update of `useSyncExternalStore` in the same task as the frame callback, so the commit is before the paint of that frame. `ViewHost` computes each blended prop at the frame time. Each other `ViewHost` does not subscribe to the frame time.

The motion store subscribes to the port when it gets its first listener. When it loses its last listener, it unsubscribes and cancels its frame request. So StrictMode, an unmount, and a change of the port, the views, or the frame source leave no listener. `read()` gives the state of the port also before the first listener. With no blend, the store makes no request.

### D5: A view with the same props is not called again

`ViewHost` is wrapped in `memo` with a compare function: the same `view`, `component`, `definition`, `propMap`, `input`, `assets`, `bytesUrl`, `tasks`, and `blends`, and each entry of `fields` with `Object.is`. The store keeps each unchanged component and value as the same object (`wishem/core/store` "The part of the store does not change in place"), so a tick that moves 9 movers calls 9 views and not the view of the room with 800 tiles. The prop of a `reference` field is a new picture at each draw, so a holder is called again, as before.

This keeps the tick commit small on the production page and on the stage (the development page). The measurement of #1441 gave 14.8 ms at the 95th percentile for the tick commit of the development page.

### D6: The bench measures the tick commit, the frame commit, and the motion

The model (`bench/src/full-size.ts`): `x` and `y` of `Mover` get `smooth: true`. The tick case and the link size do not change.

The frame case starts the construct with `moverScript({ frame: true })` (a new option `frame` of `startBenchConstruct`). So the field `frame` of each mover changes at each tick and jumps. `Mover.view.json` maps `frame`. `Mover.tsx` writes `data-x`, `data-y`, and `data-frame`.

The page (`src/page/`):

- **Tick commit.** `stampSocket` reads `frame` of the first mover from the message (the field `frame` in place of `x`). `checkCommit` compares `data-frame` with the `frame` of the tick, and needs a mutation record of `data-frame` in the commit. The rest of `frameSamples` stays.
- **Frame commit.** `stampFrames(source, onStart)` wraps `browserFrames`: it calls `onStart(performance.now())` before the callback of the renderer. The page gives it to `Renderer` as `frames`. In `onStart`, `stampFrames` sets a store of the page (the frame start). `CommitProbe` reads that store with `useSyncExternalStore`, so it commits in the same flush as the views. In its layout effect, when a frame start waits, it adds `{ at: start, ms: now - start }` to `PageData.frameCommits` and clears the start.
- **Motion.** `startMotionProbe(data)` runs the frame loop of the page (`requestAnimationFrame`) and adds `{ at, x, y }` of the first mover (from `data-x` and `data-y`) to `PageData.positions` at each frame.
- `frameCommitSamples` and `motionSamples` keep the entries whose `at` is from the arrival of the first measured tick to the arrival of the last measured tick. A motion sample is `Math.hypot(x2 - x1, y2 - y1)` of two positions in a sequence.

The result file: for a frame case, `samples.main` holds the tick commits (as before), `samples.second` holds the frame commits, and the new key `motion` holds the motion samples. A tick case has `motion: []`. `notValid` counts only ticks.

The test `tests/frame-case.ui.test.ts` also checks: `samples.second` and `motion` are not empty, and the distinct drawn `x` values of the first mover in the window are more than the measured ticks (`FrameCase.drawnX`, the count of distinct `x` of `positions`).

### D7: The report and its limits

`src/report.ts`:

- The frame table has the columns `Step`, `Page`, `Tick commit: median`, `p95`, `Max`, `Frame commit: median`, `p95`, `Max`, `Motion: median`, `p95`, `Max`, `Samples`, `Not valid`, `Load average`, `Runs`. A motion number is in logical pixels with 2 decimals.
- The limit 2 at a step is `p95(tick commit) + p95(frame commit)` of the production page. The worst step decides. The line gives the sum and its two parts.
- The limit 3 at a step is the larger of `p95(motion)` of the production page and of the development page. It passes at 2.00 or less. It does not depend on the limits 1 and 2. A case of either page with no motion sample gives `not decided (no motion at <step> ms)` and exit code 1.
- The line of the limit 2 has a sub-line with the values of the development page (the stage). The sub-line decides no limit.
- For a case with more runs, the run with the median of the value of the limit 2 is kept, as before.
- The held work has two lines: #676 and the PixiJS stage. The line of the draw between two ticks is removed.
- The text above the frame table defines the tick commit, the frame commit, and the motion. It keeps the sentences about the arrival of a tick, the end of the commit, and the valid ticks.
- The rule of `smooth-motion-measurement.md` "run a case two more times from 75 % to 125 % of its limit" also applies to the motion.

### D8: The fixture of a moving ball

Two copies of one small product, in `workbench-app/tests/fixtures/motion/product/` and in `product-build/tests/fixtures/motion/` (`design-record.md` gives why there are two):

- `model/definitions/ct_<uuid>.json`: the type `Ball` with `x` (`number`, `smooth: true`) and `speed` (`number`).
- `model/state.json`: one entity with a `Ball` component, `x` `0` and `speed` `60`.
- `scripts/Roll.ts` and `Roll.script.json`: at `time/advance { ms }`, `x` moves by `speed × ms / 1000` (3 at 50 ms). When `x <= 0`, `speed` becomes `+|speed|`. When `x >= 300`, `speed` becomes `-|speed|`. Each value is a multiple of 3.
- `views/Ball.tsx` and `Ball.view.json`: `<div data-ball data-x={x} style={{ transform: translateX(x px) }} />` with `role='img'` and `aria-label='Ball'`.

`workbench-app/tests/fixtures/motion/workbench/` is a copy of the workbench of `tasks-status`. `scripts/e2e-server.ts` accepts `--tasks-fixture motion`. The IDs are new UUIDs. No file or text of a game of the owner.

## Interfaces

`@thrashplay/wishem-core` (`src/model.ts`):

```ts
export interface FieldDefinition {
  id: Id
  label: string
  type: FieldType
  accept?: string[]
  requires?: Id | FieldRequirement[]
  /**
   * Only on a `number` field: `true` lets a renderer draw the value between two ticks.
   */
  smooth?: boolean
}
```

`@thrashplay/wishem-renderer-react` (`src/frames.ts`, exported from `src/index.ts`):

```ts
export interface FrameSource {
  now(): number
  request(callback: (time: number) => void): number
  cancel(handle: number): void
}
export const browserFrames: FrameSource

export interface RendererProps {
  port: PortReader
  views: ViewTable
  input?: InputPort
  /**
   * With no value, `browserFrames`.
   */
  frames?: FrameSource
}
```

`renderer-react` (`src/motion.ts`, not exported from the root entry):

```ts
export interface TimePoint {
  readonly now: number
  readonly ticks: number
}
export interface Blend {
  readonly from: number
  readonly to: number
  readonly start: number
  readonly length: number
}
export interface MotionState {
  readonly model: Model | undefined
  readonly time: TimePoint | undefined
  /** The key is `<component ID> <field ID>`. */
  readonly blends: ReadonlyMap<string, Blend>
}
export const timePointOf: (part: unknown) => TimePoint | undefined
export const nextMotion: (
  last: MotionState,
  model: Model | undefined,
  time: TimePoint | undefined,
  at: number,
) => MotionState
/** `from + (to - from) × min(1, max(0, (time - start) / length))` */
export const valueAt: (blend: Blend, time: number) => number
export interface MotionStore {
  subscribe(listener: () => void): () => void
  read(): MotionState
  subscribeFrame(listener: () => void): () => void
  readFrame(): number
  close(): void
}
export const createMotionStore: (port: PortReader, frames: FrameSource) => MotionStore
```

`@thrashplay/wishem-bench`:

```ts
// src/results.ts
export interface ResultFile {
  // ...the keys of #1441
  /** Logical pixels between two frames. Empty for a tick case. */
  readonly motion: readonly number[]
}
// src/page/check-commit.ts
export interface PageData {
  readonly arrivals: TickStamp[]
  readonly commits: Record<number, Commit>
  drawnBeforeProbe: number
  readonly frameCommits: { readonly at: number; readonly ms: number }[]
  readonly positions: { readonly at: number; readonly x: number; readonly y: number }[]
}
export const frameCommitSamples: (data: PageData, from: number, to: number) => number[]
export const motionSamples: (data: PageData, from: number, to: number) => number[]
// src/page/stamp-socket.ts: TickStamp.x becomes TickStamp.frame
// src/construct.ts
export interface BenchConstructOptions {
  /* ... */ frame?: boolean
}
```

## Data Model

The key `smooth` is new on `FieldDefinition`. `Blend` and `MotionState` are new types of the renderer and are not in the model.

```mermaid
classDiagram
  class FieldDefinition {
    id
    label
    type
    accept?
    requires?
    smooth? (new)
  }
  class MotionState {
    model
    time: TimePoint
    blends
  }
  class Blend {
    from
    to
    start
    length
  }
  FieldDefinition <.. MotionState : reads smooth
  MotionState "1" o-- "*" Blend
```

```mermaid
stateDiagram-v2
  [*] --> Still
  Still --> Moving : next tick changes the value
  Moving --> Moving : next tick (new blend from the last value, after the running blend)
  Moving --> Still : the blend ends
  Moving --> Still : a jump (rewind, write, new port, no time)
```

## The flow of one tick

```mermaid
sequenceDiagram
  participant H as Hub (product construct)
  participant P as Port (link)
  participant M as Motion store
  participant V as ViewHost of the ball
  participant F as Frame source
  H->>P: applied time/advance (time and store change)
  P->>M: event
  M->>F: now() = at
  M->>M: next tick: blend from the last value, after the running blend, to new x
  M-->>V: new model (commit of the tick, x = drawn value)
  M->>F: request(frame)
  F->>M: callback(t)
  M-->>V: frame time t (commit before the paint)
  Note over M,F: ask again while a blend has not ended
  H->>P: applied hub/rewind
  P->>M: event (ticks smaller)
  M-->>V: new x at once, no blend
  M->>F: cancel
```

## Examples

A definition file of the product:

```json
{
  "id": "ct_6d2f0a41-3c8e-4b57-9a16-e2b4c7d90f35",
  "label": "Ball",
  "fields": [
    { "id": "fld_1a7c3e95-0b4d-4f62-8e21-5c9d7a3b6f04", "label": "x", "type": "number", "smooth": true },
    { "id": "fld_8e4b2d06-7f1a-4c39-b5e8-0d3a9c6f1e72", "label": "speed", "type": "number" }
  ]
}
```

A wrong key, in the terminal of the workbench after a hand edit:

```
wishem: definitions/ct_6d2f0a41-3c8e-4b57-9a16-e2b4c7d90f35.json is not correct:
  definitions.0.fields.1.smooth: Field "speed" of Component type "Ball" has `smooth` "yes", which is not true or false
```

The lines of `bench:report` after the change (the numbers are an example, not measured):

```
bench: limit 1 (tick below 4 ms): fail (10.91 ms at 16 ms)
bench: limit 2 (frame below 8 ms): pass (2.30 ms at 16 ms: tick commit 1.10 ms, frame commit 1.20 ms)
bench: limit 3 (motion of 2 logical pixels or less): pass (1.66 logical pixels at 16 ms)
bench: wrote ../docs/milestones/smooth-motion-measurement.md
```

The held work of the report:

```
- The batch write of a tick (#676): needed (the limit 1 fails).
- The milestone for a PixiJS stage (#832, #945): not needed (the limit 2 passes).
```

## Package Impact

| Package                                  | Published or private | Bump  | Why                                                                                  |
| ---------------------------------------- | -------------------- | ----- | ------------------------------------------------------------------------------------ |
| `@thrashplay/wishem-core`                | private              | minor | The key `smooth` of a `number` field and its validation.                             |
| `@thrashplay/wishem-agent`               | private              | minor | `addField` and `addComponentType` take `smooth`. The guide topics.                   |
| `@thrashplay/wishem-renderer-react`      | private              | minor | The draw between two ticks, `FrameSource`, `browserFrames`, and the memo of a view.  |
| `@thrashplay/wishem-bench`               | private              | minor | The smooth movers, the frame commit, the motion, and the new report.                 |
| `@thrashplay/wishem-workbench-app`       | private              | patch | The stage draws between two ticks (through `renderer-react`). New fixture and test.  |
| `@thrashplay/wishem-product-build`       | private              | patch | The page of a build draws between two ticks (through `renderer-react`). New test.    |
| Each other dependent of `core`           | private              | patch | The type `FieldDefinition` has a new optional key. One changeset for the dependents. |
| Each other dependent of `renderer-react` | private              | patch | The behavior of `Renderer` changes. Same changeset as the dependents of `core`.      |

The dependents of `core` are `agent`, `bench`, `clock`, `command`, `construct-manager`, `docs-check`, `host-nodejs`, `pixi-page`, `product-build`, `renderer-godot`, `renderer-pixi`, `renderer-react`, `sample-product`, `scripts`, `three-renderers`, `ui`, `update`, `workbench`, `workbench-app`, and `workbench-archive`. The changesets: one or more for each row with its own change (`core`, `agent`, `renderer-react`, `bench`) and one patch changeset for all other dependents. No change breaks a caller: the new keys and props are optional.

## Tests and fixtures

- `core/src/validate-model.test.ts`: each scenario of "A number field can be smooth" and "The key smooth is correct only on a number field". `core/src/store.test.ts`: each scenario of "A change of the key smooth keeps the values".
- `agent/src/tools/*.test.ts` (next to the tests of `accept`): each scenario of "The agent can make a smooth field". The guide check (`Each code example of the guide passes the type check`) covers an example with `smooth`.
- `renderer-react/src/motion.test.ts`: `nextMotion` and `valueAt` for each scenario of the requirements of the blend and of the jump, with fixed times. The step back uses a history in which the restored `x` (3) differs from the drawn value and from the value before (6).
- `renderer-react/src/Renderer.motion.test.tsx`: a direct hub with a time subsystem of the test (id `time`, part `{ now, ticks, running }`, input `time/advance`), a wrapper of `createStore` with the id `store` that also applies `time/advance` and sets `x`, and a fake frame source. Each scenario of "The renderer draws a smooth value between two ticks", "A blend moves the value in the time of its length", "A smooth value jumps…", "The next tick keeps the blend of a value that does not change", "The renderer asks for a frame only while a value moves", and "A page can give the frame source" (the default: a spy on `requestAnimationFrame` of jsdom). `Renderer.test.tsx`: the scenarios of "A view with the same props is not called again" and the new scenario of "The picture follows the part store" and of "A new draw calls only the changed views".
- `bench`: `full-size.test.ts` (the definitions), `check-commit.test.ts` (the check with `frame`, `frameCommitSamples`, `motionSamples` with a window), `stamp-socket.test.ts` (`frame`), `report.test.ts` (each scenario of the requirements of the report), `frame-case.ui.test.ts` (D6).
- `workbench-app/tests/tasks.motion.guide.spec.ts` (project `tasks`, own server with `--tasks-fixture motion`): the steps 2 to 7 of the test guide.
- `product-build/tests/motion.page.ui.test.ts` (in `testMatch` of `playwright.config.ts`): the steps 8 and 9 of the test guide.
- The margin rule for each test with real processes or a browser: each limit is at least 3 times the expected time, each wait has its own limit below the test timeout, and the test kills each process that it started (or its process group) on a pass and on a failure. A read of the drawn values is one `page.evaluate` with its own frame loop and a limit of 5 seconds (expected: 1 second).
- **Five runs.** The implementer runs each new or changed test with real processes or a browser 5 times: 3 plain runs and 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <command for the one file>`. The report gives the result line of each run. A run that fails one time is not done: find the cause.
- **A test written after its code.** Break the code on purpose, show the failing run, and restore the code. The breaks: the renderer draws the value of the model at once (each blend test and `frame-case.ui.test.ts` fail), and the renderer starts a blend at a rewind (the step-back tests fail).
- No test compares a measured time or a measured motion with a limit. The load of the computer changes them.

## The test guide

Each result below is the result after the change. On `main` (commit `655ddef12`), the measurement report gives `Limit 3 (motion of 2 logical pixels or less): fail`, and the stage draws a new value only at a tick. Run each heavy command with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. Build first: `pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app --filter @thrashplay/wishem-product-build --filter @thrashplay/wishem-bench`.

To read the drawn values in the browser, paste this in the console of the page. It prints the count of the different values of `x` and of the ticks in one second, and the first values:

```js
;(() => {
  const seen = new Set(),
    tick = () => Number(/Tick (\d+)/i.exec(document.body.innerText)?.[1] ?? NaN),
    t0 = tick(),
    end = performance.now() + 1000
  const read = () => {
    seen.add(document.querySelector('[data-ball]')?.getAttribute('data-x'))
    if (performance.now() < end) requestAnimationFrame(read)
    else console.log('values', seen.size, 'ticks', tick() - t0, [...seen].slice(0, 8))
  }
  requestAnimationFrame(read)
})()
```

1. From `nodejs/wishem/workbench-app`, take a free port and a new folder: `PORT=$(node -e "const s=require('net').createServer().listen(0,()=>{console.log(s.address().port);s.close()})")` and `ROOT=$(mktemp -d)`. Run `node scripts/e2e-server.ts --tasks --tasks-fixture motion --tasks-root "$ROOT" --port "$PORT"`. Result: the page answers at `http://127.0.0.1:$PORT/`, and `"$ROOT"/product/model/definitions/` holds the definition of `Ball` with `"smooth": true`.
2. Open `http://127.0.0.1:$PORT/`, open the product, and press `Run`. Paste the snippet. Result: `values` is greater than `ticks` (about 60 and 20), and some values are not a multiple of 3, for example `values 58 ticks 20 ['0','0.84','1.92', …]`.
3. Press `Pause`, wait one second, and paste the snippet. Result: `values 1 ticks 0`, and the value is a multiple of 3. The `x` in the model panel is the authored value and does not follow the run.
4. Press `Step back`. Paste the snippet at once. Result: `values 1`, and the value is the old value minus 3 (or plus 3 after a turn). The snippet shows no value between the two.
5. Press `Resume`. Edit `"$ROOT"/product/model/definitions/<id of Ball>.json` and remove `"smooth": true`. Save. After 2 seconds, paste the snippet. Result: `values` is at most `ticks` plus 1, and each value is a multiple of 3. The tick of the controls goes on (no new start). Put `"smooth": true` back. After 2 seconds the snippet gives `values` greater than `ticks` again.
6. Press `Pause`. Set `x` of the ball to `150` in `"$ROOT"/product/model/state.json`. Save. Within 2 seconds the stage draws `150`. Paste the snippet. Result: `values 1`, the value `150`.
7. Press `Resume` for 2 seconds, then `Stop`, then `Run`. Paste the snippet at once. Result: the first value is `150`, the `x` of the product model. Stop the server with Ctrl+C. `pgrep -af e2e-server` shows no process of this run.
8. From the root, `OUT=$(mktemp -d)`, then `node nodejs/wishem/command/dist/cli.js build --product nodejs/wishem/product-build/tests/fixtures/motion/model --product-scripts nodejs/wishem/product-build/tests/fixtures/motion/scripts --product-views nodejs/wishem/product-build/tests/fixtures/motion/views --name motion --step-ms 50 --out "$OUT"`. Extract the archive in `"$OUT"` and run `node run.mjs --port 0` in the extracted folder. Open the address that it prints. Press `Start`. Paste the snippet (the page has no tick text, so `ticks` is `NaN`). Result: `values` is about 60, and some values are not a multiple of 3.
9. Stop `run.mjs` with Ctrl+C, and start it again with `--port <the port of step 8>`. The page connects again with no reload. Paste the snippet at once. The page shows `Start`, because the new process is paused. Result: the first value is `0`, the `x` of the product model. Press `Start`, and paste the snippet. Result: `values` is about 60 again.
10. Run the bench (each command in its own slot, from the root): `pnpm --filter @thrashplay/wishem-bench bench --kind frame --step 16 --mode production`. Result: a line with the tick commit, the frame commit, and the motion (median, p95, max), `not valid: 0`, and `bench: wrote ... frame-production-16.json`. The file has a non-empty `motion`.
11. Run the other 8 cases and `pnpm --filter @thrashplay/wishem-bench bench:report --in .results --out ../docs/milestones/smooth-motion-measurement.md`. Result: three limit lines as in "Examples", with `pass` for the limit 2 and `fail` for the limit 3 (2.8 to 3.0 logical pixels; the owner decided to merge as measured, and #1787 follows), and two lines of held work. `grep -c "$(hostname)" nodejs/wishem/docs/milestones/smooth-motion-measurement.md` gives 0.

The steps 2 to 7 are `workbench-app/tests/tasks.motion.guide.spec.ts`. The steps 8 and 9 are `product-build/tests/motion.page.ui.test.ts`. Step 10 with fewer ticks is `bench/tests/frame-case.ui.test.ts`. Step 11 is `bench/src/report.test.ts` with fixture results, and Task 9 does it with the real bench.

## Where this change meets #676

#676 (the batch write of a tick) is planned at the same time.

- **The measurement report.** Each change runs the bench and writes `smooth-motion-measurement.md`. The change that merges second runs the bench again on its branch after a merge of `main`, so that the report measures both changes. The report names its commit.
- **`core/src/store.ts`.** #676 adds a batch write to the store. This change adds no code to the store, only tests in `store.test.ts`. A conflict in the test file is two blocks next to each other.
- **One tick is one event.** D3 needs the part `time` and the part `store` of a tick in one `applied` event, with `ticks` plus 1. #676 must keep one input `time/advance` for each tick, with all its writes in the same `applied` event. The test "Half of a tick" in `renderer-react` fails when this is not true.
- **The limit 1.** This change does not change the tick time. The line of #676 in the report stays `needed` until #676 makes the limit 1 pass.

## Decisions that the owner can change

- D1: the key is `smooth: true` on a `number` field, not a new field type.
- D3: a blend is queued after the running blend, takes the length of one tick, and draws a far jump in one tick as a fast motion. A product puts a far jump (a teleport) in a field that is not smooth.
- D7: the limit 2 adds the two 95th percentiles. The limit 3 uses the distance on the two axes.

## Risks / Trade-offs

- **The headless browser has no GPU.** Its frame rate can be lower than 60 frames each second. At 30 frames, a mover moves 3.3 logical pixels on the two axes between two frames, and the limit 3 fails. Mitigation: the report gives the motion of each step. When the limit 3 fails at all steps with a frame commit below 2 ms, the cause is the frame rate of the browser; Task 9 reports it, and the lead agent asks the owner.
- **A late tick makes a short hold.** The picture waits at the end value of the chain, and the next segment starts at the arrival. Two ticks that arrive together play one after the other at the speed of one tick.
- **A blend of a teleport.** See "Decisions that the owner can change".
- **A memo hides a view that reads a value outside its props.** A view is a function of its props by the React contract. The tests of the views of the sample product and of the workbench run.
- **One more prop on the test page of the bench.** `frames` is optional, so no other page changes.

## Migration Plan

None. Each new key and prop is optional. A model with no key `smooth` draws as before, except that a view with the same props is not called again.
