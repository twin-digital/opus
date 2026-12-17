# The view API

A React view draws one component. It is a React component in a `.tsx` file. This topic gives the props of a view, the prop `wishem`, and the views of a nested entity.

## The files of a view

A view is two files in the folder of the React views of the product:

- `<name>.tsx`: the code file. Its default export is the React component.
- `<name>.view.json`: the sidecar. It holds `kind` (`react`), the `componentType`, and the prop map `props`. See the topic `sidecars`.

The renderer draws one picture for each enabled component of the component type. It draws the pictures in the order of the entities, and for one entity in the order of its components. It draws nothing for a disabled component or a disabled entity. A file that ends with `.test.tsx` is not a view. Use `readView` to read both files of a view.

Use `checkView` to check the code of a view. `checkView` writes nothing. Use `writeView` to write a view: it checks the code first, and it writes nothing when the check finds a problem. A write always writes a prop map. `writeScript` does the same for a script. Use `editView` for a small change of a view of the state. Each edit is `{ old, new }`. `old` must occur one time in the code. An edit checks the code as a write does, and writes nothing when the check finds a problem. Use `writeView` for a new view or a large change. `editScript` does the same for a script. Use `removeView` to remove a view that a wish no longer needs, for example a view that you wrote only for a try. `removeScript` does the same for a script. Read the view with `readView` before you write it, and keep each hand edit that the wish does not change.

## What a view imports

A view imports only `react`, `react-dom`, files of its folder, and types of `@thrashplay/wishem-renderer-react`. A view of the target `workbench` can also import files of the source folder of the page, and the components of the toolkit from `@thrashplay/wishem-ui`. A view of the target `product` has no toolkit. Import the toolkit from the barrel `@thrashplay/wishem-ui` and from no subpath of it: a subpath is a problem. The types of the toolkit come from the package, so a wrong prop is a problem. A value import of `@thrashplay/wishem-renderer-react`, any other package, a path out of the folder, a reference directive, `// @ts-nocheck`, `@ts-ignore`, `@ts-expect-error`, and the import of a declaration file (`.d.ts`) are problems. The generated types come from `./<name>.view.gen.js` with `import type`. The check makes this file in memory.

The check takes only views of the kind `react`. It also checks that the default export is a function component, and that its prop `wishem` has the type `ViewTools` or `ViewTools<Values>`.

This view of the target `workbench` draws a title in a badge of the toolkit:

```tsx
import { Badge, Panel } from '@thrashplay/wishem-ui'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Values {
  title: string
}

interface Props {
  title: string | undefined
  wishem: ViewTools<Values>
}

const TitleBadge = ({ title }: Props) => (
  <Panel title='Title'>
    <Badge variant='info'>{title}</Badge>
  </Panel>
)

export default TitleBadge
```

Correct each problem of a check, and call `checkView` again. Tell the designer that code is correct only when the check has no problem.

## The toolkit of a workbench view

A view of the target `workbench` draws with the components of `@thrashplay/wishem-ui`. Each component of the toolkit is in this table:

| Component      | Use                                              | Main props                                        |
| -------------- | ------------------------------------------------ | ------------------------------------------------- |
| `Panel`        | The root of the view: a box with a heading       | `title`, `headerEnd`, `footer`                    |
| `Field`        | A label above one control, and an error below it | `label`, `error`                                  |
| `TextInput`    | A line of text. With `type='number'`, a number   | the props of `input`, `invalid`                   |
| `TextArea`     | Text of more lines                               | the props of `textarea`, `invalid`                |
| `Select`       | One choice of a list                             | `options`, `value`, `onChange(value)`             |
| `Checkbox`     | A value that is on or off, with its own label    | `checked`, `onChange(checked)`, `children`        |
| `Button`       | An action                                        | `onClick`, `variant`, `loading`, `disabled`       |
| `ToggleButton` | A button that is pressed or not pressed          | `pressed`, `onPressedChange(pressed)`, `count`    |
| `TaskStatus`   | The status of a task, with `Stop` while it works | `task`, `onStop`                                  |
| `Thumbnail`    | One image from a hash                            | `hash`, `bytesUrl`                                |
| `Badge`        | A short state                                    | `variant`, `children`                             |
| `Callout`      | A message with a status                          | `variant`, `title`, `children`                    |
| `Table`        | Rows and columns                                 | `label`, `columns`, `rows`, `empty`               |
| `Tabs`         | Parts of the view, one at a time                 | `label`, `items`, `selected`, `onSelect`          |
| `Menu`         | A menu of actions on a right click or Shift+F10  | `label`, `items`, `onSelect(id)`, `children`      |
| `MenuButton`   | A button that opens a menu of actions            | `label`, `items`, `onSelect(id)`, `variant`       |
| `Splitter`     | A handle that sets a size with a drag or keys    | `label`, `value`, `min`, `max`, `onChange(value)` |
| `ZeroState`    | The text of a view with no data                  | `label`, `message`                                |
| `Divider`      | A line between two parts                         | `variant`                                         |
| `Quote`        | Quoted text                                      | `cite`, `children`                                |
| `Spinner`      | Work that continues                              | none                                              |
| `ThemeScope`   | Not for a view: the page sets the theme          | `theme`, `children`                               |

