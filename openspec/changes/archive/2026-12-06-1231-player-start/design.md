# Design

## Context

See proposal.md "Why". The cause is in `product-process.ts` (`running: !paused`, the clock runs with no page) and in `ProductPage.tsx` (no part `time`, no input of the time).

Facts that the design uses:

- `time/set-running` is an input of the `time` subsystem (`clock/time` spec). The clock sends no late ticks after a pause. A `time/set-running` with `running` `true` while a fault is held makes the update subsystem send the held events again (`update/src/update.ts`, `clear`).
- The page opens one link with the subsystems `product-page-<16 hex>-view` (output) and `-input` (input).
- `serveLink` attaches each subsystem of a hello with `hub.attach` and closes the ports when the channel closes. The hub has no event for an attach or a detach.
- `startProductConstruct` calls `serveHub(hub, …)` and then `hub.start()` and the start of the scripts in one continuation. With `holdScriptsStart`, a link can attach before `update/start`.
- The product page does not use the design system of the workbench (`page/index.html` has a small inline style, no tokens).
- #1245 merged to main as eb831d64, after the base of this plan. It changed `docs/designer-guide.md` (the section "A click in the stage does nothing") and the stage paragraph of `docs/architecture/README.md`. The apply starts from main after it. The texts do not overlap.

## Goals / Non-Goals

**Goals:** the player starts a built game from its page; the time of a game with a page does not run while no page is open; each option of `run.mjs` is documented.

**Non-Goals:** packaging, installers, and the distribution of a player build (the milestone is on hold); a `New game` control; a start control in the Godot application; a change to the hub, the link protocol, or the clock.

## Decisions

### D1: The start mode of a run

| Build and options                | `running` at the start | Start line                                      | Pause at the last page close |
| -------------------------------- | ---------------------- | ----------------------------------------------- | ---------------------------- |
| page, no `--godot`               | `false`                | `wishem: the game waits for Start on the page`  | yes                          |
| page, no `--godot`, `--paused`   | `false`                | both lines                                      | yes                          |
| no page, or `--godot`            | `true`                 | none                                            | no                           |
| no page or `--godot`, `--paused` | `false`                | `wishem: the time of the product starts paused` | no                           |

"Player mode" is `manifest.page && !godot`. `product-process.ts` computes it after `readManifest`. The start line comes after the counts line and before the page line. `--paused` keeps its line and its meaning (a start with `running` `false`) and now applies the same way in each mode.

### D2: How the construct process knows the Godot application

`run.mjs` passes `--godot` (a boolean flag) to `construct.mjs` when `values.godot` is set. `construct.ts` parses it and gives `godot: true` to `startProductProcess`. `run.mjs` does not read `page/` itself.

### D3: The pause when the last page closes

`startProductConstruct` gets the option `onLinkSubsystems`. It passes to `serveHub` a hub object that forwards each member of `Hub`, with `status` and `seq` as getters (for example `Object.create(hub)` with an own `attach`, or explicit getters; a spread copy is wrong, because `serveLink` reads both at each hello). Its `attach` calls the real `attach`, adds the ID to a set, and wraps `close` of the port so that the ID leaves the set. After each change it calls `onLinkSubsystems([...ids])`. Only the link server uses this object, so the clock and the scripts do not count.

In player mode, `product-process.ts`:

1. attaches its own input subsystem `product-process` after `startProductConstruct` returns;
2. counts the pages: a page is a 16-digit hexadecimal part for which the set holds both `product-page-<hex>-view` (`PAGE_VIEW_ID`, in `src/link-ids.ts`) and `product-page-<hex>-input`. A hello that the hub refuses after the first attach gives a view with no input, so it is not a page and gives no 1 to 0 change;
3. when the count goes from 1 or more to 0 (and is still 0 when the pause is accepted), and `hub.read().time.running` is `true`, submits `time/set-running` `{ running: false }` and ignores the result;
4. stops this in `close()` before the construct closes, and closes its port.

A count that changes before step 1 (a page link during a held start) is kept in a variable. When the port `product-process` attaches (step 1), the pause runs if the last page closed before the attach, the page count is 0 at that moment, and `hub.read().time.running` is `true`. After that, step 3 runs at each change. Edge case: a page closes and a second page opens before the port attaches. The count is not 0 at the attach, so there is no pause. The input is in the record (rule R20).

### D4: The start control of the page

