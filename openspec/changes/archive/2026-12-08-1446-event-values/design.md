# Design

## Context

- `SendPayload` (`scripts/src/custom-event.ts`) is `{ component, name }`. `CustomEvent<Name>` (`scripts/src/types.ts`) is `{ type: Name }`.
- `sendEvent` (`update/src/send.ts`) checks the payload of `update/send` and gives a `ComponentEvent` (`update/src/events.ts`). `eventOf` (`update/src/update.ts`) makes the event of the handler from it: `{ type }` for a custom name. `runHandlers` puts the same event into the mark of a task (`TaskMark.event`, `update/src/part.ts`), and the task runner gives it to the task.
- `createViewTools` (`renderer-react/src/view-tools.ts`) makes `send: (name) => ...` with the payload `{ component, name }`. `stubViewTools` records `{ kind: 'send', name }`.
- The stage (`workbench-app/src/tools/stage-input.ts`) accepts each input of the type `update/send` and sends the whole input to `play` as `constructs/send`. The page of a product build gives its renderer the input port of its link. Neither reads the payload.
- The workbench script process gets each input whole from the update proxy (`construct-manager/src/script-host/proxy.ts`), so its update subsystem sees the payload as it is.
- The hub copies each payload as JSON (`hub/src/hub.ts`): a key with the value `undefined` is lost, and `NaN` becomes `null`.
- The fixture `workbench-app/tests/fixtures/stage-send` (a view `Count.tsx` and a script `Count.ts` with the handler `reset`) and `tests/stage-send.guide.spec.ts` test a custom event from the stage with a real workbench (`node scripts/e2e-server.ts --stage-send`, port 4191).

## Goals / Non-Goals

**Goals:**

- A view sends values with a custom event, and the handler reads them.
- The values are in the record, so a replay and a play-test give the same result.
- An event with no values works as today, with the same payload.

**Non-Goals:**