The rules of a view of the target `workbench`:

- The root is one `Panel` with a `title`. The title names the component type or the tool, for example `Generator`.
- Each control with a label is the one child of a `Field` with that `label`. A control in a field has no `aria-label`. A `Checkbox` has its own label in `children` and needs no `Field`.
- Each control is a component of the toolkit. A view has no element `input`, `button`, `select`, `textarea`, or `label`.
- Show the preview of an image with `Thumbnail` and `size='large'`. It does not smooth the pixels. An image with a width or a height of more than 126 pixels becomes smaller, and that preview does not show each pixel. Do not use `img` for this preview.
- The panel gives the space between its children. For a row, use a `div` with utility classes, for example `className='flex flex-wrap items-center gap-2'`. For text that is less important, use `className='text-small text-fg-muted'`.
- Use only the colour classes of the tokens. A view has no `style` prop and no raw colour (`#…`, `rgb(…)`, or a class such as `bg-[#…]`).
- The page contains and clips each element of a view with `position: fixed` or `position: absolute`. A `fixed` element is not fixed to the window. The line of the app bar has a maximum height of 30 percent of the window. A view in a tab is in a box with the height of the tab or of its content. The part of an element that is above or left of its box cannot be reached with a scroll. Do not give such an element a `bottom` or `right` anchor if it can be larger than its box. Anchor it with `top` and `left`.
- A view of the target `product` has no toolkit, and these rules do not apply to it.

## The props

A view gets one prop for each name of the prop map, in the order of the map. The value is the value of the field. A field with no value gives a prop with no value, so declare each prop with `| undefined`. A field that the map does not name gives no prop.

The type of a prop follows the type of its field:

| Field type       | Type of the prop                                                                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `string`         | `string \| undefined`                                                                                                                                    |
| `number`         | `number \| undefined`                                                                                                                                    |
| `boolean`        | `boolean \| undefined`                                                                                                                                   |
| `reference`      | `ReactNode`                                                                                                                                              |
| `reference-list` | `readonly ReactNode[] \| undefined`                                                                                                                      |
| `bytes`          | `string \| undefined`                                                                                                                                    |
| `asset`          | `string \| undefined`                                                                                                                                    |
| `asset-list`     | `readonly string[] \| undefined`                                                                                                                         |
| `component`      | `string \| undefined`                                                                                                                                    |
| `component-list` | `readonly string[] \| undefined`                                                                                                                         |
| `image-list`     | `readonly { readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string \| number \| boolean>> }[] \| undefined` |

The value of a `bytes` prop is the content hash. The value of an `asset` prop is the ID of the asset. The value of an `asset-list` prop is the list of the IDs of the assets, in the order of the value. The value of an `image-list` prop is the list of the items, in the order of the value. The value of a `component` prop is the ID of the component. The value of a `component-list` prop is the list of the IDs of the components, in the order of the value. The renderer gives each value as it is. The view reads the asset with `wishem.assetComponent` (see "The prop wishem").

The prop of a smooth `number` field can hold a value between two values of the model. At most frames, a view gets a value that is not a value of the model. At the end of each tick, a view gets the value of the model. Do not compare such a prop with a value of the model for equality.

