# Design

## Context

- `Renderer` (`renderer-react/src/Renderer.tsx`) draws each enabled component that has a view, in the order of the entities, each in a wrapper with `display: contents`. A held entity draws only in the picture of its holder.
- Since #1635, the stage picture (`workbench-app/src/components/StageFrame.tsx`) is the containing block of each `absolute` element of a view. Its top left corner is the origin. `fit` counts an element past the right or bottom edge for the size of the picture, and scales the picture down.
- The page of a build (`product-build/src/page/index.html`, `ProductPage.tsx`) draws the `Renderer` in `#root-views` (`display: flex; flex-wrap: wrap`) inside `#game` (`position: relative`).
- `wishem new` writes the type `Image` from a text constant in `workbench-archive/src/launcher/new-project.ts`.
- A number field can be `smooth`. The motion store blends the value for the props of a view.

## Goals / Non-Goals

**Goals:**

- The renderer places the views of an entity at the `x`, `y` of its `Position` component.
- A new project has the type `Position`.

**Non-Goals:**

- A blend of a `smooth` `x` or `y` of a `Position` between two ticks. The box takes the value of the part `store`.
- A size of the page of a build that holds the placed views (see "Risks / Trade-offs").
- A `z-index` from the model, a drag, a camera, layers, a rotation (#484), the PixiJS page, and the Godot application.

## Decisions

### D1: The mark is a fixed type ID

The renderer finds the type by the ID `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159`. The fields are found by the IDs `fld_eb7270db-cc2c-4c2e-b20d-8343eaf13d88` (`x`) and `fld_1ed7b2ab-88ad-4ac3-a18c-296b7f42b0e5` (`y`). The labels do not matter.

Alternatives:

- The label `Position`: the issue rejects it. A rename of the type would stop the placement.
- A new key of the definition, for example `"role": "position"`: it changes the model schema, the validator of `core`, and each writer of a definition in the workbench, which must keep the key. A fixed ID needs no schema change, and `Image` already uses a fixed ID.

Cost of a later change: low. A renderer can also accept a later key next to the ID. A person who removes the type and makes a new type `Position` in the workbench gets a new random ID, and the entity draws in the flow.

No tool makes a component type with a fixed ID: `addComponentType` of the agent gives a new random ID. An older project (AC7) has no type `Position`. To get the type, the person copies the definition file of "Examples" into `product/model/definitions/`. The guide topic `model-contract` tells the agent: "Do not make a type `Position` with `addComponentType`. When the product has no type with the ID `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159`, tell the person to copy the definition file of the type `Position` into `product/model/definitions/`." `designer-guide.md` gives the text of that file and the step.

### D2: The constants and the read are in core

`core` exports the three IDs and `positionOf`. `renderer-react` uses `positionOf`. A later renderer (PixiJS) can use the same function. `positionOf` gives `undefined` when the model has no definition with `POSITION_TYPE_ID`, or the entity has no enabled component of that type. It uses the first enabled component of the type. A value that is not a finite number counts as 0.

### D3: The renderer wraps a placed entity in one box

In `Renderer`, for each top-level entity (not held, `path` empty) with a position, the renderer wraps the nodes of `draw(entity, [])` in one element:

```tsx
<div key={entity.id} data-wishem-position={entity.id} style={{ position: 'absolute', left: x, top: y }}>
  {nodes}
</div>
```

- An entity with no node (no view) gets no box.
- The box has no `z-index`. Boxes paint in the order of the elements, so the later entity of the list is on top. Positioned boxes paint above the views in the flow (CSS order). The guide topic says this.
- A held entity draws in the picture of its holder with no box, also with a `Position`.
- The `data-wishem-*` attributes of each component wrapper stay as they are.
- When a `Position` is added, removed, enabled, or disabled, the component wrappers change parent. React mounts the views of the entity again: the local state and the focus of a view are lost. The guide topic `view-api` says this.

### D4: The page of a build is the containing block

`product-build/src/page/index.html` adds `position: relative` to `#root-views`. The origin is the top left corner of `#root-views`. The stage needs no change: its picture is the containing block (#1635).

### D5: The template writes the type Position

`new-project.ts` adds `POSITION_TYPE_FILE` and the text `POSITION_TYPE` (two number fields, no `smooth`) and writes it next to `Image`. A test checks that the IDs of the text equal the constants of `core`.

## Interfaces

Package `@thrashplay/wishem-core` (`src/position.ts`, exported from `src/index.ts`):

```ts
export const POSITION_TYPE_ID = 'ct_5994c154-8574-4b2e-a8ce-732c5d4c3159'
export const POSITION_X_FIELD_ID = 'fld_eb7270db-cc2c-4c2e-b20d-8343eaf13d88'
export const POSITION_Y_FIELD_ID = 'fld_1ed7b2ab-88ad-4ac3-a18c-296b7f42b0e5'

export interface EntityPosition {
  readonly x: number
  readonly y: number
}

/** The position of the entity, or `undefined` when it has none. */
export const positionOf: (entity: Entity, definitions: readonly ComponentTypeDefinition[]) => EntityPosition | undefined
```

`renderer-react`: no new export. `Renderer` keeps its props.

## Examples

`product/model/definitions/ct_5994c154-8574-4b2e-a8ce-732c5d4c3159.json` of a new project:

```json
{
  "id": "ct_5994c154-8574-4b2e-a8ce-732c5d4c3159",
  "label": "Position",
  "fields": [
    { "id": "fld_eb7270db-cc2c-4c2e-b20d-8343eaf13d88", "label": "x", "type": "number" },
    { "id": "fld_1ed7b2ab-88ad-4ac3-a18c-296b7f42b0e5", "label": "y", "type": "number" }
  ]
}
```

The HTML of an entity with `Position` (200, 120) and `Coin` (shortened):

```html
<div data-wishem-position="e_1" style="position: absolute; left: 200px; top: 120px">
  <div
    data-wishem-entity="e_1"
    data-wishem-component="c_2"
    data-wishem-component-type="ct_coin"
    style="display: contents"
  >
    <div class="coin"></div>
  </div>
</div>
```

`wishem workbench` in a new project prints `wishem: product: 2 component types, 0 entities`.

## UI

No workbench component and no design token changes. The style guide does not change. The change places the views of the product in the stage picture and on the page of a build. Keyboard, focus, themes, and the narrow view are those of the stage and of the page.

## Package Impact

| Package                                | Published | Bump  | Why                                                    |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------ |
| `@thrashplay/wishem-core`              | private   | minor | `positionOf` and the ID constants                      |
| `@thrashplay/wishem-renderer-react`    | private   | minor | the placement                                          |
| `@thrashplay/wishem-agent`             | private   | patch | the guide topics `view-api` and `model-contract`       |
| `@thrashplay/wishem-workbench-archive` | private   | minor | `wishem new` writes the type `Position`                |
| `@thrashplay/wishem-product-build`     | private   | patch | the containing block of the page, a fixture, a UI test |
| `@thrashplay/wishem-workbench-app`     | private   | patch | a UI test of the stage                                 |

## Rules of the tests

- Only the agent that has the one UI test run runs a `test:ui` or Playwright command. Other agents report "not run: no UI slot".
- Each new UI test runs 5 times on the final code of its task. The report has the result line of each run.
- A UI test starts its servers on ports that the `test:ui` task selects. It uses no port of `docs/flow/ports.md` and no port from 4771 to 4773.
- Each wait has its own limit, at least 3 times the expected time. The sum of the limits of the longest test is less than `test.setTimeout`, and a comment gives the count of waits (as `stage-fit.guide.spec.ts:8`).
- Expected times: the first box moves within 2 s after Start (limit 10 s); a new value in the state file moves the box within 2 s (limit 10 s); the build and the start of the page server take less than 60 s (limit 180 s).
- `position.page.ui.test.ts` stops the server of the build in a `finally` and checks its exit with a limit (as `motion.page.ui.test.ts:58`).
- `position.guide.spec.ts` restores the files that it wrote in a `finally`, so `stage-fit.guide.spec.ts` on the same server starts from its own state.
- A placement test measures the offset of the box of a view from the origin element (the stage picture, or `#root-views`) with `getBoundingClientRect`, within 1 px, and divides by the scale factor on the stage.

## Risks / Trade-offs

- [A placed box gives no size to `#game` on the page of a build. The start cover and `#game` do not cover a placed view.] → The page shows the views with no clip, and the body scrolls. A size of the page is a follow-up when a person needs it.
- [A view with its own `position: absolute` in a placed box takes the box as its containing block, not the picture.] → The guide topic says this.
- [A type `Position` made again in the workbench has a new ID and does not place.] → The guide topic says this (D1).
