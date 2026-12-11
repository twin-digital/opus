# Design

## Context

- `RunTool` (`workbench-app/src/tools/RunTool.tsx`) holds the run state (`runState`), the guard `onControl` (it does nothing while a control is `busy` or when `state.enabled` does not have the control), and gives `RunBar` the props `state`, `busy`, and `onControl`. `Page` mounts `RunTool` only when the page reads the part `constructs`.
- `RunBar` (`src/components/RunBar.tsx`) shows four buttons: `Run` or `Stop` in the first place, `Pause` or `Resume` in the second place, `Step`, and `Step back`. Its `onKeyDown` moves the focus with the arrow keys, Home, and End, and returns at once for a key with Ctrl, Alt, or Meta.
- `usePlayerInput` (`renderer-react/src/player-input.ts`) listens on the stage frame. It ignores a key whose `defaultPrevented` is true, a key in a text box, and a key with Ctrl or Meta (`isShortcut`). So a run key does not change the held keys of an input map.
- The workbench has no code editor apart from text boxes: the code of a script is in a `textarea`.
- `@thrashplay/wishem-ui` has no tooltip component. `Button` passes each native attribute, `title` and `aria-keyshortcuts` too, to its `button` element.

## Goals / Non-Goals

Goals: the keys of the issue press the run controls at each place of the page, with no print dialog, and each button names its key.

Non-Goals:

- Keys that the person can change.
- Run keys on the page of a build (`ProductPage`).
- A tooltip component in `@thrashplay/wishem-ui`.
- Meta+P on macOS. The issue names Ctrl+P. Meta+P keeps the print dialog of the browser.

## Decisions

### D1: The key table

`runKeyOf(event, status)` returns the control of a key, or `undefined`. It reads `event.key`, so the letter P follows the keyboard layout, as the print key of the browser does.

| Key        | `ctrlKey` | `shiftKey` | Control                                                                            |
| ---------- | --------- | ---------- | ---------------------------------------------------------------------------------- |
| `p` or `P` | true      | false      | `run` when `status` is `Stopped` or `Failed`; `resume` when `Paused`; else `pause` |
| `p` or `P` | true      | true       | `stop`                                                                             |
| `F10`      | false     | false      | `step`                                                                             |
| `F10`      | true      | false      | `back`                                                                             |

Each other key, a key with `altKey` or `metaKey`, and a key with `isComposing` give `undefined`. This rule is the same as the places of the buttons: `Run` shows only for `Stopped` and `Failed` (`active` in `RunBar`).

### D2: The listener

`useRunKeys(status, onControl)` adds one `keydown` listener on `window` in the capture phase while `RunTool` is mounted, and removes it at unmount. The capture phase on `window` runs before a listener of the stage or of a view, so a view that stops the event does not block a run key. For each event:

1. `control = runKeyOf(event, status)`. With `undefined`, return.
2. When the target (`event.composedPath()[0]`) is a text box (`input`, `textarea`, `select`, or `isContentEditable`) and the key is F10 or Ctrl+F10, return. The browser keeps its default action. When the target is a text box and the key is Ctrl+Shift+P, call `event.preventDefault()` and return. Stop is not pressed.
3. Call `event.preventDefault()`. Do not call `stopPropagation`: the stage and the views still get the event, and `usePlayerInput` ignores it because `defaultPrevented` is true.
4. With `event.repeat`, return.
5. Call `onControl(control)`. Its guard makes a key for a disabled or hidden control, and a key while a control is `busy`, do nothing.

The listener reads the latest `status` and `onControl` through a ref, so it does not change at each render. It does not move the focus. The text box test is a local function in `run-keys.ts`, with the same rule as `takesText` of `player-input.ts`.

### D3: The key names of the buttons

`RunBar` gets a table `KEYS: Record<RunControl, { title: string; aria: string }>` with the six rows of the spec "Each run control names its key". Each button gets `title={`${label} (${title})`}` and `aria-keyshortcuts={aria}`. The `title` gives the tooltip of the browser. It is an accessible description, so the accessible name stays the label. A disabled button uses `aria-disabled` (`focusableWhenDisabled`), so the browser shows its tooltip too.

## Interfaces

Module `workbench-app/src/tools/run-keys.ts`, internal to `@thrashplay/wishem-workbench-app`:

```ts
import type { RunControl, RunState } from '../components/run-bar-types.js'

export type RunKeyEvent = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey' | 'isComposing'>

export const runKeyOf: (event: RunKeyEvent, status: RunState['status']) => RunControl | undefined

export const useRunKeys: (status: RunState['status'], onControl: (control: RunControl) => void) => void
```

`RunTool` calls `useRunKeys(state.status, onControl)`. `RunBarProps` does not change.

## UI