Each view declares its own `Props` type. The generator writes the types in `<name>.view.gen.ts`: `Values` (the type of each value that `setField` takes) and `Props`.

This view draws a title:

```tsx
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Values {
  title: string
}

interface Props {
  title: string | undefined
  wishem: ViewTools<Values>
}

const TitleView = ({ title }: Props) => <h1>{title}</h1>

export default TitleView
```

## The prop wishem

Each view gets the prop `wishem` with the functions `setField`, `send`, `submit`, `stopTask`, `assetComponent`, `bytesUrl`, and `taskOf`, and the value `task` (see "The task of a component"). The functions `setField`, `send`, `submit`, and `stopTask` send an input:

- `wishem.setField(name, value)` sends one change for the field that the prop map gives for that name, in the component of the view. The view gives no ID. A name that the map does not have gives the outcome `invalid`, and sends nothing.
- `wishem.send(name, values)` sends the custom event `name` for the component of the view. The argument `values` is optional: an object with at most 16 values. A key has letters and digits, starts with a letter, and has at most 32 characters. A value is a finite number, a boolean, or a text of at most 256 characters. The JSON text of the object has at most 2048 bytes. A name that is not a custom name, or values that are not correct, give the outcome `invalid`, and send nothing.
- `wishem.submit(input)` sends an input as it is.
- `wishem.stopTask()` stops the task of the component of the view.

Each call gives a promise that never rejects. The promise has an outcome:

- `{ ok: true, seq }`: the hub accepted the input.
- `{ ok: false, reason, problems }`: the hub refused the input. The reason is `not-permitted`, `not-running`, `unknown-type`, or `invalid`.
- `reason: 'unknown'`: the link ended before the result. The renderer does not send the input again.
- `reason: 'failed'`: the hub failed to apply the input.

A choice that must stay after a reload goes in a field of the component. Examples are a selected item, a tab, and a toggle. The view reads it from its prop and changes it with `wishem.setField`. Use view state only for a short display state. An example is the load state of an image. Wishem reloads the page when a view file or a sidecar changes, and the reload clears view state.

A view of the workbench can use `setField` like this. A view of the product uses `wishem.send` for a click or a pointer input (see "A player input").

This view changes its title when the person presses the button:

```tsx
import { Button, Panel } from '@thrashplay/wishem-ui'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Values {
  title: string
}

interface Props {
  title: string | undefined
  wishem: ViewTools<Values>
}

const EditableTitle = ({ title, wishem }: Props) => (
  <Panel title='Title'>
    <Button
      onClick={() => {
        void wishem.setField('title', 'Wishem studio').then((outcome) => {
          if (!outcome.ok) {
            console.warn(`The title is not saved: ${outcome.reason}`)
          }
        })
      }}
    >
      {title}
    </Button>
  </Panel>
)

export default EditableTitle
```

The functions `assetComponent` and `bytesUrl` only read. They send no input and send no request:

- `wishem.assetComponent(asset, componentType)` gives the first enabled component of that type in the enabled asset with that ID. It gives no value when the argument is not a string, when no asset has the ID, when the asset is disabled, or when the asset has no enabled component of the type. The view draws again when the asset changes.
- `wishem.bytesUrl(hash)` gives the URL of the bytes of a content hash. It gives no value when the argument is not a content hash (`sha256-` and 64 lowercase hexadecimal digits), or when the port of the renderer gives no URL. The function is the same function while the link is the same. A view that draws a picture from the URL holds the state of the load. The state names the URL and the function `bytesUrl` at the failure, so a new link tries again.

This view draws the image of an asset. It draws nothing when it has no URL or when the load failed:

```tsx
import { useState } from 'react'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

const IMAGE_TYPE = 'ct_00000000-0000-4000-8000-000000000001'
const BYTES_FIELD = 'fld_00000000-0000-4000-8000-000000000002'

interface Values {
  image: string
}

interface Props {
  image: string | undefined
  wishem: ViewTools<Values>
}

const Picture = ({ image, wishem }: Props) => {
  const [failed, setFailed] = useState<{ url: string | null; by: ViewTools['bytesUrl'] }>()
  const bytes = wishem.assetComponent(image, IMAGE_TYPE)?.fields[BYTES_FIELD]
  const url = wishem.bytesUrl(bytes)
  if (url === undefined || (failed?.url === url && failed.by === wishem.bytesUrl)) {
    return null
  }
  return (
    <img
      src={url}
      alt=''
      onError={(event) => {
        setFailed({ url: event.currentTarget.getAttribute('src'), by: wishem.bytesUrl })
      }}
    />
  )
}

export default Picture
```

