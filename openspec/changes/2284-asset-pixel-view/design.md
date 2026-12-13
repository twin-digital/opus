# Design

## Context

See proposal.md, "Why".

- `workbench-app/src/components/EntityInspector.tsx` draws the inspector of an entity and of an asset. For an asset it gets the prop `asset` (`AssetHeaderProps`: `hash`, `bytesUrl`, `entry`, `uses`) and draws `<AssetHeader {...asset} />` above the check box `Asset enabled`.
- `AssetHeader.tsx` draws the large `Thumbnail` of `@thrashplay/wishem-ui` (128 pixels, `object-contain`, `image-rendering: pixelated`) and the rows `Media type`, `Size`, and `Uses`. `entry` is the `ByteEntry` of the hash (`mediaType`, `size`, and for a known picture size `width` and `height`).
- The in-flight change `1907-asset-row-actions` has a MODIFIED delta of "The header of the asset inspector" and changes `AssetHeader.tsx` (the button `Replace image`).
- The design trial (run c02) failed a try by an error of 1 pixel. The designer reads the page only from screenshots, and the designer driver has no hover command (pilot report c02, F2, requests 3 and 5).
- No open issue of the type `Bug` touches the pixel view, the thumbnail, or the asset header. The open bug #2234 (a script stays stopped after an asset is removed) touches a different behavior, and this change does nothing about it.

## Goals / Non-Goals

**Goals:**

- One screenshot of the inspector of an asset gives the exact column and row of each pixel of its image.
- The pixel view uses the data that the header already gets. It adds no read of a part and no input.

**Non-Goals:**

- A readout of the pixel under the pointer (option B).
- A rule in the agent guide for the preview of an image in an agent-made tool panel (option C). It is a possible follow-up.
- A pixel view of an image larger than 64 × 64 pixels, a zoom control, a checkerboard for transparent pixels, and a pixel view in a field row.

## Decisions

### D1: A numbered pixel grid in the asset inspector (option A)

The plan rulings of #2284 (R1, R3) chose option A. The owner does not decide (R3), and this record is the decision for the review issue.

- **A (chosen):** a pixel view with a numbered grid in the inspector of an asset. One screenshot shows each pixel with its column and row number. It also gives one exact view of each asset when an agent-made tool panel has a poor preview. A test can read the numbers and the positions.
- **B (rejected):** a readout of `x`, `y` under the pointer. The designer of the trial reads the page only from screenshots, and the designer driver has no hover command. B does not help the case that failed.
- **C (rejected for this change):** a guide rule for the preview of an image in an agent-made panel. It is a rule for the agent, not a view of the page, and the page cannot test it. The issue asks that the page shows the position and that a test covers it.

### D2: ADDED requirements, no MODIFIED requirement

The spec deltas only add requirements (ruling R2). The change `1907-asset-row-actions` already has a MODIFIED delta of "The header of the asset inspector", and a second MODIFIED delta of the same requirement makes the archives clash. The pixel view is a sibling of the header in `EntityInspector`, not a part of `AssetHeader`, so the code of the two changes also stays apart.

### D3: Always shown, with no button

R2 permits a view below the header or a quiet button `Pixel view`. The view is always shown: a screenshot after the selection shows it with no click, and the designer driver does no extra step. The cost is height: a 48 × 48 image at zoom 8 is 384 pixels high. The zoom cap of D4 limits the height.

### D4: The zoom

`z = min(32, floor(areaWidth / width), floor(512 / height))`, and `z = 4` when that is less than 4. The cap 32 keeps a 2 × 2 image at 64 pixels. The height limit 512 keeps a tall image short. The minimum 4 keeps each pixel and each line visible. When `4 × width` does not fit, the grid area scrolls in itself (`overflow-x: auto`), and the page does not. With the limit of D5 this is rare: at a viewport of 390 pixels the grid area is about 330 pixels, so a 64-pixel image gets `z` 5.

`areaWidth` is the width of the grid area: the inner width of the pixel view less the column of row numbers. The component measures it with a `ResizeObserver`. A test can give a fixed value with the prop `areaWidth`.

### D5: The limit of 64 × 64 pixels

