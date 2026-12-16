# Design

## Context

See proposal.md "Why". The facts on `main` that shape the approach:

- `Renderer` (`renderer-react/src/Renderer.tsx`) wraps the picture of each component in `<div data-wishem-entity data-wishem-component data-wishem-component-type style="display: contents">`. The spec `wishem/renderer-html/renderer`, "Each drawn element gives its entity", requires this mark. A held entity draws its own wrapper inside the picture of its holder. An entity with a `Position` has its wrappers in one `<div data-wishem-position>` box. The view guard is inside the wrapper, so the error box of a view is in the wrapper too.
- `StageFrame` (`workbench-app/src/components/StageFrame.tsx`) holds `section > box div > picture div`. The picture is `relative isolate` and gets `transform: scale()` from `fit` when it is larger than the room. A React `onMouseDown` on the frame runs the focus rule of #1643 (`takeFocus`). A `MutationObserver` on the frame subtree and a `ResizeObserver` call `fit` in the next animation frame.
- `RunTool` draws `StageFrame` with `Renderer` only when the stage link is up and the views are loaded.
- The selection lives in `ProductTool` (`selected`, and `source` `product` or `workbench`). It reports `["<source>:<id>"]` through `onSelection` to `Page` (`selection`). A go-to of the Problems panel reaches `ProductTool` through the prop `reveal` (`{ n, place, ... }`), and `ProductTool` selects the entity when `n` is new. `Page.goTo` closes an open component type panel through `closeGuard`.
- `Content` draws `LargerStageButton` (only when `wide`) above `RunTool`. `usePageLayout` keeps `PageLayout` in the local storage.
- A paused game takes the events of its views: `tests/stage-send.guide.spec.ts` pauses `play` and clicks the buttons of a view.

## Goals / Non-Goals

**Goals:**

- One selection gesture on the stage (Alt+click) that reaches no listener of a view.
- An outline of the selected entity that changes no layout and takes no press.
- The pick of the stage uses the selection seam that `reveal` uses.

**Non-Goals:**

- No change of `renderer-react`. The mark of D1 is on `main`.
- No plain-click selection while `play` is paused (D2).
- No selection of an entity of the workbench model from the stage: the stage draws only the product.
- No keyboard path on the stage. The entity list is the keyboard path to a selection.

## Decisions

### D1: The entity of a press

The entity of a press is `target.closest('[data-wishem-entity]')` when that element is inside the picture, and its attribute value. For a held entity, this is the innermost wrapper, so the held entity is picked. With no such element, the press has no entity.

Alternative: a new mark from the view guard (the issue proposed this). Rejected: the renderer mark exists, has a spec, and holds the same ID.

### D2: The gesture

Alt+click (`altKey`, button 0, a primary pointer) inside the picture is the only gesture. It works in each run state that shows a picture.

Alternative: a click with no key selects while `play` is paused (proposed in the issue). Rejected: a paused game takes the events of its views (the spec `wishem/workbench/stage`, "A view on the stage sends a custom event to the product construct", and `stage-send.guide.spec.ts`), and a person presses a button of a view and then `Step`. The question is in the report of the plan for the owner.

### D3: The press of the gesture reaches no view

`StageFrame` adds capture listeners on `window` for `pointerdown`, `mousedown`, `pointerup`, `mouseup`, `click`, and `dblclick` while it shows a picture and has `onPick`. A listener on `window` runs before the root listener of React and before each listener of a view element.

1. On `pointerdown`: when the target is a `Node` inside the picture, `event.button === 0`, `event.isPrimary`, and `event.altKey`: call `preventDefault()` and `stopImmediatePropagation()`, set the ref `swallow` to true, and call `onPick` with the entity of D1, when there is one. Else set `swallow` to false.
2. On `mousedown`, `pointerup`, `mouseup`, `click`, and `dblclick`: while `swallow` is true and the target is inside the picture, call `preventDefault()` and `stopImmediatePropagation()`. A `click` ends the press: after it, set `swallow` to false. A `dblclick` with `altKey` inside the picture is always stopped.

`preventDefault()` on `pointerdown` and `mousedown` stops the move of the focus and a text selection. Because `mousedown` does not reach the frame, `takeFocus` of #1643 does not run. A view that uses a capture handler of React (`onClickCapture`) is also stopped, because the window listener runs first. `onPick` is read through a ref, so a new function does not add the listeners again.

### D4: The outline layer

The box `div` gets `relative`. After the picture, in the box, `StageFrame` draws `<div data-stage-outline aria-hidden="true" class="pointer-events-none absolute inset-0">` with one `<div data-outline-ring>` for each rectangle, at `left`, `top`, `width`, `height` in pixels of the box. The ring class: `absolute rounded-[2px] outline-2 outline-accent-text outline-offset-2 shadow-[0_0_0_2px_var(--ground)]`. The shadow fills the gap between the box and the line with `ground`, so the ring shows on each color of a picture.