A renderer with no input port gives `not-permitted` for each call that sends. The stage of the workbench takes only the custom event of `wishem.send` and the stop of `wishem.stopTask()`. See "A player input".

## A player input

A player input is a click, a key, or a pointer event of the player of the product.

The keys of the player go into an input map (see the topic `sidecars`). A view does not read keys for a player input.

A view sends each click or pointer input with `wishem.send(name)`. The script of the component type has a handler with the same name, and the handler changes the values. Then the game works on the stage and in a build.

- Never use `wishem.setField` or `wishem.submit` for a player input. The stage takes only `update/send` and `tasks/stop`. It refuses each other input with `not-permitted`, and the game does nothing.
- Write the view and the script in the same wish. A custom name has lowercase letters, digits, and hyphens.
- Tell the designer which custom event each input uses.

This view of a cell sends the custom event `place-mark` when the player clicks it:

```tsx
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Values {
  mark: string
}

interface Props {
  mark: string | undefined
  wishem: ViewTools<Values>
}

const Cell = ({ mark, wishem }: Props) => (
  <button
    type='button'
    onClick={() => {
      void wishem.send('place-mark')
    }}
  >
    {mark}
  </button>
)

export default Cell
```

The handler `place-mark` of the script puts an X in an empty cell:

```ts
import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly mark: string | undefined
}

export default {
  'place-mark': ({ mark }) => (mark === undefined || mark === '' ? { mark: 'X' } : undefined),
} satisfies Script<Props, 'place-mark'>
```

A click or a pointer input with a value, for example a direction, uses `wishem.send(name, values)`. The handler reads `context.event.values` (see the topic `script-api`).

- Send one event with values, and not one event name for each value.
- Send an event only when a value changes, not at each frame and not at each move of the pointer.
- The handler of the custom name writes the values to fields. The handler of `time/advance` moves the thing.

This view has four buttons. It sends the custom event `move` with the direction of the button that the player holds:

```tsx
import { useRef } from 'react'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

const BUTTONS = [
  { label: 'Left', x: -1, y: 0 },
  { label: 'Right', x: 1, y: 0 },
  { label: 'Up', x: 0, y: -1 },
  { label: 'Down', x: 0, y: 1 },
]

interface Props {
  wishem: ViewTools<Record<string, never>>
}

const Pad = ({ wishem }: Props) => {
  const sent = useRef({ x: 0, y: 0 })
  const move = (x: number, y: number) => {
    if (x !== sent.current.x || y !== sent.current.y) {
      sent.current = { x, y }
      void wishem.send('move', { x, y })
    }
  }
  const stop = () => {
    move(0, 0)
  }

  return (
    <div>
      {BUTTONS.map(({ label, x, y }) => (
        <button
          key={label}
          type='button'
          onPointerDown={() => {
            move(x, y)
          }}
          onPointerUp={stop}
          onPointerLeave={stop}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export default Pad
```

## The task of a component

A handler of a script can start a task, for example a request to a service. A view reads the status of a task, and can stop the task:

- `wishem.task` is the status of the task of the component of the view. It has these members:
  - `status`: `'idle'`, `'working'`, `'failed'`, or `'interrupted'`.
  - `event`: the type of the event of the task, or `null`.
  - `error`: the text of the error, or `null`.
  - `progress`: the last progress message, or `null`.
  - `outOfDate`: `true` when a value that the last successful result was made from is different now.
  - `cycle`: the IDs of the components of a cycle that refused a write, or `null`.
- A component with no task gives `IDLE_TASK`: the status `'idle'`, `outOfDate` `false`, and `null` for each other member.
- `wishem.stopTask()` stops the task of the component of the view. It gives an outcome as each call that sends. A task that does not work gives `{ ok: false, reason, problems }`.
- `wishem.taskOf(component)` gives the status of the task of the component with that ID, for example the value of a `component` prop. It gives no value when the argument is not a string.