An image with a width or a height above 64 shows the size text and `The pixel view shows images up to 64 × 64 px.` At 64 pixels and `z` 4 the grid is 256 pixels wide, which fits the inspector at a viewport of 390 pixels. The sprites of the trial and of the sample product are 64 pixels or smaller. The indexes then have at most 2 digits, so the column of row numbers has a fixed width of 2 characters.

### D6: The numbers

Step: 1 for `z` ≥ 20, 4 for `z` 5 to 19, 8 for `z` 4. With these steps, two adjacent numbers are at least 20 pixels apart, and a number of 2 digits needs about 14 pixels. The first and the last index always get a number. A multiple of the step that is less than half a step from the last index gets no number, so two numbers do not touch (example: 34 columns at `z` 4 give `0 8 16 24 33`). The numbers are 0-based, the same as the `x` and `y` of a pixel position in the image, and each number is centered on its column or row.

### D7: The grid draws an `img` and an SVG of lines

The grid is an `img` of the bytes URL at `width × z` by `height × z` pixels with `image-rendering: pixelated`, with an SVG on top that draws `width − 1` vertical and `height − 1` horizontal lines of 1 pixel in `control-border`, at each boundary `k × z`. The outer edge is the border of the grid in `line`. An `img` keeps the rule of the thumbnail: the page loads the bytes only as an image, and an SVG with a script does not run it. A canvas is not used: it adds no value for drawing, and the lines in an SVG are easy to count in a test.

### D8: The size comes from the byte index

The width and the height come from `entry` of the hash, the same entry that the header reads for `Size`. A new hash gives a new entry and a new grid with no reload. With no entry or no width, the view shows `size unknown`: the view does not guess the size from the loaded image. The requirement "The header reads one entry of the byte index" stays true, because the view uses the same prop and makes no other read.

### D9: The states follow the thumbnail

The view has the states of the thumbnail (loading, shown, not shown, no image) and two more: size unknown and too large. A new pair (`hash`, `bytesUrl`) starts the load again with a new `img`, so a new link loads a failed image again. The prop `initial` (`loading`, `not-shown`, `held`) is for the specimens, as for `Thumbnail`. No image and size unknown, and too large, request no bytes.

## UI

The look follows option A of D1. The pixel view is a new component of `workbench-app`. It reuses the tokens and the mono label style of the terms of `AssetHeader`. No existing component fits: the thumbnail scales to a fixed square and has no numbers.

```
┌ inspector of the asset ───────────────────────────────────┐
│ dot-8                                                     │
│ A_1FFFFFFF-0000-4000-8000-000000000001                    │
│ ┌────────┐  MEDIA TYPE image/png                          │
│ │ thumb  │  SIZE       8 × 8 px                           │
│ │ 128 px │  USES       0 uses                             │
│ └────────┘                                                │
│ PIXEL VIEW  8 × 8 PX                                      │
│      0   1   2   3   4   5   6   7                        │
│    ┌───┬───┬───┬───┬───┬───┬───┬───┐                      │
│  0 │   │   │   │   │   │   │   │   │                      │
│  … │   │   │   │   │   │   │   │   │                      │
│  7 │   │   │   │   │   │ ■ │   │   │                      │
│    └───┴───┴───┴───┴───┴───┴───┴───┘                      │
│ [x] Asset enabled                                         │
│ Image  …                                                  │
└───────────────────────────────────────────────────────────┘
```

- **Label row:** `Pixel view` and `<width> × <height> px` as mono labels in `fg-muted` (the class of the terms of `AssetHeader`).
- **Grid:** on `ground`, border 1 pixel in `line`; lines in `control-border`; transparent pixels show `ground`.
- **Numbers:** mono labels in `fg-muted`; the column numbers in a row above the grid, the row numbers in a column of 2 characters at the start edge, right-aligned.
- **Texts in place of the grid:** `no image`, `not shown`, `size unknown`, and the limit text, as UI text in `fg-muted`.
- **States:** loading (the grid box at its size, the image invisible), shown, no image, not shown, size unknown, too large; light and dark mode. No disabled or error state: the view takes no input.
- **Narrow viewport:** at 390 pixels the view has the full width of the inspector; `z` falls to fit, at least 4; the page needs no horizontal scroll.
- **Keyboard and focus:** the view has no control and is not in the Tab order. When the grid area scrolls (D4), the scroll area is a `region` with the name `Pixel view` and `tabindex` 0, so a keyboard can scroll it. A screen reader reads the label and the size text; the `img` has `alt=''`, and the SVG and the numbers are `aria-hidden`.