The issue sets the look: the native tooltip of the browser (`title`). A tooltip component would add a component, its states, and its specimens for a text of one line. No owner brainstorm is necessary, because nothing that shows on the page changes. The screenshot baselines of the style guide do not change, because the browser does not draw a `title` in a screenshot.

```
 PRODUCT  PAUSED
 [ Stop ] [ Resume ] [ Step ] [ Step back ]  TICK 42  2.10 s
             ^ hover: "Resume (Ctrl+P)"
```

- States: each state of the run bar keeps its look. A disabled button shows its tooltip.
- Light and dark, narrow viewport: no change.
- Keyboard and focus: the keys of D1 act at each place of the page (D2). A run key does not move the focus. Tab, the arrow keys, Home, and End in the toolbar keep their behavior. Space and Enter press only the button that has the focus.

## Package Impact

| Package                            | Published | Bump  | Why                                                          |
| ---------------------------------- | --------- | ----- | ------------------------------------------------------------ |
| `@thrashplay/wishem-workbench-app` | private   | minor | Keys press the run controls, and each control names its key. |

`check-change.mjs` names each dependent that needs a patch. Add it to the changeset.

## Tests and fixtures

- `src/tools/run-keys.test.ts`: each row of D1 in each status, each key that gives `undefined`, and the hook with a fake `onControl` (D2 steps 2 to 5, the capture phase with a listener of a child that calls `stopPropagation`, and the removal at unmount).
- `src/tools/RunTool.test.tsx`: Ctrl+P on the frame of the stage sends `constructs/start`; Ctrl+P while the input port is missing sends nothing and is prevented; F10 while the product runs sends nothing; the focus does not move.
- `src/components/RunBar.test.tsx`: the `title` and `aria-keyshortcuts` of each control in each status, the accessible name is the label, and a disabled button has its `title`.
- e2e mode `--run-keys`: the mode `--input-map` with its own folders `.e2e-run-keys-{model,product,scripts,views}-<id>/`. Add `run-keys` to `E2E_SERVERS`, to the servers and the projects of `playwright.config.ts`, and to the usage comment of `e2e-server.ts`.
- `tests/run-keys.guide.spec.ts` (serial mode): AC 1 to 7 of the issue and the scenarios of the spec. AC 5: before the keys, add a `keydown` listener on `window` in the bubble phase that records `defaultPrevented` of each Ctrl+P, and expect each record to be true. AC 4: with the product `Running` and the stage focused, press Ctrl+P and wait for the status `Paused`. Read `x`, hold ArrowRight, and expect `x` (or the tick) not to change for one step length. Release ArrowRight. Press Ctrl+P and wait for the status `Running`. Hold ArrowRight and expect `x` to grow. After each press, expect `document.activeElement` to be in the stage. Each wait has its own limit of 10 seconds. Measure on `main` the time from Run to the status `Running` and to the first growth of `x` in the mode `--input-map`. Keep each wait limit at 3 times that time or more. Write the measured times in the doc comment of the spec file. Set `test.setTimeout` to (the count of waits × 10 seconds) + 30 seconds, and write the count in a comment. Show one failing run with the call of `useRunKeys` removed.
- The workbench with no product (scenario "A workbench with no product") is a test in `src/Page.test.tsx`: with no part `constructs`, Ctrl+P is not prevented.

## The test guide

Add the section "Keys of the run controls" to `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, before "What the milestone did not build":

1. Start the e2e server `--run-keys` on a free port. Press Ctrl+P. The status is `Running`. Press Ctrl+P. The status is `Paused`. No print dialog opens.
2. Press F10. The tick grows by 1, and no menu of the browser opens. Press Ctrl+F10. The tick goes back by 1.
3. Click the stage, press Ctrl+P, and hold the right arrow key. The status is `Running`, and the runner moves.
4. Click the wish box. Press Ctrl+P. The status is `Paused`, and the focus stays in the wish box. Press F10. The tick does not change.
5. Click a free place outside the wish box. Press Ctrl+Shift+P. The status is `Stopped`.
6. Hold the pointer on each button of the run bar. The tooltip names its key.

## Open work in the same files

The change `1643-stage-click-keys` (#1643) changes `RunTool.test.tsx`, `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, and the test guide of the milestone. Merge `main` before Task 3 starts. When #1643 merged, write the section of the test guide after its section.

The Bug #1673 changes the stage messages of `RunTool`. This change does not touch them.

## Risks / Trade-offs

- Firefox keeps Ctrl+Shift+P for a private window, and a page cannot prevent it. In Firefox, Stop has only its button. The tests use Chromium.
- F10 alone opens the menu bar in Firefox and in some window managers. `preventDefault` stops it in Chromium. Step 2 of the test guide checks that no menu opens.
- The capture listener on `window` acts also while a dialog of the page is open. The workbench has no modal dialog that holds the run controls.
