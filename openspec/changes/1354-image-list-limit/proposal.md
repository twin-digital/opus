---
issue: https://github.com/twin-digital/opus/issues/1354
milestone: https://github.com/twin-digital/opus/milestone/23
---

# Proposal

## Why

The milestone `[WSH] Static sprite pipeline` (#492) keeps each candidate of a generator. With the list setting **all**, each **Generate** adds items to a list of images and to the list of candidates, and no candidate is removed (#902). The row of an `image-list` field and the list control of an `asset-list` field show each item, so a long list fills the panel. Question 3 of #492 asks at what size a view shows only part of the list. The lead agent decided it in #974, part B, which is now this issue.

## What Changes

- The row of an `image-list` field and the list control of an `asset-list` field show at most the last 8 items, the newest last. The limit is one constant, `LIST_LIMIT` (8), in `workbench-app`. 8 is two batches of 4, so step 5 of #492 still shows each image.
- Above the limit, a line above the items shows the text `8 of 20 shown` and a button `Show all 20`. When all items show, the text is `20 of 20 shown` and the button is `Show the last 8`. The button is a disclosure button: `aria-expanded`, `aria-controls`, and the focus stays on it. The list has the count text as its description.
- The numbered list of an `image-list` field keeps the position of each item: the last 8 of 20 have the numbers 13 to 20.
- The `Remove` buttons, `Add`, and `Clear` keep their behavior. After a `Remove`, the focus goes to the `Remove` of the next item, as on `main`.
- The guide topic `view-api` gets one rule: a React view of the target `workbench` that shows a list of images or of assets shows the last 8 items in the same way.
- The style guide gets a new group `long-lists` with the specimens of the new states, in light mode and in dark mode, at full width and at 320 pixels. The screenshot tests, the axe tests, and two Playwright tests (one for each list) check the change.
- The designer guide and the README of `workbench-app` describe the limit.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: the list control of assets and the row of a list of images show the last items of a long list, with a control to show all.
- `wishem/design-system/component-catalog`: the field row of a list of images has one more control, the control of a long list, and the style guide shows it.
- `wishem/agent/guide`: the topic `view-api` gives the limit of a list in a view of the workbench.

## Impact

- `workbench-app`: `src/components/list-limit.ts` and `src/components/LongListLine.tsx` (new), `src/components/FieldRow.tsx`, their tests, the style guide (`src/style-guide/sections/components/LongListSpecimens.tsx` new, `Components.tsx`), `tests/style-guide.spec.ts`, new screenshots `components-long-lists-{light,dark}.png`, two new Playwright files, `playwright.config.ts` (the `testMatch` of two projects), `README.md`.
- `agent`: `guide/view-api.md` and `src/guide-topics.test.ts`.
- Docs: `nodejs/wishem/docs/designer-guide.md` ("Add images to your product").
- No new package, no new dependency between packages, no new process, no new port, no model change, and no change of a renderer.