- The rectangles: for each `picture.querySelectorAll('[data-wishem-entity="<CSS.escape(id)>"]')`, `range.selectNodeContents(wrapper)` and `range.getBoundingClientRect()`, minus the `getBoundingClientRect()` of the box. A wrapper is `display: contents`, so the range gives the union of the boxes of its children. A rectangle with width 0 and height 0 gets no ring. The transform of the picture is in the rectangles, so a scaled picture needs no other math.
- The loop: while `outline` has a value and the frame shows a picture, a `requestAnimationFrame` loop reads the rectangles at each frame. It sets the state only when a value differs by 0.5 pixel or more, or the count changes. The cleanup cancels the frame. With no `outline`, the layer has no ring and the loop does not run.
- The layer is outside the picture, so `fit` does not measure it, and a CSS `outline` and a `box-shadow` give no scroll overflow. The `MutationObserver` callback of `StageFrame` returns with no `later()` when each record has its target inside the layer, so a move of a ring does not start `fit`.
- The frame paints the layer above the picture, because the picture is `isolate` and the layer comes later in the box.

### D5: The selection from the stage

- `RunTool` gets `outline?: Id` and `onPick?: (entity: Id) => void`, and gives them to the `StageFrame` that draws the `Renderer`.
- `Page` keeps `pick: { n: number; entity: Id } | undefined` and a counter ref. `onPick(entity)` does nothing when `product` holds no entity with that ID. Else `show` sets `open` to undefined, selects the tab `Game` (`onTab(GAME_TAB)`), and sets `pick` with the next `n`. When a component type panel is open and `closeGuard.current` is set, `onPick` calls `closeGuard.current(show)`, as `goTo` does. Else it calls `show()`. `show` calls `setOpen` directly (not `onOpen`), so no focus moves.
- `ProductTool` gets `pick?: { n: number; entity: Id }`. When `pick.n` differs from the last `n` that it read: `setSource('product')`, `setCreated(undefined)`, `setMark(undefined)`, `setSelected({ kind: 'entity', id: pick.entity })`, and keep the ID in a ref. A layout effect then calls `scrollIntoView({ block: 'nearest' })` on `[data-entity-row="<id>"]` in the wrapper, and moves no focus. This is the pattern of `reveal`.
- `Page` gives `RunTool` the outline: the ID of `selection[0]` when it starts with `product:` and `layout.hideOutline` is false, else no value.

### D6: The setting and the stage controls

- `PageLayout` gets `hideOutline: boolean`, default `false`, read with `flag`. A record with no field gives `false`, so the outline is on.
- A new component `StageControls` (`src/components/StageControls.tsx`) draws one row `flex flex-wrap items-center gap-2`: `LargerStageButton` when it gets `larger`, the catalog `ToggleButton` `Selection outline` (`pressed` is the outline state), and `<p class="text-small text-fg-muted">Alt+click selects an entity.</p>`. `Content` draws it in the place of `LargerStageButton`, in each layout.

## Interfaces

All in `@thrashplay/wishem-workbench-app` (private). No public package interface changes.

```ts
// src/components/StageFrame.tsx
export interface StageFrameProps {
  // ...the props of main
  /** Gets the entity ID of each Alt+click on a view of the picture. */
  onPick?: (entity: string) => void
  /** The entity ID to outline. No value: no outline. */
  outline?: string
}

// src/tools/RunTool.tsx
export interface RunToolProps {
  // ...the props of main
  outline?: Id
  onPick?: (entity: Id) => void
}

// src/tools/ProductTool.tsx
export interface ProductToolProps {
  // ...the props of main
  /** The last pick of the stage. A new `n` selects `entity` of the product. */
  pick?: { n: number; entity: Id }
}

// src/layout-store.ts
export interface PageLayout {
  // ...the fields of main
  hideOutline: boolean
}

// src/components/StageControls.tsx
export interface StageControlsProps {
  /** With a value, the button `Larger stage`. */
  larger?: { pressed: boolean; onPress: (pressed: boolean) => void }
  outline: boolean
  onOutline: (shown: boolean) => void
}
```

The callers: `Page` supplies `pick` (to `ProductTool` through `Below`), and `outline` and `onPick` (to `RunTool` through `Content`). `Content` supplies the props of `StageControls` from `layout` and `onLayout`.

