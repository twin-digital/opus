# The script API

A script is code that runs in a running product. A script has handlers. A handler runs for an event of a component, reads the props of the component, and returns the props that it changes. This topic gives the files of a script, the handlers, the context, the events, the fault, and the wait.

## The files of a script

A script is two files in the folder of the scripts of the product:

- `<Name>.ts`: the code file. Its default export is an object of handlers.
- `<Name>.script.json`: the sidecar. It holds the `componentType` (the ID of one component type) and the prop map `props`.

A component type has one script or none. Use `readScript` to read both files of a script. Use `checkScript` to check the code of a script. `checkScript` writes nothing. Use `writeScript` to write a script: it checks the code first, and it writes nothing when the check finds a problem. A write always writes a prop map. `writeView` does the same for a view. Use `editScript` for a small change of a script of the state. Each edit is `{ old, new }`. `old` must occur one time in the code. An edit checks the code as a write does, and writes nothing when the check finds a problem. Use `writeScript` for a new script or a large change. `editView` does the same for a view. Read the script with `readScript` before you write it, and keep each hand edit that the wish does not change. Use `query` to see which component types have a script.

Each target can have a scripts folder. See the topic `workbench-and-product`.

The sidecar maps the name of each prop to the ID of a field:

```json
{
  "componentType": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
  "props": { "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" }
}
```

## Helper files

Put code that two or more scripts use in one helper file. A helper file is a file of the scripts folder that is not the code file or the sidecar of a script. It has no sidecar, no component type, and no stored wish. A script imports it with a relative path, for example `import { overlaps } from './rules.ts'`.

Use `readHelper` to read a helper file. Use `writeHelper` to write it. It checks the helper file and each file that imports it, with the new code. It writes nothing when one check finds a problem. Use `removeHelper` to remove a helper file. It removes nothing while a script or another helper file imports it. Use `writeScript` or `editScript` for the code file of a script. Read a helper file with `readHelper` before you write it, and keep each hand edit that the wish does not change.

This helper file holds a function that two scripts use:

```ts
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
```

## The handlers

The default export has one handler for each event that the script uses. A handler is a function with two arguments:

- `props`: one key for each name of the prop map. The value is the value of the field, or `undefined` when the field has no value. A `reference` field gives the ID of an entity. A `reference-list` field gives a list of IDs. An `asset` field gives the ID, and an `asset-list` field gives a list of IDs. An `image-list` field gives a list of items `{ image, candidate?, notes }`.
- `context`: the event, the component, `random`, `ref`, and the lookups. See "The context".

A handler returns an object with the props that it changes, or `undefined`. The key `through` writes into a target (see "A write through a reference"). Another key that the prop map does not have is an error. A value of `undefined` clears the field. A handler is synchronous. A task is the exception: `task()` marks an asynchronous handler that a task runner runs outside the hub. See the topic `tasks`. A handler that returns a promise (also an `async` function) is a fault with the message "The handler gives a promise." Do not start asynchronous work in a handler that is not a task. A script has no global `fetch`. The check refuses it with the problem `fetch is not a global of a script. A task uses the network with the fetch of its context: task(async (props, { fetch }) => ...).` A helper gets the `fetch` of the task as an argument of the type `TaskFetch`. See the topic `tasks`. An error of asynchronous work in a handler that is not a task gives no fault and no input. The process prints one line, `the script <name> has an asynchronous error: <message>`, one time for each load of the script, and it continues. The message has one line and at most 500 characters, and `...` follows a cut message. These cases can still end the process: code that removes the listeners of the process, calls `process.exit`, or replaces `console.error` or `process.send`, a callback of a `FinalizationRegistry`, a rejection of `WebAssembly.compile` or `WebAssembly.instantiate`, a listener on `process` that the process calls with no scope, a list value of a result that has code (a Proxy, a getter, a `toJSON`, or an iterator), and an error of a Wishem class that a script imports.

This script adds 1 to `count` at each tick:

