# The renderers

A renderer draws the joined state of a construct. Wishem has three renderers: React, PixiJS, and Godot. Each renderer has its own kind of view. This topic gives what each renderer draws and how its views look.

## What all renderers do

- A renderer reads the state through a port. It draws one view for each enabled component whose component type has a view of its kind.
- A renderer draws nothing for a disabled component and nothing for a component of a disabled entity.
- The order is the order of the entities, and for one entity the order of its components. A later view is drawn over an earlier one.
- Each view has a sidecar `<name>.view.json` with the entry `kind` and a prop map. See the topic `sidecars`.
- A view gets one prop for each name of the prop map. A renderer draws no asset. The prop of an `asset` field is the ID, and the prop of a `bytes` field is the hash.
- No single interface hides the renderers. A view of one kind does not run in a renderer of another kind.

## The kinds

| Kind    | The view file | The default export                                                | What a view gets                        |
| ------- | ------------- | ----------------------------------------------------------------- | --------------------------------------- |
| `react` | `<name>.tsx`  | A React component.                                                | The props and the prop `wishem`.        |
| `pixi`  | `<name>.ts`   | An object with `create()` and `update(display, props, viewport)`. | The props and the size of the viewport. |
| `godot` | `<name>.gd`   | A script that extends `RefCounted`, with `create` and `update`.   | The props and the size of the viewport. |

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

A PixiJS view has two functions. `create()` makes the display object of one component. The renderer calls it one time for each component. `update(display, props, viewport)` sets the display object from the props and the viewport only.

```text
export default {
  create: () => new Graphics(),
  update: (display, props, viewport) => { /* set the properties of display */ },
}
```

The prop of a `reference` field is the ID of the entity. The renderer draws each entity that a field names at the top level. A view that throws is hidden, and the error goes to `onError`. The renderer sends no input.

## Godot

A Godot view is a GDScript file that extends `RefCounted`. It has `create() -> Node` and `update(node, props, viewport)`. The renderer calls `create` one time for each component and `update` at each update.

```text
extends RefCounted

func create() -> Node:
	return ColorRect.new()

func update(node: Node, props: Dictionary, viewport: Vector2) -> void:
	node.color = Color(props.get("color", "#ff00ff"))
```

The prop of a `reference` field is the ID of the entity. A `reference-list` field gives an `Array` of IDs. The Godot renderer runs in its own process and connects through the link. It sends no input.

## What to say to the designer

Say which renderer draws a view. When a change needs a view of a kind that the product does not have, say so, and ask which renderer the designer wants.
