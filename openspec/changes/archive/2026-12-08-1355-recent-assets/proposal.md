---
issue: https://github.com/twin-digital/opus/issues/1355
milestone: https://github.com/twin-digital/opus/milestone/23
---

# Proposal

## Why

Each **Generate** with the list setting **all** adds candidates, and each candidate is an asset of the workbench. The assets section of the product panel (`AssetList`) shows each asset, so it grows with no limit and pushes the rest of the left column down. #1354 limits the row of an `image-list` field and of an `asset-list` field to the last 8 items. It does not cover the assets section. This change applies the same limit to the section.

## What Changes

- The assets section shows at most the last `LIST_LIMIT` (8) assets of the model, in the order of the model. The store appends a new asset, so the newest assets show.
- Above the limit, a line above the items shows the text `8 of 20 shown` and the quiet button `Show all 20`. When all assets show, the text is `20 of 20 shown` and the button is `Show the last 8`. The line, the text, the accessible names (`Show all 20 assets`), `aria-expanded`, and `aria-controls` are the same as in #1354. The section reuses `LIST_LIMIT`, `shownItems`, and `LongListLine` with no change.
- The header of the section keeps the total number of assets.
- The section shows the last 8 again when the model holds 8 assets or fewer, and when the designer changes the select `Model`.
- When the button goes away while it has the focus, the focus goes to the first enabled button of the section (`Import PNG` in the panel), or to the list when the section has no enabled button.
- The style guide group `long-lists` gets three specimens of a long asset list (closed, all shown, and 320 pixels wide). Its screenshots change.
- The Playwright tests of the import count the assets by the number in the header, because the section no longer draws each asset. A new Playwright test runs the test guide of this change on the server `--asset-list`.
- The README of `workbench-app` and the designer guide describe the limit of the section.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: the assets section shows the last 8 assets of a long model, with the control to show all, the state rules, and the focus rule.
- `wishem/design-system/component-catalog`: the asset list has the line of a long list, and the style guide group `long-lists` shows it.

## Impact

- `workbench-app`: `src/components/AssetList.tsx`, `src/components/AssetList.test.tsx`, `src/components/ProductPanel.tsx` (the `key` of the list), `src/components/ProductPanel.test.tsx`, `src/style-guide/sections/components/LongListSpecimens.tsx`, `tests/style-guide.spec.ts`, the screenshots `components-long-lists-{light,dark}.png`, the new file `tests/assets-section.limit.guide.spec.ts`, `tests/import.guide.spec.ts`, `tests/import-files.guide.spec.ts`, `tests/import-support.ts`, `tests/asset-list.limit.guide.spec.ts`, `playwright.config.ts` (the `testMatch` of the project `asset-list`), `README.md`.
- Docs: `nodejs/wishem/docs/designer-guide.md` (the paragraph of the assets section).
- No new package, no new dependency between packages, no new process, no new port, no model change, and no change of the agent or of a renderer.