```ts
import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly count: number | undefined
}

const script: Script<Props> = {
  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 1 } : undefined),
}

export default script
```

The props and the context are frozen. A handler never changes them.

## Check a script

Call `checkScript` with the target, the name, and the code. The check has these parts:

- It reads the sidecar `<Name>.script.json`, or takes the argument `sidecar` (`componentType` and, when you give it, `props`).
- With no `props`, the check makes the prop map from the labels of the fields of the component type (see the topic `sidecars`), and gives it in the result.
- It gives the problems of the code with the file, the line, and the column. It runs no handler.

Correct each problem of a check, and call `checkScript` again. Tell the designer that code is correct only when the check has no problem.

## The rules of a script

- A handler is a pure function. Use only the props, the context, and constants.
- Use `random()` of the context. Never use `Math.random` or `Date.now` in a handler. A replay and a rewind must give the same result. A task is the exception: see the topic `tasks`.
- Keep no state at module level. Keep state in a field of the component.
- A code file uses only TypeScript syntax that Node.js can strip. It imports types with `import type`.
- A script uses only the JavaScript APIs that Node.js 24 has. For example, it cannot use `Temporal`, `Uint8Array.fromBase64`, `Uint8Array.prototype.toBase64`, or `Map.prototype.getOrInsert`.
- A script imports only files of its folder, types of `@thrashplay/wishem-scripts`, the value `task` of `@thrashplay/wishem-scripts`, and the packages of the `package.json` of its side (`product/` or `workbench/`). A package of `devDependencies` gives types only. To add a package, see the topic `packages`. A script imports no other package and no Node.js module. A value import of a file of the folder names the file that Node.js loads: the `.ts` path, for example `./colors.ts`. An `import` of a `.json` file needs `with { type: 'json' }`. A path out of the folder, a reference directive, `// @ts-nocheck`, `@ts-ignore`, `@ts-expect-error`, and the import of a declaration file (`.d.ts`) are problems. The rules for packages, Node.js modules, and paths out of the folder also apply to each JavaScript file of the folder (for example `.js`, `.mjs`, or `.cjs`) that the code imports or that Node.js loads for the code. In each file of the folder, a value import of a `.js` path with a `.ts` file beside it (for example `./colors.js` with `colors.js` and `colors.ts`) is a problem: import the `.ts` path, or remove one of the two files. In a helper file, a value import or a `require` of a path that Node.js cannot load is also a problem, for example `./colors.js` with only `colors.ts`. In a helper file, a `require` that loads one file while the check reads the types of a different file is also a problem, for example `require('./colors')` with `colors.js` and `colors.ts`. An import that reaches a `node_modules` folder in the scripts folder is a problem: a script imports a package only from the `package.json` of its side. A link in the scripts folder is a problem. An import that loads a `.wasm` or `.node` file is a problem.
- The generated types come from `./<Name>.script.gen.js` with `import type`. The check makes this file in memory, so it passes even when the file is not on the disk yet.
- A script can read the files of its scripts folder, of the Wishem packages that it imports, and of the packages of its side. A script cannot write a file, start a process or a worker, or read the environment. Each of these attempts is a fault with the text `ERR_ACCESS_DENIED`.

## The events

A script handles these events. A component gets at most one event for each input. A component of a type whose script waits gets no event (see "A wait"). This exception applies to each statement in this topic that a component gets an event.

| Event          | The handler runs when                                                                                                                                                 | `event`                                           |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `time/advance` | A tick of the clock passes. The handler runs for each started live component.                                                                                         | `{ type, ms, ticks, now }`                        |
| `start`        | The component and its entity are enabled, and the component did not get `start` before.                                                                               | `{ type }`                                        |
| `enable`       | A started component was not live and is live.                                                                                                                         | `{ type }`                                        |
| `disable`      | A started component was live and is not live, and it is still in the model.                                                                                           | `{ type }`                                        |
| `changed`      | An input other than a tick changed a mapped prop of a started live component. The write of a handler is not one. A write through a reference in a task result is one. | `{ type, props }`: the names of the changed props |
| `reload`       | The code of the script of a started live component was loaded again, while the construct runs. No `start` follows.                                                    | `{ type }`                                        |

