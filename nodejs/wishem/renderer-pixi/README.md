# @thrashplay/wishem-renderer-pixi

The PixiJS renderer of Wishem. It reads the joined state of a construct through a port and draws one PixiJS display object for each enabled component that has a PixiJS view.

The package uses no Node.js API. The lint of the package fails when a source file, other than a test file, imports a `node:` module. The tests run in Node.js with no web browser and no graphics card.

## What the package does and what the page does

The package is a library. It does not know the address of a hub, a link, a folder of views, or a clock.

The page that uses the package does this:

- It makes the port. The port is a direct port of a hub in the same process, or a remote port of a link.
- It holds the view files and the sidecars, and it calls `collectViews` to make the table of views.
- It makes the PixiJS application, and it gives `app.stage` and `app.screen` to the renderer.
- It gives an input port as `input` when a view can stop a task.
- It closes the port.

The renderer does this:

- It reads the parts `store` and `tasks` through `read` and `subscribe` only.
- It adds one root container to the stage, and it keeps one display object for each drawn component in that root.
- It sets the display objects again when the part `store` or the part `tasks` is a different object. A new part `tasks` makes and removes no display object.

The renderer sends an input only when a view calls `tools.stopTask()`, and only through the port `input`. It attaches no subsystem, and does not close a port. It does not draw. The PixiJS application draws the stage on each frame.

`pixi.js` is a peer dependency. The page and the package must use one copy of PixiJS.

## A PixiJS view and its sidecar

A view file `<name>.ts` has a default export with two functions:

- `create()` makes the display object of one component. The renderer calls it one time for each component.
- `update(display, props, viewport, tools)` sets each property of the object from the props, the viewport, and the tools. A view with fewer parameters also works. See "Images" and "The task of a component".

The sidecar of the view file is `<name>.view.json`:

```json
{
  "kind": "pixi",
  "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
  "props": { "color": "fld_9a1c2b3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d" }
}
```

The entry `props` is the prop map. It maps the name of each prop to the ID of a field. A name matches `^[A-Za-z][A-Za-z0-9]*$`. Two names can map to one field. The generator of `@thrashplay/wishem-renderer-react/view-types` writes the prop map of a new sidecar from the labels. To write it, run `pnpm --filter @thrashplay/wishem-workbench-app generate --model <model folder> --views <views folder>`.

`collectViews(sidecars, modules)` takes the results of `import.meta.glob` with `eager: true`. It ignores a sidecar of a different kind. It throws a `ViewCollectionError` that names the sidecar files when:

- a sidecar is not a JSON object with a `kind` and a `componentType` that are text;
- a sidecar of the kind `pixi` has no prop map (`wishem: the sidecar <sidecar> has no prop map. Run the generator to write it. No view is drawn.`);
- a sidecar of the kind `pixi` has an entry `props` that is not a map from names to field IDs;
- a sidecar of the kind `pixi` has no view file;
- the default export of a view file has no `create` function or no `update` function;
- two sidecars of the kind `pixi` name the same component type.

A file with the name `*.test.ts` is never a view file.

## Images

The fourth argument of `update` has two functions for images:

- `tools.assetComponent(asset, componentType)` gives the first enabled component of the type in the enabled asset, or no value.
- `tools.texture(hash)` gives the state of the texture of a content hash: `{ status: 'loading' }`, `{ status: 'ready', texture }`, or `{ status: 'failed' }`. A value that is not a hash gives `failed`, with no request and no error. A call after the `update` that got the tools throws.

```ts
update: (sprite, { image }, viewport, tools) => {
  const component = tools.assetComponent(image, IMAGE_TYPE)
  const state = tools.texture(component?.fields[IMAGE_BYTES_FIELD])
  if (state.status === 'loading') {
    sprite.visible = sprite.texture !== Texture.EMPTY
    return
  }
  sprite.visible = state.status === 'ready'
  sprite.texture = state.status === 'ready' ? state.texture : Texture.EMPTY
}
```

Rules for a view:

- Ask for the texture in each `update`. The renderer counts the hashes that the last `update` asked for.
- Keep the picture while the state is `loading`. The renderer keeps the old texture ready until the new one is ready.
- Never destroy a texture of the renderer. The renderer unloads a texture that no view uses, and a destroyed texture breaks the render.
- The state `failed` is final while the hash is in use, except for a hash that a limit refused (see Limits). The error goes to `onError` one time.

The renderer loads the bytes of each hash one time, from the URL that `bytesUrl` of the port gives (no credentials). It ends a load that takes more than 30 seconds. At the end of a load, it calls `update` again for each drawn component. It makes and removes no display object then.

Limits: a body of at most 32 MiB, a side of 1 to 4096 pixels, 4 loads at one time, 256 hashes, and 134217728 decoded pixels of the hashes in use. An image above a limit gets `failed`. A hash that a limit refused loads when a release gives room.

PixiJS draws no image of the type `image/svg+xml`: its state is `failed`, and the error says that PixiJS cannot draw an SVG image and that the React renderer can.

In a test, `stubPixiViewTools(images?, tasks?)` makes the tools. The default `assetComponent` gives no value, and the default `texture` gives `failed`.

## The task of a component

The fourth argument of `update` also has these members:

- `tools.task` is the `TaskView` of the component of the view: `status` (`idle`, `working`, `failed`, or `interrupted`), `event`, `error`, `progress`, `outOfDate`, and `cycle`. A component with no task, and a construct with no part `tasks`, give `IDLE_TASK` of `@thrashplay/wishem-core`.
- `tools.stopTask()` sends `tasks/stop` for the component of the view and gives the outcome: `{ ok: true, seq }` or `{ ok: false, reason, problems }`. The promise never rejects. With no port `input`, the reason is `not-permitted`.
- `tools.taskOf(component)` gives the `TaskView` of the component with that ID, or no value for an argument that is not a string.