`ProductPage` subscribes to the output port and keeps `time` (`{ running, ticks }`) and `fault` (`update.fault !== null`) in its state. It shows the cover when the status is `linked`, the part `time` exists, `running` is `false`, and there is no fault. The button text is `Start` for 0 ticks and `Resume` for more. A click submits `{ type: 'time/set-running', payload: { running: true } }` on the input port. While the cover shows, `#root-views` has the attribute `inert`, so Tab, Enter, Space, and the pointer reach no view. The button stops the propagation of its key events (`keydown`, `keyup`), so a key listener of a view on `window` (for example `P` for pause) does not get the Enter or Space that starts the game. The attribute goes with the cover. A `pending` flag disables the button (native `disabled`) until the result. A rejection sets the status text of the refusal. The constant `PAGE_PREFIX = 'product-page'` and the suffixes move to `src/link-ids.ts`, which the page and the process import. The file imports nothing.

### D5: The answers for each case of the issue

- Reload of the only page: when the old link closes before the new link opens (the usual order), D3 pauses and the new page shows `Resume`. When the new link opens first, the count does not reach 0, there is no pause, and the new page shows the running game with no cover.
- Two pages (two tabs): one hub, one game. A start in one page removes the cover in both. The time pauses only when no page link stays.
- A page that closes: the time pauses when it was the last page.
- A game over and a new start: the state of a game over is state of the product. Wishem has no concept of it. The scripts of the game give the new start (for example a click after a game over). Else the end user stops and starts `run.mjs`. The designer guide tells the designer to wish for it.
- A game with no lives or no end: `Start` starts it. It runs while a page is open and pauses when the last page closes.

## Interfaces

`@thrashplay/wishem-construct-manager` (`src/product-construct.ts`):

```ts
export interface ProductConstructOptions {
  // … the current options …
  /**
   * Gets the IDs of the subsystems that the clients of the link hold, after each attach and each detach. Default: none.
   */
  onLinkSubsystems?: (ids: readonly string[]) => void
}
```

`@thrashplay/wishem-product-build`:

```ts
// src/link-ids.ts (no import)
export const PAGE_PREFIX = 'product-page'
export const PAGE_VIEW_SUFFIX = '-view'
export const PAGE_INPUT_SUFFIX = '-input'
export const PAGE_VIEW_ID: RegExp // /^product-page-[0-9a-f]{16}-view$/
export const PROCESS_INPUT_ID = 'product-process'

// src/run/product-process.ts
export interface ProductProcessOptions {
  root: string
  port?: number
  paused?: boolean
  /** The Godot application draws this run. Default false. */
  godot?: boolean
  scripts?: readonly LoadedScript[]
  log?: (line: string) => void
  /** For tests: `startProductConstruct` waits for it before `update/start`. */
  holdScriptsStart?: Promise<void>
}
export const PLAYER_LINE = 'wishem: the game waits for Start on the page'
```

`construct.mjs` arguments: `[--port <n>] [--paused] [--godot] [--check]`.

## Sequence

```mermaid
sequenceDiagram
  participant P as Page
  participant L as Link server
  participant H as Hub (construct.mjs)
  participant W as product-process input
  participant C as Clock
  Note over H: player mode: running false
  P->>L: hello (product-page-…-view, -input)
  L->>H: attach (wrapped) → onLinkSubsystems([view, input])
  H-->>P: welcome (time.running false, ticks 0)
  P->>P: cover with Start, focus
  P->>H: submit time/set-running true
  H-->>P: result ok, applied (time.running true)
  C->>H: time/advance … (ticks)
  P-xL: close (reload, close, lost link)
  L->>W: onLinkSubsystems([]) → page count 0
  W->>H: submit time/set-running false
  Note over C: no tick
  P->>L: hello (new page)
  H-->>P: welcome (running false, ticks > 0) → Resume
```

A fault pauses the time, and the page shows the fault text. A stop of `run.mjs` closes each link; D3 is off during `close()`.

## Failure Modes

| Failure                                        | Behavior                                                                  | Recovery                                |
| ---------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------- |
| Two Start clicks, or Start in two pages        | The second `time/set-running` has the same value; the part stays the same | None needed; the input is idempotent    |
| Start while a fault is held (a race)           | The update subsystem sends the held events again (`clear`)                | The page shows the fault text again     |
| Page link lost (sleep, network of the browser) | Count 0 → pause                                                           | The page links again and shows `Resume` |
| A new page links before the old link closes    | The count does not reach 0, so no pause                                   | The new page shows the running game     |
| A hello that the hub refuses (`id-in-use`)     | A view with no input is not a page; no change of the count                | None                                    |
| Pause submit after the hub stops               | The submit rejects; the result is ignored                                 | None                                    |
| A reload before `welcome` of the first page    | Count 0 with `running` `false` → no input                                 | None                                    |

