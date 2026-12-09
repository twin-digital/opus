# Design

## Context

See proposal.md "Why". The facts that shape the approach:

- `StageFrame` (`workbench-app/src/components/StageFrame.tsx`) is a `<section aria-label='Stage'>`. It has two modes. With `takesKeys` (the product has an input map, #1572), the frame has `tabIndex` `0`, the class `KEYS_CLASS` (the focus look on `st-focus:`), and the player input subsystem of `RunTool` listens on it. With no `takesKeys`, the frame gets `tabIndex` `0` only when `needsStop` is true (the picture overflows and holds no `FOCUSABLE` element), and has no focus look.
- In the mode with no input map, a click on a free place of the picture moves the focus to `body`, because the frame and the picture are not focusable. The listener of a view (for example `onKeyDown` on a button) then gets no key.
- `RunTool` gives `takesKeys={inputMaps.maps.length > 0}` and `frameRef`. `usePlayerInput` reads keys only on the frame and only with a map.
- The variants `st-focus` and `st-focus-within` of `ui/src/styles/theme.css` also match the force values `focus` and `focus-within` of the style guide (`Forced`).
- The e2e mode `--input-map` of `scripts/e2e-server.ts` copies the fixture `input-map` of `sample-product` (type `Runner`, event `player-input`, handler `time/advance` that moves `x` by `moveX * 70 * ms / 1000`) with no `Runner.input.json`. Each e2e server gets its own port from `playwright.config.ts`.

## Goals / Non-Goals

**Goals:**

- One rule in `StageFrame` for the mode with no input map: a click on a free place gives the focus to an element of the picture, or else to the frame.
- The focus look in each mode, for the focus on the frame and in the picture.

**Non-Goals:**

- No change of the mode with an input map, other than the focus look for the focus in the picture (D3).
- No new prop of `StageFrame` and no change of `RunTool` code.
- No key rule of the stage in the mode with no input map: the stage calls no `preventDefault` on a key.

## Decisions

### D1: The click rule

`StageFrame` handles `mousedown` on the frame (a React `onMouseDown`) only when `takesKeys` is false and the frame shows a picture (no `message`).

1. Let `target` be the event target. When `event.defaultPrevented` is true, or `target.closest(FOCUSABLE)` is an element inside the frame, do nothing. The control and a view that handles its own `mousedown` keep their behavior.
2. Else call `event.preventDefault()`. This stops the move of the focus to `body` and keeps the focus where step 3 puts it.
3. Find the element to focus:
   - `last`: the element that the record of D2 holds, when it is still connected, is inside the picture, and still matches `FOCUSABLE`.
   - else the first element of `picture.querySelectorAll(FOCUSABLE)`.
   - else the frame itself, and set the state `keyless` to true (D4).
4. Call `element.focus({ preventScroll: true })`.

The click event itself is not changed: a view still gets `click`, `pointerdown`, `offsetX`, and `offsetY`. A click that a view handles on a `div` (not a control) also moves the focus.

Alternative: a `click` handler that moves the focus after the default blur. Rejected: the focus goes to `body` first, and a `blur` or `focusout` handler of the view runs with no need. `mousedown` with `preventDefault` also stops a text selection by a drag in the picture. That loss is accepted (a game picture has no text to select).

Alternative: make the frame focusable and forward the keys to the view. Rejected: the issue asks for no key rule of the stage, and the view listens on its own element.

### D2: The record of the last focus

A `focusin` listener on the frame (in the effect that already observes the frame) keeps the event target in a ref when the target is not the frame and is inside the picture. A `focusin` on the frame itself does not change the record. The record is a plain `useRef<HTMLElement | null>`. D1 step 3 checks it at each use, so a view that draws its element again falls back to the first element.

### D3: The focus look in each mode

`KEYS_CLASS` gets the same three rules for `st-focus-within:` as for `st-focus:`. The frame has `KEYS_CLASS` in each mode (with a picture or with a message). The border and the inset shadow keep the size of the frame (spec "Taking keys"). The specimen "Stage, taking keys" keeps `Forced state='focus'` and its baseline.

### D4: `tabIndex` and the note

- `takesKeys` or `stop` (from `needsStop`): `tabIndex` `0`, as before.
- No `takesKeys`, no `stop`, and the picture holds no `FOCUSABLE` element (a new state `bare`, set in `update` next to `setStop`): `tabIndex` `-1`. The frame can then take the focus from a click, and Tab does not stop on it.
- Else: no `tabIndex`.

The state `keyless` is set by D1 step 3. `update` sets it to false when `bare` becomes false. While `keyless` is true and `takesKeys` is false, the frame adds the note `KEYLESS_NOTE` after the notes that it gets:

```ts
export const KEYLESS_NOTE = 'No part of the game takes the keys. An input map gives the keys to the game.'
```

The frame unmounts when the stage shows a message, so `keyless` starts false at the next picture. `fit` already counts the notes in the free room, so the picture scales with the note.

## UI

The look reuses the focus look of #1572 and the notes element of the frame. No new token and no new component. The issue fixes the look ("the focus look of #1572"), so no options were brainstormed.

```
┌ Stage ───────────────────────────────────────────────┐  <- border maker-text + inset 1 px (focus in frame or picture)
│ x 0.0 · move 0,0 · sword false · swings 0  [ Move ]  │
│                                                      │
│ No part of the game takes the keys. An input map     │  <- KEYLESS_NOTE, text-ui fg-muted (product B only)
│ gives the keys to the game.                          │
└──────────────────────────────────────────────────────┘
```

States: focus on the frame, focus in the picture, no focus, the note; each in light and dark. New specimens in `style-guide/sections/components/RunControls.tsx`:

- "Stage, the game has the keys": `StageFrame` with a picture that holds a button, in `Forced state='focus-within'`.
- "Stage, no part of the game takes the keys": `StageFrame` with `notes={[KEYLESS_NOTE]}` and a picture with no control, in `Forced state='focus'`.

Narrow viewport: no change; the note wraps. Keyboard and focus: Tab reaches the first control of the picture and leaves the stage after the last one, as before. A frame with `tabIndex` `-1` is not a Tab stop. Run does not move the focus.

## Package Impact

| Package                              | Published | Bump  | Why                                                                               |
| ------------------------------------ | --------- | ----- | --------------------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app`   | private   | minor | The stage gives the keys to the game at a click with no input map.                |
| `@thrashplay/wishem`                 | published | patch | It holds the workbench app (a dependency).                                        |
| `@thrashplay/wishem-three-renderers` | private   | none  | A dev dependency for its tests; no behavior change. Its tests run in the check.   |
| `@thrashplay/wishem-docs-check`      | private   | none  | A dev dependency for its checks; no behavior change. Its checks run in the check. |

Run `node nodejs/wishem/docs/flow-scripts/check-change.mjs` to confirm the dependents before each changeset.

## Tests and fixtures

- Unit (`StageFrame.test.tsx`, jsdom): D1 each step (a click on a free place with a button in the picture; the last element; the last element removed; a click on a button and on a text box keeps their behavior and `preventDefault` is not called; no picture element gives the frame the focus and the note; `takesKeys` true adds no `mousedown` rule); D4 each `tabIndex` case; D3 the classes for `st-focus-within:`. jsdom has no layout: give `needsStop` cases the existing helper of the test.
- `RunTool.test.tsx`: the existing tests that assert no `tabindex` with no map change to the D4 rule. Report each test that changes, with the reason.
- Fixture `workbench-app/tests/fixtures/stage-keys/`: `RunnerA.tsx` (product A: the `Runner` view with a button `Move` whose `onKeyDown` sends `player-input` with `moveX` `1` on ArrowRight, `-1` on ArrowLeft, and `0` at `keyup`, and calls `preventDefault` for the four arrow keys; a click on the button sends `player-input` with `moveX` `0`, `moveY` `0`, and `sword` set to the opposite of the prop `sword`, so the first click makes `swings` `1`) and `RunnerB.tsx` (product B: the `Runner` view with only text). The two views are the two products of the issue: the product is the fixture `input-map` with no input map and one of the two views.
- e2e mode `--stage-keys`: the mode `--input-map` with its own folders `.e2e-stage-keys-{model,product,scripts,views}-<id>/`, and `views/Runner.tsx` replaced by `RunnerA.tsx`. Add `stage-keys` to `E2E_SERVERS`, to the servers and the projects of `playwright.config.ts`, and to the usage comment of `e2e-server.ts`.
- `tests/stage-keys.guide.spec.ts`: AC 1 to 5, 7, and 8, and axe on the stage of product B with the note. Product B: write `RunnerB.tsx` over `Runner.tsx` of the views folder, wait for the stage to follow the file, and restore `RunnerA.tsx` at the end. Each wait has its own limit of 10 seconds. AC 8: scroll the page so that it can scroll, press ArrowDown, and assert that `window.scrollY` and the `scrollTop` of the stage do not change.
- AC 6: `tests/input-map.guide.spec.ts` and the input map tests of `RunTool.test.tsx` run with no change.

## The test guide

Add the section "The stage takes the keys with no input map" to `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, before "What the milestone did not build":

1. Start the e2e server `--stage-keys` (a free port), press Run, click a free place of the stage, and press ArrowRight. The text `x` grows. The stage shows the focus look.
2. Click the wish box. The focus look leaves. Click a free place of the stage. The button `Move` has the focus again.
3. Click the button `Move`. The game gets the event of the click.
4. Press Tab from the run bar until the button `Move` has the focus, and press Tab again. The focus leaves the stage.
5. Write `RunnerB.tsx` over `Runner.tsx` of the views folder, and click the stage. The stage frame has the focus, and the note shows. Restore the view.
6. Run the sample product of the e2e server `--input-map` after its step with an input map. The behavior of #1572 stays.

## Open work in the same files

The open changes 1636, 1638, 1639, 1640, 1641, and 1649 edit `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, and `manual-game-creation-r1.md`. 1573 and 713 edit `playwright.config.ts`. Merge `main` before Task 2, and report each conflict.

## Risks / Trade-offs

- [`preventDefault` on `mousedown` stops a text selection and the native drag in the picture] → Accepted for a game picture; a control keeps its default (D1 step 1).
- [A view that moves the focus in its own `mousedown` handler] → The view handler runs first (it is on a child). When it calls `preventDefault`, D1 does nothing (step 1).
- [The note changes the height of the stage at the first click on product B] → One change; `fit` scales the picture again.