`stopTask` and `taskOf` are valid also after the `update` that got the tools, so a pointer handler can call them. `taskOf` reads the part `tasks` at the call.

```ts
update: (button, _props, _viewport, tools) => {
  button.visible = tools.task.status === 'working'
  button.eventMode = 'static'
  button.removeAllListeners('pointertap')
  button.on('pointertap', () => void tools.stopTask())
}
```

In a test, the argument `tasks` of `stubPixiViewTools` gives `task` (default `IDLE_TASK`), `taskOf` (default: no value), and `outcome` of `stopTask` (default `{ ok: true, seq: 1 }`). The list `calls` of the stub holds one `{ kind: 'stopTask' }` for each call.

## The order and `enabled`

The renderer draws each enabled component of each entity in the part `store`. A component is enabled when it has `enabled: true` and its entity has `enabled: true`. The renderer makes no display object for any other component.

The order of the display objects in the root container is the order of the entities, and for one entity the order of its components. A later object is drawn over an earlier one. One entity can have two components of one type. Each gets its own display object, and its own props from its own fields through the prop map of the view of the type.

The key of a display object is `<component ID>:<component type ID>`. A component that moves to another entity keeps its object. A component that gets a new type gets a new object. When a component is disabled, the renderer removes and destroys its object. When the component is enabled again, the renderer makes a new object in the order of the components.

## The props

A view gets one prop for each name of the prop map of its sidecar, in the order of the map. The prop has the value of the field that the map names. A label never gives the name of a prop, so a new label does not change the props. A field that the map does not name gives no prop.

A prop has no value when the component omits the field. The prop of a `reference` field is the ID of the entity. The prop of a `reference-list` field is the list of IDs, in the order of the value. The renderer holds no entity, and draws each entity that a field names at the top level.

The prop of a `bytes` field is the string of the value (the content hash). The prop of an `asset` field is the string of the value (the ID of the asset). The prop of an `asset-list` field is the list of IDs of the assets, in the order of the value. The renderer keeps no display object for a component of an asset, also when the component type has a view. A view of a component that uses an asset reads the asset with `tools.assetComponent`. The prop of a `component` field is the string of the value (the ID of the component). The prop of an `image-list` field is the list of items as it is, in the order of the value.

A name whose field the component type does not have gives no value. The renderer writes one warning with `console.warn` for each such name. The renderer writes the warnings again only when they change. The line of a warning is:

```text
wishem: the sidecar <sidecar>: the prop "<name>" names the field <field ID>, which the component type <component type ID> does not have. The prop has no value.
```

The renderer sorts the warnings by sidecar, component type, name, and kind.

A view whose sidecar names a component type that has no definition draws nothing. The renderer writes one warning with `console.warn` for it. The line of the warning is:

```text
wishem: the sidecar <sidecar> names the component type <component type ID>, which no definition has. No view is drawn for it.
```

The renderer writes no warning when the joined state has no part `store`.

## The entity at a point

`entityAt(x, y)` gives `{ entity, component, componentType }`: the entity ID, the component ID, and the component type ID of the top visible display object that contains the point. The entity is the current entity of the component. It gives no value when no visible object contains the point, and after the stop.

## Errors of a view

When `create` or `update` throws, the renderer hides the display object (or makes none), gives the error to `onError`, and continues with the other views. The default `onError` writes the error to `console.error`. The next different part `store` or part `tasks` calls `update` again. Only a different part `store` calls a failed `create` again.

## The stop

`stop()` removes the listener from the port, and removes and destroys the root container and each display object of the renderer. A second call does nothing. After the stop, an event of the port changes nothing. The port stays open. A display object that the renderer did not make does not change, so two renderers can share one stage.

## Example

The code of `src/readme-example.test.ts` runs this example. The test gives the modules that `import.meta.glob` gives in a Vite application.

```ts
import { Container } from 'pixi.js'
import { createStore } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Model } from '@thrashplay/wishem-core'
import { collectViews, startRenderer } from '@thrashplay/wishem-renderer-pixi'

const CLEAR_COLOR = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const COLOR_FIELD = 'fld_9a1c2b3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d'

const model: Model = {
  definitions: [
    { id: CLEAR_COLOR, label: 'Clear color', fields: [{ id: COLOR_FIELD, label: 'Color', type: 'string' }] },
  ],
  entities: [
    {
      id: 'e_5b0e2c4a-9d13-4f7e-8a26-3c1d4e5f6a7b',
      enabled: true,
      components: [
        {
          id: 'c_3b6d1f4a-7c28-4e90-8a15-6d2e9f0b4c37',
          type: CLEAR_COLOR,
          enabled: true,
          fields: { [COLOR_FIELD]: '#1d4ed8' },
        },
      ],
    },
  ],
}

const hub = createHub({ subsystems: [createStore({ model })] })
hub.start()
const port = hub.attach({ id: 'screen', kind: 'output' })
const views = collectViews(
  import.meta.glob('./views/*.view.json', { eager: true }),
  import.meta.glob(['./views/*.ts', '!./views/*.test.ts'], { eager: true }),
)
const stage = new Container()
const renderer = startRenderer({ port, views, stage, viewport: { width: 640, height: 360 } })

renderer.entityAt(10, 10) // { entity: 'e_5b0e...', component: 'c_3b6d...', componentType: 'ct_...' }
renderer.stop()
port.close()
```