Style guide additions (section `components-assets`, file `AssetSpecimens.tsx`): "Pixel view" (48 × 48), "Pixel view, two pixels" (2 × 2), "Pixel view, large image" (entry 128 × 64, no load), "Pixel view, no image", "Pixel view, not shown" (`initial` `not-shown`), "Pixel view, size unknown" (no entry), and "Pixel view, narrow" (48 × 48 in a box of 358 pixels with the test ID `pixel-view-narrow`). The specimens "Inspector, an asset" and "Inspector, an asset, no image" also show the pixel view, so their screenshots change.

## Interfaces

All in `@thrashplay/wishem-workbench-app` (private). Nothing is exported from a package.

```ts
// src/components/pixel-view.ts
export const PIXEL_VIEW_LIMIT = 64
/** The zoom of D4. */
export const pixelZoom: (width: number, height: number, areaWidth: number) => number
/** The step of D6: 1, 4, or 8. */
export const labelStep: (zoom: number) => 1 | 4 | 8
/** The numbered indexes of D6, in order, for `count` columns or rows. */
export const pixelLabels: (count: number, zoom: number) => number[]

// src/components/PixelView.tsx
export interface PixelViewProps {
  hash?: string
  bytesUrl: (hash: string) => string
  entry?: ByteEntry
  /** For a specimen, as for `Thumbnail`. Default: `loading`. */
  initial?: 'loading' | 'not-shown' | 'held'
  /** A fixed width of the grid area in pixels. With none, the component measures it. */
  areaWidth?: number
}
export const PixelView: (props: PixelViewProps) => JSX.Element
```

Test hooks of `PixelView`: `data-pixel-view` on the root, `data-pixel-zoom="<z>"` on the grid, `data-pixel-col="<i>"` and `data-pixel-row="<i>"` on each number, `data-pixel-line="col"` and `data-pixel-line="row"` on each line.

`EntityInspector` draws `<PixelView hash={asset.hash} bytesUrl={asset.bytesUrl} entry={asset.entry} />` directly after `<AssetHeader {...asset} />`. `AssetHeaderProps` does not change.

## Examples

The inspector of the asset `dot-8` (8 × 8 pixels, a red pixel at `x` 5, `y` 7) in a grid area of 400 pixels: `z` 32, the label row `PIXEL VIEW  8 × 8 PX`, the column numbers `0 1 2 3 4 5 6 7`, the row numbers `0` to `7`, 7 vertical and 7 horizontal lines, and the red square at left 160 to 192 and top 224 to 256 in the grid.

The same asset after a save of a 80 × 16 image in its file: `PIXEL VIEW  80 × 16 PX` and `The pixel view shows images up to 64 × 64 px.`, with no grid.

## Package Impact

| Package                            | Published or private | Bump  | Why                                                             |
| ---------------------------------- | -------------------- | ----- | --------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app` | private              | minor | The pixel view in the inspector of an asset and its specimens.  |
| dependents of `workbench-app`      | private              | patch | The gate of the changesets asks each dependent for a changeset. |

The dependents are those that `review-gate.mjs` names (for example `@thrashplay/wishem-docs-check`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-workbench-archive`). The designer guide is not in a package. Two changesets: one for the pixel view (`workbench-app`, minor), and one for the dependents (patch).

## Rules of the tests

