# Design

## Context

See `proposal.md` for the reason. The decisions of the lead agent are in #1354 and in part B of the outline of #974: the limit 8 as one constant, the newest last, `8 of 20 shown`, `Show all 20` and `Show the last 8`, and a line in the guide topic `view-api`.

State of `main` (1dc95f4d):

- `workbench-app/src/components/FieldRow.tsx` draws each field row. The branch `isImages` draws an `image-list` value as `<ol aria-labelledby=<label id> className='grid list-decimal gap-2 pl-6'>` with one `<li data-item>` for each item. The branch `isList` draws a `reference-list` and an `asset-list` value as `<div role='group'>` with a `<ul>` of `<li data-item>` (each with `Remove`), a select, and `Add`. Both draw each item of the value.
- After an accepted `Remove`, a layout effect moves the focus to `removes[min(index, removes.length - 1)]`, where `removes` is the list of the `Remove` buttons in the DOM and `index` is the index of the removed item in `items.map`.
- `EntityInspector` is keyed by the entity ID in `ProductPanel`, so a different entity mounts new rows.
- `Button` of `@thrashplay/wishem-ui` passes each native attribute (`aria-expanded`, `aria-controls`) to its `<button>`, and has the variant `quiet`.
- The style guide has eleven groups in `tests/style-guide.spec.ts` (`groups`) and `src/style-guide/sections/Components.tsx`. The narrow specimens of the field rows are in `Narrow.tsx` (group `panels`).
- `workbench-app` depends on `@thrashplay/wishem-agent`, which exports `readGuideTopic`.

## Goals / Non-Goals

**Goals:** the limit in the two controls, the toggle, the guide line, the style guide group, and the tests of each spec scenario.

**Non-Goals:**

- The control of a `reference-list` field. It holds entity IDs, a generator does not add to it, and #1354 does not name it. It keeps each item.
- The assets section (`AssetList`). It lists the assets of the model with their uses and the import results, not the value of a field. #1354 does not name it. Each candidate is an asset of the workbench, so the section also grows. The report of the plan names it as a possible follow-up.
- The renderers. `renderer-react`, `renderer-pixi`, and `renderer-godot` give each value as it is and draw the views of the product or of the workbench. A view decides what it draws. The guide line tells the agent the rule for a React view of the workbench. The workbench draws only React views, so the rule names no PixiJS view and no Godot view. A view of the product follows the design of the product.
- The sample product views (`ClearColor`, `Count`, `Sprite`) and the product page of a build: they show no list.
- A setting of the limit, a page of items, and a scroll box.

## Decisions

### D1: One constant and one helper

`workbench-app/src/components/list-limit.ts` exports `LIST_LIMIT = 8` and `shownItems`. `FieldRow` uses them for the two controls. The text `Show the last 8` and the guide line use the value of `LIST_LIMIT`. Rejected: a constant in `core` or in `ui`. Only the workbench panel uses it, and a test ties the guide text to it (D7).

### D2: The last items, the newest last