A component is live when the component and its entity are enabled. A handler runs only for a component that has a script. No handler runs before the input `update/start`. The product construct sends `update/start` when it starts, so each live component gets `start` then.

**A new script in a running product.** A component that was live before its type had a script counts as started. When you add that script while the product runs, the component gets `reload` and never `start`. A `playTest` runs a new construct, which sends `start`, so it does not show this case. Do not set a value only in `start`: set it in `reload` too, or let `time/advance` use a default for a missing value.

The handlers run after the change, for each entity in the order of the entities, and for one entity for each component in its order. A handler gets the props after the writes of the handlers before it.

A key of the default export must be the name of an event or a custom name. The check refuses each other key.

## The values of a custom event

A view sends a custom event with `wishem.send(name, values)` (see the topic `view-api`). The handler of that name reads `context.event.values`. The object is always there, and it is empty for an event with no values. A value is a number, a text, a boolean, or `undefined`, so check its type before you use it.

This handler writes the direction of the event `move`:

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

## The context

The context has `event`, `self`, `random`, `ref`, and six lookups.

- `self`: `{ component, entity, componentType }` of the component of the handler.
- `random()`: a number from 0 to less than 1. The sequence depends on the input and on the component, so a replay gives the same values.
- `ref(name)`: the props of the target of the `component` prop `name`. See "A write through a reference".
- `entity(id)`: the entity with its flag `enabled` and its components, or `undefined`.
- `component(id)`: the component with its `props`, or `undefined`. A component of a type with no script has `props: undefined`.
- `components(entity, componentType)`: the components of one type of an entity, in order.
- `entitiesWith(componentType)`: the entities that have a component of that type, in the model order.
- `bytes(hash)`: the entry of the bytes of a content hash, or `undefined` when there is no entry. An entry has `mediaType`, `size`, and for an image `width` and `height`. For example, `context.bytes(props.image)?.width`.
- `assetComponent(asset, componentType)`: the first enabled component of the type in the enabled asset with the ID, as `{ id, asset, componentType, fields }`, or `undefined`. `fields` holds the value of each field by its label. With two fields of one label, the first field gives the value. A field with no value has no key. It gives `undefined` for an asset that does not exist, is disabled, has no enabled component of the type, or is in a different model.

`entity`, `component`, `components`, and `entitiesWith` give disabled entities and disabled components with their flag `enabled`. Each result of a lookup is frozen.

This script copies the prompt of the image of an asset:

```ts
import type { Script } from '@thrashplay/wishem-scripts'

const IMAGE = 'ct_33333333-3333-4333-8333-333333333333'

interface Props {
  readonly picked: string | undefined
  readonly prompt: string | undefined
}

const script: Script<Props> = {
  changed: ({ picked }, { event, assetComponent }) => {
    if (!event.props.includes('picked') || picked === undefined) {
      return undefined
    }
    const value = assetComponent(picked, IMAGE)?.fields.prompt
    return typeof value === 'string' ? { prompt: value } : undefined
  },
}

export default script
```

This script counts the components of a type and starts with a random value:

```ts
import type { Script } from '@thrashplay/wishem-scripts'

const ITEM = 'ct_22222222-2222-4222-8222-222222222222'

interface Props {
  readonly total: number | undefined
  readonly seed: number | undefined
}

const script: Script<Props> = {
  start: (_props, { random }) => ({ seed: Math.floor(random() * 100) }),
  'time/advance': (_props, { entitiesWith }) => ({ total: entitiesWith(ITEM).length }),
}

export default script
```

## A write through a reference

A `component` field of a component names a target component. A requirement of the field gives names, for example `image`. A handler reads and writes the target by the names of the requirement. It never uses the IDs of the fields of the target.