The view draws again when a status changes.

This view of the target `workbench` shows the status of its task and of the task of its source. `TaskStatus` has a button `Stop` while the task works:

```tsx
import { Panel, TaskStatus } from '@thrashplay/wishem-ui'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Values {
  source: string
}

interface Props {
  source: string | undefined
  wishem: ViewTools<Values>
}

const Status = ({ source, wishem }: Props) => (
  <Panel title='Status'>
    <TaskStatus task={wishem.task} onStop={wishem.stopTask} />
    {wishem.taskOf(source)?.status === 'working' ?
      <div className='text-small text-fg-muted'>The source works.</div>
    : null}
  </Panel>
)

export default Status
```

## A pointer position

The stage can show a view scaled down. Compute a pointer position in game pixels from `clientX`, `clientY`, and the rectangle of the element of the handler (`currentTarget`). This is correct when the pointer is over a child element. Do not use `offsetX` and `offsetY` for an element that has child elements. They are relative to the element under the pointer.

```text
import type { MouseEvent } from 'react'

const pointOf = (event: MouseEvent<HTMLElement>) => {
  const element = event.currentTarget
  const rect = element.getBoundingClientRect()
  const scale = rect.width / element.offsetWidth
  return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale }
}
```

The position is relative to the left top corner of the border of the element of the handler.

## A nested entity

The prop of a `reference` field is the picture of the entity that the field names. The view decides where it puts the picture. The prop of a `reference-list` field is a list with one picture for each ID of the value, in the order of the value.

An entity that a reference names is drawn only in the picture of its holder, and not at the top level. A cycle of references draws each entity one time on its path.

```tsx
import type { ReactNode } from 'react'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  items: readonly ReactNode[] | undefined
  wishem: ViewTools<Record<string, never>>
}

const List = ({ items }: Props) => (
  <ul>
    {items?.map((item, index) => (
      <li key={index}>{item}</li>
    ))}
  </ul>
)

export default List
```

## The position of an entity

A component of the type `Position` places an entity. The type has the ID `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159`, and the label does not matter. It has two `number` fields, `x` and `y`. A value that is not a finite number counts as 0.

When a top-level entity has an enabled `Position` component, the renderer draws the views of the entity in one box. The box is at `x`, `y` px from the top left corner of the containing block. A view needs no `position` style. Do not give a view a `position` style to place the entity.

- The renderer draws the placed entities in the order of the entities. The later entity is on top where two entities overlap. The box has no `z-index`. A placed entity paints above the entities in the flow.
- An entity with no enabled `Position` draws in the flow. An entity with a `Position` and no view has no box.
- A held entity (a `reference` field or a `reference-list` field names it) ignores its `Position`. It draws in the picture of its holder.
- An `absolute` element of a view in a box takes the box as its containing block.
- A `smooth` field does not blend the box. The box moves at each tick, not between two ticks.
- When a `Position` is added, removed, enabled, or disabled, the renderer mounts the views of the entity again. A view loses its local state and its focus.

## The tab of a workbench tool

The page shows each top-level entity of the workbench that draws a view in its own tab. A tool is one top-level entity. The tab draws only that entity and the entities that it holds. The entity of the app bar has no tab. It draws in a line above the main area.

- Give the entity of a tool a `Name` field with the name of the tool. The tab has that name. With no `Name` field, the tab has the label of the component type.
- Put the other entities of the tool under that entity through `reference` fields and `reference-list` fields of its view. See "A nested entity". An entity that no view holds gets its own tab.
- The panel of a tool can be as tall as it needs, because its tab scrolls.
- While its tab is not selected, a panel is hidden, and a view that measures itself gets 0 pixels. Measure again when the size changes, for example with a `ResizeObserver`.

## The rules of a view

- A view draws from its props. The model holds the data of the product, not the view.
- The names `wishem` and `key` are reserved. A prop map cannot use them.
- The generator writes the type of each view prop. Read views with `readView`, check them with `checkView`, and write them with `writeView`.
- A view of the target `workbench` that shows the items of an `image-list` or `asset-list` prop shows at most the last 8 items, the newest last, as the product panel does. Above 8 items, it shows the text `8 of <count> shown` and a button `Show all <count>`. When all items show, the button is `Show the last 8`.