The value is in the order of generation (#492: "each candidate in `outputs`, in the order of generation"; a push appends). The control shows the last `LIST_LIMIT` items in the order of the value. The hidden items are the oldest, so the line of the long list is above the items, where the hidden items would be. The button then does not move when it is activated, so the focus and the pointer stay on it.

### D3: The line, the text, and the button

- One line above the items: `<div className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1'>` with the count text `<span id={`${id}-shown`} className='text-ui text-fg-muted'>` and `Button variant='quiet'`.
- Text: closed `8 of <count> shown`, button `Show all <count>`; open `<count> of <count> shown`, button `Show the last 8`.
- Accessible name: the text and the field label, as `Clear images` (`accessibleName={`${text} ${field.label}`}`): `Show all 20 images`, `Show the last 8 outputs`. The visible text starts the name.
- `aria-expanded` (`true` when open) and `aria-controls={`${id}-items`}`. The list (`ol` or `ul`) has `id={`${id}-items`}` and `aria-describedby={`${id}-shown`}` when the line shows.
- The button is never disabled: it changes no value. It works with no change function and while a change saves.
- Rejected: a `role="status"` count text. Each push of a generator would announce it. Rejected: the button below the items. It moves when the list opens, so the focus jumps with the page.

### D4: The numbers of the list of images

The `ol` gets `start={count - shown + 1}` when closed. The items keep the numbers of their positions in the whole value. The `key` of an item keeps its index in the whole value.

### D5: The state of the toggle

`const [showAll, setShowAll] = useState(initialShowAll ?? false)`. The control shows all items when `showAll` is true. When the value holds `LIST_LIMIT` items or fewer, the row sets `showAll` to false (in render, by a compare of the count, not in an effect), so a list that grows again shows the last 8. A different entity mounts a new row (the key of `EntityInspector`). A value change with more than 8 items keeps `showAll`.

When the button goes away while it has the focus (the value falls to 8 or fewer), the focus goes to `Clear`. A browser does not always send `blur` when it removes a focused element, so do not use `onBlur`. Put the line in a small component (`LongListLine`, in `FieldRow.tsx`). Its layout effect cleanup runs at unmount while the button is still in the DOM: when `document.activeElement` is the button, it sets a ref of the row, and a layout effect of the row then focuses `Clear`. The unit test (jsdom) and step 3 of the test guide (Chromium) check it.

### D6: Remove and Add in a long list

`Remove` gives the focus plan the index in the shown items, not in the value. The layout effect is unchanged: `removes` holds the shown buttons. After a remove from 20 items with the last 8 shown, the window moves one item back, and the focus goes to the `Remove` at the same shown position. `Add` appends; the new item is the last one and always shows. When an add makes the list longer than 8, the first shown item goes out of the window.

### D7: The guide line

`agent/guide/view-api.md`, section "The rules of a view", gets one line:

> - A view of the target `workbench` that shows the items of an `image-list` or `asset-list` prop shows at most the last 8 items, the newest last, as the product panel does. Above 8 items, it shows the text `8 of <count> shown` and a button `Show all <count>`. When all items show, the button is `Show the last 8`.

`agent/src/guide-topics.test.ts` checks the line. `workbench-app/src/components/list-limit.test.ts` reads the topic with `readGuideTopic('view-api')` and checks that the line names `the last ${LIST_LIMIT} items`, so a change of the constant fails until the guide changes.

## Interfaces

All in `workbench-app` (private). No contract between packages changes.

```ts
// src/components/list-limit.ts
export const LIST_LIMIT = 8

export interface ShownItems<T> {
  /** The items to draw, in the order of the value. */
  readonly shown: readonly T[]
  /** The index in the value of the first shown item. */
  readonly first: number
  /** True when the value holds more than LIST_LIMIT items. */
  readonly long: boolean
}

export const shownItems: <T>(items: readonly T[], showAll: boolean) => ShownItems<T>
```

```ts
// src/components/FieldRow.tsx: one new prop of FieldRowProps
/** The first state of the control of a long list: all items shown. For the style guide and the tests. */
initialShowAll?: boolean
```

## UI

The look reuses the catalog: `Button` (quiet), the text style of `no notes`, and the list markup of `main`. No new token and no new component.

Image list, 20 items, closed (wide container, `@lg`):

```
images         IMAGE-LIST
               8 of 20 shown   [Show all 20]                      [Clear]
               13. ┌────┐ Image, Generation  A_5F0E1D2C
                   │ ▓▓ │ CHANGED  13
                   └────┘
               ...
               20. ┌────┐ no candidate
                   │ ░░ │ no notes
                   └────┘
```

Asset list, 20 items, open:

```
outputs        ASSET-LIST
               20 of 20 shown   [Show the last 8]                 [Clear]
               ┌────┐ Image, Generation  A_01FFFFFF      [Remove]
               ... (20 items)
               [Image, Generation · a_99bb34de ▾]  [Add]
```

- States of the control: no line (8 or fewer items, also empty list and no value); closed; open; with the states of the row on `main` (saving, not saved, not cleared, no change function): the line and its button stay as they are. Light mode and dark mode.
- Narrow viewport: the line wraps (`flex-wrap`); the button stays in the third column; `Clear` stays in view. Specimens at 320 pixels check it.
- Keyboard and focus: Tab order in a long image list is the button of the long list, then `Clear`. In a long asset list: the button of the long list, each shown `Remove`, the select, `Add`, then `Clear`. Enter and Space activate the button (native). The focus stays on it (D2). D5 gives the focus when it goes away.
- Style guide: a new group `long-lists` (`src/style-guide/sections/components/LongListSpecimens.tsx`, `Components.tsx`, the entry in `groups` of `tests/style-guide.spec.ts`) with the nine specimens of the spec, after the group `assets`. The narrow specimens are in this group, in boxes `w-[320px]`, with `data-testid` `image-list-long-narrow` and `asset-list-long-narrow`. The items use `RING_HASH` and `WIDE_HASH` and `specimenBytesUrl` of `AssetSpecimens.tsx`. Screenshots: `tests/__screenshots__/components-long-lists-{light,dark}.png`. No other screenshot changes, because `isolate` hides the other groups.

## Examples

The row `images` of the entity `snap` after a push of 20 items, then the designer presses Tab to the button and Enter:

| Moment      | Count text       | Button (accessible name)                         | Items shown |
| ----------- | ---------------- | ------------------------------------------------ | ----------- |
| After push  | `8 of 20 shown`  | `Show all 20` (`Show all 20 images`), expanded F | 13 to 20    |
| After Enter | `20 of 20 shown` | `Show the last 8` (`Show the last 8 images`), T  | 1 to 20     |
| One more    | `21 of 21 shown` | `Show the last 8`, T                             | 1 to 21     |
| Rewind to 2 | (none)           | (none); focus on `Clear images`                  | 1 to 2      |

## Package Impact

| Package                              | Published | Bump  | Changeset                                                       |
| ------------------------------------ | --------- | ----- | --------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app`   | no        | minor | `1354-01-long-lists`: the last 8 items and the toggle           |
| `@thrashplay/wishem-agent`           | no        | patch | `1354-02-view-api-limit`: the rule of a long list in `view-api` |
| `@thrashplay/wishem`                 | no        | patch | `1354-03-dependents`: the dependents of the two packages        |
| `@thrashplay/wishem-docs-check`      | no        | patch | `1354-03-dependents`                                            |
| `@thrashplay/wishem-three-renderers` | no        | patch | `1354-03-dependents`                                            |

No change is breaking. No package, process, relationship, or import between packages changes, so the architecture document does not change. `render.mjs --check` still runs.

## Tests and fixtures

- Unit tests (`FieldRow.test.tsx`, new `describe('a long list')`; `list-limit.test.ts`): each scenario of the three deltas, the boundary 8 and 9, the `start` of the `ol`, `aria-expanded`, `aria-controls`, `aria-describedby`, the accessible names, the focus after Enter, the focus to `Clear` when the button goes away (rerender with 3 items), the state kept at 20 to 21 items and reset at 3 then 20 items, the button with no change function and while saving, and `Remove` of the first shown item of 20 (focus on the first shown `Remove` after the rerender with 19 items).
- Playwright: `tests/image-list.limit.guide.spec.ts` (project `image-list`, server `--image-list`, port 4205) and `tests/asset-list.limit.guide.spec.ts` (project `asset-list`, server `--asset-list`, port 4202). Add each file to the `testMatch` of its project as a list. No new port and no new e2e mode. Each test rewinds, in a `finally`, to the sequence number before its first input, so that the other test of the server finds the fixture state. Each test closes its link client in the same `finally`.
- Limits: each wait 5 s (expected 1 s). `test.setTimeout` is the sum of the limits of the waits of the test plus 20 %. The test of a rewind uses a value that differs from the current one (20 items against 2, 20 IDs against the 2 IDs of the fixture). No test sends an event during a start, so no hold point is necessary.
- The tests with real processes are the two Playwright files (the e2e servers are real processes). Run them with Node.js 24 (`/usr/bin/env node`, v24) and with Node.js 26 (`PATH=/home/sean/.nvm/versions/node/v26.13.1/bin:$PATH`), with `WISHEM_E2E_SERVERS=image-list,asset-list`. Break the code once for each (for example `LIST_LIMIT = 9`), show the failing run, and restore it.

## The test guide

The results are the results after the change: `main` shows each item. Automated: steps 1 to 4 are `tests/image-list.limit.guide.spec.ts`, steps 5 to 7 are `tests/asset-list.limit.guide.spec.ts`. Run from `nodejs/wishem/workbench-app`.

1. Start `node scripts/e2e-server.ts --image-list` and open `http://127.0.0.1:4205/`. With a link client (`openLink` on `ws://127.0.0.1:4205/link`), send `store/set-field` for the field `images` (`fld_d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f7a`) of the `Step` component of `snap` (`c_6fffffff-0000-4000-8000-000000000006`) with 20 items: item `k` (1 to 20) has the image `H1` (`sha256-e10544b4…`, the image of `first`) for an odd `k` and `H2` (`sha256-41ac1914…`, the image of `second`) for an even `k`, no candidate, and the notes `{ "n": k }`. Select `Workbench` in `Model` and the entity `snap`. Result: the row `images` shows the items `n 13` to `n 20` with the numbers 13 to 20, the text `8 of 20 shown`, and the button `Show all 20` with `aria-expanded="false"`.
2. Click the type label `IMAGE-LIST`, press Tab, and press Enter. Result: the focus is on the button, the row shows 20 items and `20 of 20 shown`, and the button is `Show the last 8` with `aria-expanded="true"`. The record has no new input. Send `store/set-field` with the 20 items and `{ "n": 21 }` last. Result: 21 items, `21 of 21 shown`, with no reload.
3. Send `hub/rewind` to the sequence number before the first `set-field` of step 1. Result: the row shows the 2 items of the fixture, no count text, no button of a long list, and the focus is on `Clear images`. `state.json` of the model folder holds the 2 items.
4. Send the 20 items again, set the viewport to 320 by 800 pixels, and select `snap`. Result: no horizontal scroll, the button `Show all 20` and `Clear images` are in view. Press Enter on the button, then Enter again. Result: `8 of 20 shown` again. Rewind as in step 3.
5. Start `node scripts/e2e-server.ts --asset-list` and open `http://127.0.0.1:4202/`. With a link client on `ws://127.0.0.1:4202/link`, add 20 assets with `store/add-asset` (each with an `Image` component and `RING_HASH`), and send `store/set-field` for `outputs` (`fld_d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f7a`) of the generator component (`c_f6a7b8c9-d0e1-4f2a-9b3c-4d5e6f7a8b9c`) with their 20 IDs. Select `Workbench` and the generator entity. Result: the list control shows the last 8 assets, `8 of 20 shown`, and `Show all 20`.
6. Activate `Remove` of the first shown item. Result: one `store/remove-reference` with the source `page-<hex>-input`, `8 of 19 shown`, and the focus on the first shown `Remove`. Activate `Show all 19`. Result: 19 items and `Show the last 8`.
7. Send `hub/rewind` to the sequence number before the first `add-asset` of step 5. Result: the row shows the 2 items of the fixture and no line of a long list; the assets section shows the 3 assets of the fixture.

The style guide steps (screenshots, axe, and the narrow specimens at 390 pixels) run in `tests/style-guide.spec.ts`.

## Open work in the same files

- #951 (`951-task-status`, apply): `agent/guide/view-api.md` (the task members), `tests/style-guide.spec.ts` and `Components.tsx` (a group `tasks`), `playwright.config.ts`, `workbench-app/README.md`, `docs/designer-guide.md`, and ADDED deltas of `wishem/agent/guide` and `wishem/design-system/component-catalog`. Text merges. The change that merges second rebases, keeps both groups, and takes the screenshots of its own group again.
- #1271 (`1271-image-list-files`, plan): `docs/designer-guide.md` and `src/start.image-list.guide.test.ts`. This change does not edit that test. Text merges.
- #1272 (planned now): its files are not known at the time of this plan. If it changes a file above, the second change to merge rebases.
- CI Stability: #1322 (`playwright.config.ts`, `workbench-app/README.md`), #1330 (`tests/style-guide.spec.ts`), #1327 (`EntityInspector.tsx`, which this change does not edit). The new tests use the limits of `main` at the time of the apply.

Open bugs that touch the same files or behavior:

- #1058 (a list value with `toJSON` or a Proxy ends the process): the write of a list. This change reads lists in the page only. No change.
- #1301 (the browser tests of one server fail together; the job `ui-tests` has a limit of 20 minutes): the two new tests add about 1 minute to the servers `image-list` and `asset-list`. Each test rewinds in a `finally`, so a failure leaves the fixture state for the other test of the server.
- #1063 and #1039 (servers left on a port after a cut or a timeout) and #1222 (the Vite cache): they apply to the servers on 4202 and 4205. The implementer stops a server that stays on a port by its process group and reports it.
- #1334 (a poll during a reload): the new tests use `expect` with a locator, not a poll of `page.evaluate`.

## Risks / Trade-offs

- [The hidden items are out of view, so a designer can miss a dropped image of an old batch] → The count text says how many items hide, and one activation shows them.
- [The assets section still grows with each candidate] → Out of the scope of #1354; named in the report.
- [A list of 9 items hides one item] → The rule is the same for each length; the boundary is in the style guide and the tests.

## Migration Plan

None. No model, input, or file changes.