A name of the requirement is a prop name. For a target field with the label `Tile size`, the requirement item is `{ name: 'tileSize', type: 'number' }`, and the handler reads `ref('room')?.tileSize`. The target of a reference needs no script and no sidecar: `ref` and `through` use only the requirement of the field.

- `ref('target')` gives the props of the target, for example `{ image }`. It gives `undefined` when the field has no value or the reference is not valid. It reads the model after the writes of the handlers before it. `ref` with a prop that is not a `component` field is a fault.
- The key `through` of the result writes into the target. It holds one object for each `component` prop, with one value for each name of the requirement. A value of `undefined` clears the field of the target. A handler can write only into the target of its own `component` props, and never into a different component. A result with no write leaves the key `through` out. `through: undefined` is a fault: `The value of "through" is not an object.`
- `through` and `newAssets` are each a reserved name. A prop map cannot have a prop with one of these names. Only the result of a task can hold the key `newAssets` (see the topic `tasks`). A handler that is not a task and returns it is a fault: `The key "newAssets" is only for the result of a task.`

```ts
import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly target: string | undefined
  readonly prompt: string | undefined
}

interface Refs {
  readonly target: { readonly image: string | undefined }
}

const IMAGES: Readonly<Record<string, string>> = {
  a: 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
}

const script: Script<Props, never, Refs> = {
  changed: ({ prompt }, { event, ref }) => {
    if (!event.props.includes('prompt') || ref('target')?.image === undefined) {
      return undefined
    }
    return { through: { target: { image: prompt === undefined ? undefined : IMAGES[prompt] } } }
  },
}

export default script
```

A write through a reference to an `image-list` field replaces the whole list of the target. To add an item, a script keeps its list in its own field, adds the new item to that list, and writes the list. It does not read the list of the target with `ref`. A requirement item of the type `image-list` matches only an `image-list` field. A list cannot go into a `bytes` field, and one image cannot go into a list. To fill a field of one image from a list, a select step must choose one item first.

```ts
import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly target: string | undefined
  readonly image: string | undefined
  readonly images: readonly Item[] | undefined
}

interface Item {
  readonly image: string
  readonly candidate?: string
  readonly notes: Readonly<Record<string, string | number | boolean>>
}

interface Refs {
  readonly target: { readonly images: readonly Item[] | undefined }
}

const script: Script<Props, never, Refs> = {
  changed: ({ image, images }, { event }) => {
    if (!event.props.includes('image') || image === undefined) {
      return undefined
    }
    const push: Item = { image, notes: {} }
    const all = [...(images ?? []), push]
    return { images: all, through: { target: { images: all } } }
  },
}

export default script
```

The writes of one input apply in the order of the handlers. In one result, the own props apply first, and then `through`, in the order of its keys. The new assets of a task result apply before the own props (see the topic `tasks`). When two writes change one field, the last write gives the value. A write through a reference in the result of a handler sends no `changed` to its target. A write through a reference in the result of a task sends `changed` to its target, in the input of the task result, with the names of the changed props in the order of the prop map. A task handler of the target gets a mark with the path of the chain: the path of the task result and then the target.

A write through a reference that is not valid is an error of the handler. A reference is not valid when the field has no value, the target does not exist, or the target has no field for a name of the requirement.

- In a product construct, the error is a fault. The construct pauses, with the fault `reference` set to the prop. Tell the designer to select a different component, or to repair the target, and then to press Resume.
- In the workbench, the workbench refuses the input with a problem that names the script, the prop, and the reason. Nothing changes. The input `update/start` is the exception: it gives a fault.

## The events that a change tool causes

A change of the target `product` goes to the running product construct. A component of a type whose script waits gets no event, in each case of this section (see "A wait"). For each other component, the construct gives these events:

- `addEntity` and `addComponent`: `start` for each new component that is live. A new component that is disabled gets `start` when it is live the first time. A component of a type whose script waits gets no `start` (see "A wait").
- `addComponentType` and `addField`: no event for a component. The product construct gets the new definitions. A kept component gets `changed` only for a mapped prop whose value changed.
- `removeEntity` and `removeComponent`: no event for a removed component.
- `removeComponentType`: no event. The store refuses the removal while a component has the type, so no component of the type remains. The sidecar of its script stays.
- `removeField`: the store clears the value of the removed field in each component of the type. A script whose prop map names the removed field waits, so its components get no `changed` (see "A wait"). The sidecar stays. The tool gives a warning for each sidecar that maps a prop to the removed field.
- `setField` and `clearField`: `changed` for a mapped prop, for a started live component. A field that no sidecar maps causes no event.
- `setEnabled`: `enable` or `disable` for a started component, or `start` for a component that is live the first time. A component of a type whose script waits gets no `start`, `enable`, or `disable`.
- A component of an asset gets no event. An asset is not live.
- `addAsset`, `removeAsset`, and a change of a component of an asset: no event, because an asset is not live.

**Live values.** `addComponentType`, `addField`, `addComponent`, and `removeComponent` keep the live values of a running product, also of a paused one. A removed field or component loses its value. A new field or component gets its authored value, or no value. A field with a new `type`, `accept`, or `requires` gets its authored value, or no value. No tool gives a new order of entities or components, or a new type for a component that keeps its ID. Such a change sets each live value back to its authored value.

A component that keeps its ID and gets a different type is a removal and an addition. The script of the new type gets `start`, and the script of the old type gets no more events. No change tool does this.

A product that does not run gets no event. The product construct sends `start` for each live component when it starts.

## A fault

A handler faults when it throws, returns a promise, returns a value that is not an object (an array, a `Map`, a `Date`, an `Error`, a `RegExp`, a function, and an object with another `Symbol.toStringTag` such as a module namespace are not; a `Map` with the tag `Object` is accepted), returns a prop that the prop map does not have, or returns a value that the store refuses. Then:

- The change that caused the event applies to the model. No write of a handler of that change applies.
- The product records the fault: the script, the event, the entity, the component, and the message.
- No handler runs while the fault is held. The changes of the store still apply.
- The clock pauses. The product construct sends `time/set-running` with `running` set to `false`. A tick is refused with `A fault of the script <name> holds the construct.`
- The product construct prints the line `the script <name> failed at the event <event>: <message>`. The workbench shows the callout `Script error` with the same text.

The designer corrects the script and presses Resume. Resume sends `time/set-running` with `running` set to `true`. It clears the fault and sends the events that the fault held back.

A handler of `start` can fault in `update/start`. Resume then clears the fault, and the product construct sends `update/start` again.

A refused `update/start` shows as a fault too. The hub refuses `update/start` while a fault is held. The fault then has the event `update/start`, the script `update`, no entity, no component, and the text of the refusal as the message.

Say a fault to the designer in plain words. Give the name of the script and the text of the message.

## A wait

A script waits while its prop map names a field that its component type does not have. For example, an undo can remove a field before it removes the code that uses the field. A wait is not a fault: the clock runs, and the other scripts run.

- The product drops each event of the components of the type, also `start`, `reload`, a custom name, and an event that a fault held. It starts no task of the script. A dropped event does not come again.
- The wait ends when the type has each mapped field again, or when a load gives a script whose prop map names no missing field.
- The product construct prints one line for each new wait: `the script <name> waits for the field <field> of the prop "<prop>"`. For more missing fields, the clauses `the field <field> of the prop "<prop>"` follow, joined with `, `. The workbench prints this line for a workbench script.

A component can get no `start`: a component that is added or enabled while the script waits, and each component of the type when the product starts. Such a component counts as started. `Stop` and `Run` do not help while the field is missing. The return of the field sends no `reload`. Follow the rule of "A new script in a running product": set the value in `reload` too, or let `time/advance` use a default for a missing value.