- An input map, an input subsystem of the page, and the gamepad (held issues of the milestone #1445).
- A declaration of the values of an event in a sidecar, and typed values for each custom name.
- Values for the events of a construct (`start`, `changed`, and the others).
- The step `send` of the tool `playTest` (#1439). See "The plan set".

## Decisions

### D1: The values are the optional key `values` of the payload

```ts
export type EventValue = string | number | boolean
export type EventValues = Readonly<Partial<Record<string, EventValue>>>

export interface SendPayload {
  readonly component: Id
  /**
   * A custom name.
   */
  readonly name: string
  /**
   * No value: the event has no values.
   */
  readonly values?: EventValues
}

export interface CustomEvent<Name extends string = string> {
  readonly type: Name
  readonly values: EventValues
}
```

The event always has `values`, so a handler reads `context.event.values.x` with no check of the object. The type `Partial` gives `EventValue | undefined` for each read, so the type check makes the script narrow a value. A payload with no `values` stays `{ component, name }`: the record of an event with no values does not change.

Rejected: positional values (`send(name, 1, 0)`): names are clearer for the agent and in the record. Rejected: any JSON value: a nested value has no limit of depth, and the model has only numbers, texts, and booleans for such fields. The issue asks for the three types.

### D2: One check of the values, in `scripts`

```ts
export const EVENT_VALUE_LIMITS = { keys: 16, keyLength: 32, textLength: 256, maxBytes: 2048 } as const

/**
 * No value: the values are correct. The path starts with `values`.
 */
export const eventValuesProblem = (values: unknown): { message: string; path: string[] } | undefined
```

The rules are in the requirement "The values of a custom event have a fixed form". A key has the form of a prop name (`isPropName` of `@thrashplay/wishem-core`). The unit of the limit of a text is `text.length` (UTF-16 code units). `maxBytes` limits the UTF-8 bytes of `JSON.stringify(values)`, measured with `TextEncoder`, so the root entry of `scripts` stays free of Node.js APIs. The check of the bytes runs after the other checks. The largest values are 2,048 bytes for each text form. The update subsystem and the view use the same function, so they agree. The messages:

- `The values of the event are not an object.`
- `The event has <n> values. The limit is 16.`
- `The name "<key>" of a value of the event is not correct. A name has letters and digits, starts with a letter, and has at most 32 characters.`
- `The value "<key>" of the event is not a number, a text, or a boolean.`
- `The value "<key>" of the event is not a finite number.`
- `The text "<key>" of the event has <n> characters. The limit is 256.`
- `The values of the event have <n> bytes. The limit is 2048.`
- `The values of the event cannot be read.`

The function reads at most 17 values. It catches a throw of the object and gives the problem `The values of the event cannot be read.` It reads own keys (`Object.keys`) and accepts only an object whose prototype is `Object.prototype` or `null`.

The update subsystem and `wishem.send` both call it. Reason for the two places: the update subsystem is the rule (an input can come from each input subsystem), and the view gets a fast answer with no input.

### D3: The update subsystem

- `sendEvent` checks `values` after the check of the name, when the payload has the key: `eventValuesProblem(payload.values)`. For a problem it throws `InputRefusedError` with the message and the path `['payload', ...problem.path]`. A payload with `values: undefined` cannot arrive, because the hub copies the payload as JSON.
- `ComponentEvent` gets `readonly values?: EventValues`. `sendEvent` sets it to a frozen copy of the values with a null prototype (`Object.freeze(Object.assign(Object.create(null), values))`), or to no value.
- `eventOf` gives `Object.freeze({ type, values: event.values ?? EMPTY })` for a custom name, where `EMPTY` is one frozen empty object with a null prototype. The events of a construct do not change.
- The mark of a task holds the result of `eventOf`, so the entry of the part `tasks` has the values. A process boundary loses the null prototype and the freeze, so `runTask` makes the frozen object with a null prototype again for the context of the task.

### D4: The view tools

```ts
send(name: string, values?: EventValues): Promise<InputOutcome>

export type ViewToolsCall =
  | { readonly kind: 'setField'; readonly name: string; readonly value: FieldValue }
  | { readonly kind: 'send'; readonly name: string; readonly values?: EventValues }
  | { readonly kind: 'submit'; readonly input: Input }
```

`send` checks the name, then the values (when `values !== undefined`). For a problem it gives `{ ok: false, reason: 'invalid', problems: [{ message, path }] }` and sends nothing. `eventValuesProblem` reads at most 17 values, and an object that throws gives `invalid`. The payload is `{ component, name }` with no values, and `{ component, name, values }` with values. The stub records `values` only for a call with values.

### D5: The stage and the product page change no code

The two pass the input as it is. This change adds tests that prove it: the fixture `stage-send` gets a button `Add 5` that calls `wishem.send('add', { by: 5 })`, and the script `Count.ts` gets the handler `add`. `ProductPage.test.tsx` gets one test with values.

### D6: The guide and the system prompt

- `view-api.md`, section "The prop wishem": the line of `wishem.send` becomes `wishem.send(name, values)` with the form and the limits (the numbers of `EVENT_VALUE_LIMITS`: 16, 32, 256, and 2048). Section "A player input": a second example, a view that sends `move` with `{ x, y }` from key events, and these rules: send one event with values and not one name for each value; send an event only when a value changes (not at each frame); the handler writes the values to fields, and the handler of `time/advance` moves the thing.
- `script-api.md`: a section "The values of a custom event" with a handler `move` that narrows `x` and `y` with `typeof` and returns `{ moveX, moveY }`.
- `prompt/system.md`: the line of the player input says that an input with a value uses `wishem.send(name, values)` and `context.event.values`.
- A test ties the numbers of the topic to `EVENT_VALUE_LIMITS`.

### D7: The documents of the blueprint

- `docs/glossary.md`, **Custom event**: the event carries values (numbers, texts, booleans).
- `docs/concepts.md`, the line "A view sends a custom event with `wishem.send(name)`": `wishem.send(name, values)`, and "the input `update/send` carries the name and the values".
- `docs/designer-guide.md`, the section of custom events: one sentence that an event can carry values.
- The READMEs of `scripts`, `update`, `renderer-react`, and `workbench-app` (the stage).

## The plan set

The planner of #1380 planned #1447, #1441, and #1446 at one time. These decisions are the same in the three changes.

- **Order.** #1447 is first, and #1441 starts after #1447 is merged. This change does not depend on the two others and can run at the same time.
- **The link and the custom event.** #1447 changes the form of the `applied` message of the link. An input goes through the link as it is, in version 1 and in version 2. This change and #1447 share no source file. Both change `docs/concepts.md` in different sections. Both change `product-build/src/page/ProductPage.test.tsx` and tests of `update` and `construct-manager`. The new test of `ProductPage.test.tsx` uses the helpers of the file and no raw link message, so it follows the protocol that `main` has at the merge.
- **The size of a message.** The largest values are 2,048 bytes. The `applied` message of a task event holds them two times (the mark and the entry of `tasks`), so about 4.1 KB plus the message. This is below the 8,000 bytes of #1440.
- **The play-test (#1439).** The step `send` of the tool `playTest` is `{ send: { component, name } }`. This change does not change `playTest`, because #1439 is not on `main`. After the two changes are merged, a follow-up issue in the milestone `[WSH] Play-test` adds `values` to the step. The lead agent creates it. The two changes also change `agent/prompt/system.md` and `docs/glossary.md`: the second change to merge resolves them. A test of #1439 that compares a whole mark event expects `values: {}`.

## Examples

An input that a view sends:

```json
{
  "type": "update/send",
  "payload": { "component": "c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05", "name": "move", "values": { "x": 1, "y": 0 } }
}
```

The result of the hub:

```json
{ "ok": true, "seq": 42 }
```

The same input with `"values": { "position": { "x": 1 } }`:

```json
{
  "ok": false,
  "reason": "invalid",
  "problems": [
    {
      "message": "The value \"position\" of the event is not a number, a text, or a boolean.",
      "path": ["payload", "values", "position"]
    }
  ]
}
```

A script and a view:

```ts
import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly moveX: number | undefined
  readonly moveY: number | undefined
}

export default {
  move: (_props, context) => {
    const { x, y } = context.event.values
    return typeof x === 'number' && typeof y === 'number' ? { moveX: x, moveY: y } : undefined
  },
} satisfies Script<Props, 'move'>
```

```tsx
<button type='button' onClick={() => void wishem.send('move', { x: 1, y: 0 })}>
  Right
</button>
```

## Package Impact

| Package                                                                     | Published or private | Bump  | Why                                                                                                                                              |
| --------------------------------------------------------------------------- | -------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@thrashplay/wishem-scripts`                                                | private              | minor | `values` of `SendPayload` and of `CustomEvent` (**breaking** for a value of the type `CustomEvent`), `eventValuesProblem`, `EVENT_VALUE_LIMITS`. |
| `@thrashplay/wishem-update`                                                 | private              | minor | `update/send` carries and checks the values.                                                                                                     |
| `@thrashplay/wishem-renderer-react`                                         | private              | minor | `send(name, values)` and the stub.                                                                                                               |
| `@thrashplay/wishem-agent`                                                  | private              | patch | The guide topics and the system prompt.                                                                                                          |
| `@thrashplay/wishem-workbench-app`                                          | private              | patch | The fixture, the stage test, the README.                                                                                                         |
| `@thrashplay/wishem-construct-manager`, `@thrashplay/wishem-product-build`  | private              | patch | A test of each, and dependents.                                                                                                                  |
| Each other package that depends on `scripts`, `update`, or `renderer-react` | private              | patch | Dependents. The gate runner lists them.                                                                                                          |

No published package changes.

## Tests and fixtures

- `scripts/src/custom-event.test.ts`: each scenario of "The values of a custom event have a fixed form", and an object with 10,000 getters, where the test counts the reads (at most 17, with no time assertion). A type test (`*.test-d.ts` or the form that the package uses): `context.event.values.x` has the type `string | number | boolean | undefined`.
- `update/src/send.test.ts` and the tests of `update.ts`: the scenarios of "update/send gives the values to the handler" and of "The update subsystem refuses values that are not correct", the test "values.toString is undefined", the mark of a task with values, and the replay. The replay test uses three different values, so each restored value differs from the one before.
- `construct-manager/src/script-host/host.test.ts`: one test: an `update/send` with values reaches a handler of the workbench script process, and the handler writes the value.
- `renderer-react/src/view-tools.test.ts` (or the file that tests `createViewTools`): the new scenarios of `send` and of the stub. `product-build/src/page/ProductPage.test.tsx`: the scenario "A direction in a build".
- `workbench-app/tests/stage-send.guide.spec.ts`: one new test, "a product view on the stage sends add with a value". It follows the two tests of the file: each wait has its own limit of 10 seconds (expected: 1 second), the test timeout is 90 seconds, and the `finally` block stops `play` and closes the links. The count before the press differs from the count after it. The implementer runs it 5 times (3 plain, 2 with `under-load.mjs`) and reports the 5 result lines.
- The implementer of Task 5 writes the Playwright test after the code of Task 2 and Task 3 exists. It removes the handler `add` of the fixture for a moment, shows that the test fails, and restores it.

## The test guide

Each result is the result after the change. Port 4797 is an example: use a free port that the table of `docs/flow/ports.md` does not hold, and no port from 4771 to 4773.

1. Terminal 1: `cd nodejs/wishem/workbench-app && node scripts/e2e-server.ts --stage-send --port 4797`. Result: the server prints its address, and the page opens at `http://127.0.0.1:4797/`.
2. In the browser, press **Run** in the product controls. Result: the stage shows `Count <n>`, and the number goes up.
3. Press **Pause**. Read the count, for example `Count 7`. Press **Add 5** on the stage. Result: the stage shows the count plus 5 (`Count 12`), and no message shows below the stage.
4. Press **Reset count**. Result: the stage shows `Count 0` (an event with no values works as before).
5. Stop terminal 1 with Ctrl+C. Result: the process ends and leaves no process.
6. `WISHEM_E2E_SERVERS=stage-send node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/workbench-app run test:ui --project=stage-send`. Result: 3 tests pass. The new test is the steps 2 and 3 as a program, and the first test of the file is step 4.

## Open work in the same files

- No open issue of the type `Bug` names `send.ts`, `custom-event.ts`, `view-tools.ts`, or `stage-input.ts`. #1433 (a wide game is cut off on the stage) and #1435 (the warnings of the prop map) touch the stage and the views, and this change does not change their behavior.
- Changes in work that touch the same files: #951 and #1272 (`update/src/update.ts`, `update/src/part.ts`), #1358 (`agent/guide/`), #1268 (`workbench-app/tests/fixtures/`), and #1365 (`update`). The implementer merges `main` before Task 1 and reports each conflict. This change adds a key to the event and to the payload, and changes no line of the task code.
- #1439 (`playTest`): see "The plan set".

## Risks / Trade-offs

- A view can send an event at each frame (a stick), and each event is an input in the record. The guide says to send only when a value changes. An input map that cuts a stick to steps is a held issue of the milestone.
- The values have no declared type for each event. A handler must narrow each value. The code check of the agent finds a use of a value with no check, because the type has `undefined`.
- A text of 256 characters is too small for a long text input. A view of the workbench uses `setField` for that. A product view that needs it gets a follow-up issue.

## Migration Plan

No data changes. A record with `update/send` and no values replays as before. A TypeScript test that makes a `CustomEvent` by hand gets `values: {}`.