```mermaid
sequenceDiagram
  participant P as Person
  participant W as window capture listener (StageFrame)
  participant G as Page
  participant T as ProductTool
  participant R as RunTool / StageFrame
  P->>W: Alt + press on the coin
  W->>W: preventDefault, stopImmediatePropagation (no view listener)
  W->>G: onPick("e_coin") through RunTool
  alt the product model has no e_coin
    G-->>G: nothing
  else a type panel is open
    G->>G: closeGuard(show)
  end
  G->>T: pick { n, entity }
  T->>T: source product, selected e_coin, scroll the row
  T->>G: onSelection(["product:e_coin"])
  G->>R: outline "e_coin" (when the toggle is on)
  R->>R: rings in the outline layer, each frame
```

## UI

The issue fixes the gesture and the outline. The planner chose the look alone (autonomous flow, no brainstorm with the owner). The ring uses `accent-text`: the brand gives the accent to focus and selection (`docs/brand.md`, Moonlight), and `accent-text` has the contrast on a light ground. The gap in `ground` keeps the ring visible on a dark picture. No new token and no new catalog component: `StageControls` is a row of the workbench made of `LargerStageButton`, `ToggleButton`, and text.

```
Run area (wide)
┌──────────────────────────────────────────────────────────────┐
│ [Larger stage] [✓ Selection outline]  Alt+click selects an entity. │
│ Running  ▸ Stop  Pause …                          (run bar)   │
│ ┌ Stage ───────────────────────────────────────────────────┐ │
│ │ ╔═════════╗                                              │ │
│ │ ║ Jump    ║  <- ring: player view 1                      │ │
│ │ ╚═════════╝                                              │ │
│ │ ╔═════════╗                                              │ │
│ │ ║ Player  ║  <- ring: player view 2 (Badge)              │ │
│ │ ╚═════════╝                  ●  <- coin, no ring         │ │
│ └──────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
Narrow (< 1200 px): [✓ Selection outline]  Alt+click selects an entity.   (wraps)
```

- States: the toggle pressed and not pressed (the specimens "Stage controls" and "Stage controls, outline off"), the focus ring and disabled are in the specimen "Toggle button" of the catalog. The stage with rings ("Stage, the outline of a selected entity": two rings for one entity, a third view with no ring) and the rings in a scaled picture ("Stage, the outline in a scaled picture"), in light and dark. The stage with no picture shows no ring (the zero state draws no layer). No loading state: the outline follows the drawn picture.
- Keyboard and focus: Tab reaches `Larger stage`, then `Selection outline`, then the run bar. Enter and Space press the toggle. The hint is text, not a stop. Alt+click moves no focus. The rings are `aria-hidden`.
- Narrow viewport: the row wraps; `Larger stage` is not drawn below 1200 pixels, as on `main`.

## Package Impact

| Package                              | Published | Bump  | Why                                                                   |
| ------------------------------------ | --------- | ----- | --------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app`   | private   | minor | Alt+click selection, the outline, the toggle, the setting.            |
| `@thrashplay/wishem`                 | private   | patch | Depends on `workbench-app`; the installed workbench gets the feature. |
| `@thrashplay/wishem-three-renderers` | private   | patch | Depends on `workbench-app`.                                           |
| `@thrashplay/wishem-docs-check`      | private   | patch | Depends on `workbench-app`.                                           |

No breaking change. One changeset for each task (see tasks.md), and the gate names each dependent that `check-change.mjs` lists.

## Tests and fixtures

- Unit tests (jsdom, vitest) in `StageFrame.test.tsx`: D3 with `fireEvent` (`pointerDown` with `altKey`, `button: 0`, `isPrimary: true`, then `mouseDown`, `pointerUp`, `mouseUp`, `click`): a spy listener on a view element and a React `onClick` and `onClickCapture` of a view get nothing; `onPick` gets the ID; a held wrapper gives the held ID; a press with no `altKey` reaches the view and calls no `onPick`; a free place calls no `onPick`; the focus stays; with no `onPick`, Alt reaches the view. jsdom has no `PointerEvent` constructor in some versions and no layout: give `isPrimary` through the event init of a `MouseEvent` subclass, and stub `Range.prototype.getBoundingClientRect` and the box `getBoundingClientRect` for D4. D4: two wrappers of one ID give two rings with the stubbed rectangles; a change of a stub moves a ring in the next frame (fake `requestAnimationFrame`); no `outline` gives no ring; a ring change calls no `fit` (spy on the `scrollWidth` read or on `requestAnimationFrame` count).
- Unit tests of `ProductTool` (`pick` selects, sets the source `product`, scrolls the row, keeps the focus), `Page` (the tab `Game`, the close guard path, an unknown ID, the outline prop from `selection` and `hideOutline`), `layout-store` (`hideOutline` default and type), `StageControls`.
- The fixture `tests/fixtures/stage-select/`: `model/definitions/` with `Player` (number `jumps`), `Badge` (string `text`), `Coin` (number `value`), and `Position` (the IDs `POSITION_TYPE_ID`, `POSITION_X_FIELD_ID`, and `POSITION_Y_FIELD_ID` of `@thrashplay/wishem-core`, numbers `x` and `y`); `model/state.json` with the entity Player (`Player`, `Badge`) and the entity Coin (`Coin`, `Position` at 200, 120); `scripts/Player.ts` with its sidecar and generated file (the handler `jump` adds 1 to `jumps`); `views/Player.tsx` (text `Jumps <n>` and the button `Jump` that calls `wishem.send('jump')`), `views/Badge.tsx` (the text), `views/Coin.tsx` (a 40 by 40 pixel `div` with `data-coin`), with their sidecars. Copy the pattern of the fixture `input-map` of `sample-product`.
- The e2e mode `--stage-select` in `scripts/e2e-server.ts`: the server of `--stage-keys` with its own folders `.e2e-stage-select-{model,product,scripts,views}-<id>/`, the fixture as the product, model, scripts, and views. `tests/e2e-urls.ts` and `playwright.config.ts` get the project `stage-select`.
- `tests/stage-select.guide.spec.ts` (serial): the steps of "The test guide" 1 to 7. AC 2 with no fixed wait: after Alt+click on `Jump`, a click with no key on `Jump` must give `Jumps 1`, not `Jumps 2`, because the inputs of `play` keep their order. AC 7: the box of the coin and the size of the picture (within 0.5 pixel) are the same with the toggle on and off. Each wait has its own limit of 10 s, the sum of the limits is under the test timeout, and the expected time of each wait is under 2 s.

## The test guide

Add the section "Select an entity on the stage" to `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, before "What the milestone did not build", with "### The selection as a program" (`pnpm --dir nodejs/wishem/workbench-app run test:ui --project=stage-select`). These are the results after this change (no run on `main` is possible).