The pause is idempotent: it is sent only when `running` is `true`.

## Examples

```text
$ node run.mjs
wishem: product brick-breaker
wishem: 4 component types, 43 entities
wishem: the game waits for Start on the page
wishem: page at http://127.0.0.1:4770/
wishem: link at ws://127.0.0.1:4770/link
```

A refusal `{"t":"result","request":1,"result":{"ok":false,"reason":"invalid","problems":[{"message":"boom"}]}}` gives the text `The game did not start: boom`.

## UI

Option chosen: a cover over the game with one centered button (the common "press start" screen of a game). It makes the waiting state clear before the first tick.

```text
+--------------------------------------------------+
| Lives: 3                              Score: 0   |   <- views, drawn as now
|  [][][][][][][][]                                |
|          +---------------------------+           |
|          |          [ Start ]        |           |   <- .start-cover over #root-views
|          +---------------------------+           |
|                     ====                         |
+--------------------------------------------------+
(status line below, empty while linked)
```

- Markup: `<div id="game">` (`position: relative`) holds, in this order, `<div class="start-cover">` with `<button type="button" id="start">Start</button>`, then `<div id="root-views" tabindex="-1">`. The cover has `position: absolute; inset: 0; z-index: 1`, a centered flex layout, `min-height: 120px`, and the background `color-mix(in srgb, Canvas 55%, transparent)`.
- Button: native button with system colours (`ButtonFace`, `ButtonText`, `ButtonBorder`), `font: 600 1.25rem system-ui`, `min-width: 44px; min-height: 44px; padding: 8px 24px`, `:focus-visible { outline: 3px solid Highlight; outline-offset: 2px }`. `:disabled` uses `GrayText`.
- States: connecting (no cover, `Connecting`); linked and running (no cover); paused with 0 ticks (`Start`); paused with ticks (`Resume`); pending (button disabled); refused (status text, button enabled); fault (no cover, fault text); link down (no cover, the text of the link). Light and dark come from `color-scheme: light dark` and the system colours.
- Narrow viewport: the cover follows the box of the views; the button stays centered and keeps its full text at 320 px.
- Keyboard and focus: the button is the first Tab stop and gets the focus when the cover shows (`useEffect` on the cover). Enter and Space activate it (native). When the cover goes while the button has the focus, the focus moves to `#root-views`. The views have `inert` while the cover shows (D4). The status element keeps `role="status"`.
- No style guide changes: the product page is not part of the design system of the workbench (Context). The control follows the inline CSS of `index.html`.

## Package Impact

| Package                                | Published | Bump  | Why                                                           |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------------- |
| `@thrashplay/wishem-construct-manager` | private   | minor | Option `onLinkSubsystems` of `startProductConstruct`          |
| `@thrashplay/wishem-product-build`     | private   | minor | Player mode, the pause, the `--godot` flag, the start control |
| `@thrashplay/wishem-command`           | private   | minor | `wishem build` writes a build whose start changes             |
| `@thrashplay/wishem`                   | private   | minor | The released workbench archive holds `product-build`          |

No breaking change to a published package. The architecture document changes only in text, so no diagram and no render.

## Tests and fixtures