- Write each test first and show its failing run in the report, before the code.
- `src/components/pixel-view.test.ts` tests `pixelZoom`, `labelStep`, and `pixelLabels` with each value of the scenarios of "The zoom of the pixel view" and "The numbers and the lines of the pixel view", plus the edges: `z` 20 and 19, `z` 5 and 4, a width of 1, and a width of exactly 64.
- `src/components/PixelView.test.tsx` uses Testing Library in the form of `AssetHeader.test.tsx`, with a fixed `areaWidth`. It checks the label, the size text, the numbers, the count of lines, each text state, that no state other than loading and shown has an `img`, and that a new `hash` and `entry` change the grid with the same root element.
- The specimens get an entry in a specimen test (`ProductPanelSpecimens.test.tsx` form) and the axe test of the style guide. Only CI compares screenshots; the task takes the new baselines from the CI run of its pull request (`ci-baselines.mjs`).
- The browser test `tests/pixel-view.guide.spec.ts` follows the margin rule: each limit is at least 3 times the expected time, each wait has its own limit below the test timeout, and no process stays after a pass or a failure (`endServer`, `runEach`, as `tests/asset-select.guide.spec.ts`). It starts its own server with `--asset-list` on the port name `pixel-view` (`tests/e2e-urls.ts`), and has the project `pixel-view` in `playwright.config.ts`. Each hand edit writes a temporary file and renames it. Each changed picture has a different size from the picture before it. The implementer runs it 5 times: 3 plain, 2 with `under-load.mjs`.

## The test guide

The expected results are the results after the change. Each step uses the root of the worktree and Node.js 26. The fixtures are in `nodejs/wishem/workbench-app/tests/fixtures/pixel-view/`: `dot-8.png` (8 × 8, white, one red pixel at `x` 5, `y` 7), `grid-48.png` (48 × 48, a checkerboard of 8-pixel squares in two greys), and `wide-80.png` (80 × 16, one color). The automated test is `nodejs/wishem/workbench-app/tests/pixel-view.guide.spec.ts`.

1. Run `node nodejs/wishem/workbench-app/scripts/e2e-server.ts --asset-list --port <a free port that is not in docs/flow/ports.md>`. Result: the line `wishem: workbench at http://127.0.0.1:<port>`, and a line `e2e-server: new folder <path>` whose folder starts with `.e2e-asset-list-product-`. That folder is `<product>`.
2. Open the page. Press `Import images` and select `dot-8.png`. Select the item `dot-8`. Result: below the header, the inspector shows `PIXEL VIEW` and `8 × 8 PX`, the column numbers `0` to `7`, the row numbers `0` to `7`, 7 lines in each direction, and the red square below the column number `5` and beside the row number `7`.
3. Copy `grid-48.png` to `<product>/assets/dot-8.png.tmp` and rename it to `<product>/assets/dot-8.png`. Result, with no reload: `48 × 48 PX`, the first column number `0` and the last `47`, each other number a multiple of 4 or 8, the grid width a multiple of 48 and at least 192 pixels, and the `img` with `naturalWidth` 48 and `image-rendering` `pixelated`.
4. Do the same with `wide-80.png`. Result: `80 × 16 PX` and `The pixel view shows images up to 64 × 64 px.`, and no grid.
5. Do the same with `grid-48.png`. Set the window to 390 by 844 pixels. Result: the full grid and the column number `47` are in the inspector, and the page has no horizontal scroll (`scrollWidth` equals `clientWidth` of the document).
6. Stop the server with Ctrl+C. Result: the process ends. Remove the folders that the `e2e-server: new folder` lines name.

Steps 1 to 6 are the browser test. The start of the server needs no hold point, because no signal or event comes during the start. The test checks that the page did not reload in steps 3 to 5 (a flag on `window`, as step 6 of `asset-select.guide.spec.ts`).

## Risks / Trade-offs

- [The height of the inspector grows by up to about 540 pixels] → the caps of D4. The fields stay one scroll away. A fold button is a possible later change.
- [A merge conflict with `1907-asset-row-actions` in `EntityInspector.tsx`] → the pixel view is one added line after `<AssetHeader>`; the second change to merge rebases.
- [Lines in `control-border` have low contrast on some pixel colors] → the lines are 1 pixel and do not cover the color of a cell; the numbers, not the lines, give the position.
- [Images above 64 × 64 pixels get no grid] → the limit text says it. A larger limit needs a zoom control or a crop, which is not in the scope.
- [The size comes from the byte index, not from the loaded image] → the same source as `Size` of the header, so the two never disagree.
