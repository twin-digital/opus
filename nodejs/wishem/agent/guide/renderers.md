# The renderers

A renderer draws the joined state of a construct. Wishem has three renderers: React, PixiJS, and Godot. Each renderer has its own kind of view. This topic gives what each renderer draws and how its views look.

## What all renderers do

- A renderer reads the state through a port. It draws one view for each enabled component whose component type has a view of its kind.
- A renderer draws nothing for a disabled component and nothing for a component of a disabled entity.
- The order is the order of the entities, and for one entity the order of its components. A later view is drawn over an earlier one.
- Each view has a sidecar `<name>.view.json` with the entry `kind` and a prop map. See the topic `sidecars`.
- A view gets one prop for each name of the prop map. The prop of an `asset` field is the ID, and the prop of a `bytes` field is the hash. A view that draws an image reads the asset with the tools of its renderer.
- No single interface hides the renderers. A view of one kind does not run in a renderer of another kind.

## The kinds

| Kind    | The view file | The default export                                                       | What a view gets                                                                                        |
| ------- | ------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `react` | `<name>.tsx`  | A React component.                                                       | The props and the prop `wishem`.                                                                        |
| `pixi`  | `<name>.ts`   | An object with `create()` and `update(display, props, viewport, tools)`. | The props, the size of the viewport, and the tools, with `task`, `stopTask()`, and `taskOf(component)`. |
| `godot` | `<name>.gd`   | A script that extends `RefCounted`, with `create` and `update`.          | The props and the size of the viewport.                                                                 |

## React

A React view is a React component. The renderer draws a nested entity inside the view of its holder: the prop of a `reference` field is a picture. A view sends changes with the prop `wishem`. See the topic `view-api`.

```tsx
import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  color: string | undefined
  wishem: ViewTools
}

const ClearColor = ({ color }: Props) =>
  color === undefined ? null : (
    <div role='img' aria-label={`Color ${color}`} style={{ width: 320, height: 180, backgroundColor: color }} />
  )

export default ClearColor
```

## PixiJS

A PixiJS view has two functions. `create()` makes the display object of one component. The renderer calls it one time for each component. `update(display, props, viewport, tools)` sets the display object from the props, the viewport, and the tools. A view with three parameters also works.

```text
export default {
  create: () => new Graphics(),
  update: (display, props, viewport, tools) => { /* set the properties of display */ },
}
```

### Images in a PixiJS view

`tools.assetComponent(asset, componentType)` gives the first enabled component of the type in the enabled asset. `tools.texture(hash)` gives the state of a texture: `loading`, `ready` with the PixiJS texture, or `failed`. A value that is not a hash gives `failed`. A call after the `update` ends throws.

```text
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

- Ask for the texture in each `update`. The renderer frees a texture that the last `update` did not ask for.
- Keep the picture while the state is `loading`.
- Never destroy a texture of the renderer.
- An image has at most 32 MiB and a side of 1 to 4096 pixels. A renderer has at most 256 hashes, 4 loads at one time, and 134217728 decoded pixels in use. An image above a limit has the state `failed`. A hash that a limit refused loads when a release gives room.
- PixiJS draws no image of the type `image/svg+xml`. The state is `failed`. The React renderer draws it.

### The task of a component in a PixiJS view

- `tools.task` is the status of the task of the component of the view: `status` (`idle`, `working`, `failed`, or `interrupted`), `event`, `error`, `progress`, `outOfDate`, and `cycle`. A component with no task gives `IDLE_TASK`.
- `tools.stopTask()` stops the task of the component of the view. It gives `{ ok: true, seq }` or `{ ok: false, reason, problems }`, and it never rejects. A page that gives the renderer no input port gives `not-permitted`.
- `tools.taskOf(component)` gives the status of the task of a different component, or no value for an argument that is not a string.

`stopTask` and `taskOf` also work after the `update` ends, so a pointer handler can call them. The renderer calls `update` again when the status of a task changes.

The prop of a `reference` field is the ID of the entity. The renderer draws each entity that a field names at the top level. A view that throws is hidden, and the error goes to `onError`. The renderer sends only the stop of `tools.stopTask()`.

## Godot

A Godot view is a GDScript file that extends `RefCounted`. It has `create() -> Node` and `update(node, props, viewport)`. The renderer calls `create` one time for each component and `update` at each update.

```text
extends RefCounted

func create() -> Node:
	return ColorRect.new()

func update(node: Node, props: Dictionary, viewport: Vector2) -> void:
	node.color = Color(props.get("color", "#ff00ff"))
```

The prop of a `reference` field is the ID of the entity. A `reference-list` field gives an `Array` of IDs. The prop of an `asset-list` field is the list of IDs of the assets, in the order of the value. The Godot renderer runs in its own process and connects through the link. It sends no input. A Godot view gets no status of a task.

## What to say to the designer

Say which renderer draws a view. When a change needs a view of a kind that the product does not have, say so, and ask which renderer the designer wants.