- Each wait has its own limit of at least 3 times the expected time, and the sum of the limits of a test is less than its timeout. Expected times: a start of `run.mjs` about 1 s (limit 10 s); a tick with step 50 about 50 ms and with step 500 about 0.5 s (limit 5 s); a pause after a close under 100 ms (limit 5 s); a page picture about 1 s (limit 30 s, as `SHOW_MS`).
- A "no tick" check observes for 1500 ms (as the spec "A paused start"). It is a check of a time window, not a wait.
- Hold points: the start of the scripts is held with `holdScriptsStart` (a promise that the test resolves). No delay and no poll is a hold point.
- Restored values: the reload test reaches a count higher than 0 before the reload, and checks that the page after the reload shows that count (not 0) and `Resume`.
- Tests with real processes (`run.mjs`) run with each binary of `WISHEM_TEST_NODES` (separated by `path.delimiter`; default `process.execPath`). The apply runs them with `/usr/local/share/nvm/versions/node/v24.16.0/bin/node` and `/home/sean/.nvm/versions/node/v26.13.1/bin/node`. `runProduct` (`src/run/run-process.ts`) gets the option `node` (default `process.execPath`) for this. The Playwright test `start.page.ui.test.ts` runs with `process.execPath` only.
- Each test kills its process groups on a pass and on a failure (`runProduct` and `start` already do).
- A test with real processes written after its code is broken on purpose once; the report shows the failing run.
- Tests that need ticks from a build with a page start the time through their link client (`time/set-running` with `running` `true`): `product-process.test.ts` (fixture with a page), `src/build/build-product.test.ts` (the test "holds the scripts in construct.mjs ... and runs them from the build"; its `running` helper sends `time/set-running` `true` from its link client), `main.serve-bytes.test.ts` when it needs ticks, `workbench-archive/tests/build.guide.test.ts` step 11, and `build-packages.guide.test.ts` step 3. A link client of a test uses an ID that is not a page ID. The implementer searches each test that runs a build with a page (`productViews`, `--product-views`, `page: true`, `makeFixtureBuild()` with the default `page: true`) and expects ticks, and lists the files that it checked in the report.
- No new fixed port: each test uses `--port 0` or `port: 0`.
- Axe: add `@axe-core/playwright` (`catalog:`) to the devDependencies of `product-build`. The Playwright test runs it with `.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])` (as `workbench-app/tests/*.spec.ts`) and `page.emulateMedia({ colorScheme: 'light' })` and `'dark'`, on the page of the sample product.
- A test that checks a state after a reload or a close waits for the event of that state on a link client of the test (for example the `applied` event of `time/set-running` `false` with the source `product-process`; own limit 5 s), and then checks the page. No delay and no poll.
- The page tests in jsdom (`ProductPage.test.tsx`) extend `FakeWebSocket` with a welcome that holds `time` and `update`, an `applied` message, and a `result` message, so each state of the UI section has a test.

## The test guide

The expected results are the results after the change, except the lines `wishem: product …`, `wishem: … component types, … entities`, `wishem: the time of the product starts paused`, `wishem: page at …`, and `wishem: link at …`, which come from the real run on `main` in `play-paused.log`. The second example of `--paused` prints the paused line and then `PLAYER_LINE`, between the counts line and the page line. Step 1 is automated in Task 2 (`tests/build.guide.test.ts`). Steps 2 to 8 are automated in Task 3 (`tests/start.page.ui.test.ts`). Step 9 is manual.

1. `pnpm build --filter @thrashplay/wishem-command...`, then build the sample product with `--product-views` and `--step-ms 500`, extract the archive, run `node run.mjs --port 0`. Result: `wishem: product sample-product`, `wishem: 4 component types, 1 entity`, `wishem: the game waits for Start on the page` (`PLAYER_LINE`), `wishem: page at …`, `wishem: link at …`. A link client sees 0 ticks after 1500 ms.
2. Open the page. Result: the first picture (`Color #1d4ed8`, `Count 0`) and a focused button `Start`.
3. Press Enter. Result: the cover goes, the focus is on the views, `Count` goes up.
4. Open two pages before `Start`, press Enter in the first. Result: the cover goes in the second page, and both show the same count. Close the first page. Result: the count still goes up.
5. Reload the second page, and wait (limit 5 s) for the `applied` event of `time/set-running` `false` from `product-process` on a link client. Result: the count of the hub (not 0) and `Resume`. The client sees no new tick for 1500 ms.
6. Click `Resume`, then close the page. Result: a link client sees `running` `false` from `product-process` and no new tick.
7. Stop with Ctrl+C. Run `node run.mjs --port 0 --paused`. Result: both start lines; the page shows `Start`; a click starts the time.
8. A build whose `Count` throws at `time/advance`: open the page, click `Start`. Result: the status text of a fault and no cover.
9. Manual, with the real model (needs `/workspace/wishem-games/brick-breaker`): build it again with `wishem build … --replace`, run `node run.mjs`, open the page after 25 s. Result: `Lives: 3`, `Score: 0`, the button `Start`; a click starts the game; a close of the tab and a new open show `Resume` and the same score.

The open work in the same files and the open Bug issues are in `design-record.md`.
