---
issue: https://github.com/twin-digital/opus/issues/2281
milestone: https://github.com/twin-digital/opus/milestone/58
---

# Proposal

## Why

The area `Workbench views` is at most 30 percent of the window height. In a window of 1280 by 720 pixels, the area is about 220 pixels high and scrolls. A panel with a preview (a form and a picture of up to 620 pixels) is not visible in it. The trial designer of run c02 needed one more wish to get a floating preview, and that preview then covered the controls of the page (#2282). A person must be able to give the views more height when the stage needs less room.

## What Changes

- The page gets a splitter with the name `Views height`, below the area `Workbench views`, across the full width. It shows while the area shows a view.
- ArrowDown and a drag down make the area higher. ArrowUp and a drag up make it lower. The reset (double click or Enter) removes the set height.
- A set height replaces the maximum height of 30 percent of the window height. With no set height, the area keeps the maximum of 30 percent.
- The range of the set height is 96 pixels to 70 percent of the window height, rounded down. The main area keeps at least 12rem: when the page has no room, the area of the views gives its height first.
- The page keeps the set height in the record `wishem.workbench.layout` (field `viewsHeight`). The record keeps `version` 1.
- A unit test and a UI test cover the height of the area. The UI test shows a panel of 448 by 512 pixels with no scroll after a drag of `Views height`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/page-layout`: the requirement "The area of the workbench views is bounded" changes (a set height replaces the 30 percent maximum). New requirements for the handle `Views height` and its range. The requirement "The page keeps its layout" adds the views height. The requirement "The layout with a keyboard and a screen reader" adds `Views height`.

## Impact

- `nodejs/wishem/workbench-app`: `src/Page.tsx` (the area of the views and the new splitter), `src/layout-store.ts` (field `viewsHeight` and its clamp), their unit tests, and `tests/dock-views.guide.spec.ts`.
- The screenshot baselines of the page in `tests/__screenshots__` change, because the built-in view `AppBar` is in the area and the handle shows. CI gives the new baselines.
- No new component and no new token. The page uses `Splitter` of `@thrashplay/wishem-ui` with no change.
- No package API changes.