Start the server with `pnpm --dir nodejs/wishem/workbench-app exec node scripts/e2e-server.ts --stage-select --port 4799` (a free port) and open `http://127.0.0.1:4799/`.

1. Press Run. Hold Alt and click the coin. Result: the entity list marks `Coin, Position` (`aria-current`), the inspector shows the coin, and the stage shows one ring around the coin.
2. Click the wish box. Hold Alt and click the button `Jump`. Result: the entity list marks `Player, Badge`, the text stays `Jumps 0`, and the wish box keeps the focus. Click `Jump` with no key. Result: `Jumps 1`, and `Player, Badge` stays marked.
3. Result of step 2: the stage shows two rings, one around the view `Player` and one around the view `Badge`, and no ring around the coin.
4. Select `Coin, Position` in the entity list. Result: one ring around the coin. In the inspector, set `x` of `Position` to 260. Result: the coin and its ring move to the right.
5. Press `Selection outline`. Result: the button is not pressed, and the stage shows no ring. The coin is at the same place, and the picture has the same size. Hold Alt and click the player. Result: the entity list marks `Player, Badge`, and no ring shows. Reload the page. Result: `Selection outline` is not pressed. Press it again. Result: after a selection, the rings show.
6. Press Pause. Hold Alt and click the coin. Result: the coin is selected. Click `Jump` with no key. Result: `Jumps 2`, and the selection does not change.
7. Select the tab `Packages`. Hold Alt and click the coin. Result: the tab `Game` shows, with the coin in the inspector. Hold Alt and click a free place of the stage. Result: the coin stays selected.

Stop the server with Ctrl+C.

## Open work in the same files

- The open change 2140-sound-output edits `src/tools/RunTool.tsx`, `scripts/e2e-server.ts`, and `playwright.config.ts`. The open change 2147-agent-helper-files edits `src/Page.tsx`. Other open changes edit `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, and `manual-game-creation-r1.md`. Merge `main` before Task 2 and before Task 3, and report each conflict.
- The open change 1917-filter-entity-asset-lists: a filter of the entity list can hide the row of a picked entity. The inspector still shows it. This change does not clear the filter.
- #1673 (Bug, the stage message of a product with no view): no effect. The message state draws no outline layer and no listener.

## Risks / Trade-offs

- [A window manager of Linux can take Alt+drag to move a window] → Alt+click with no drag reaches the page on the default desktops; the test guide uses a click. The entity list stays the second path.
- [A view element that a portal puts outside the picture] → it is outside the stage (see "The limits of the closed area"); it gets no pick and no ring.
- [A ring reads layout at each frame while an entity is selected] → one query and one range for each view of one entity; the loop stops with no selection or with the outline off.
- [A child of a wrapper with an absolute descendant that is outside its own box] → the range gives the boxes of the children of the wrapper only; the ring is around those boxes.
- [An Alt press that ends outside the picture] → the press sends no `click`, and the next `pointerdown` resets `swallow`.
