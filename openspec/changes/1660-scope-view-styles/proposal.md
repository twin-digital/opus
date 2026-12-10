---
issue: https://github.com/twin-digital/opus/issues/1660
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The stage and the workbench are one document. A `style` element of a product view applies to the whole page, so `button { background: red }` changes the buttons of the workbench, and `body { overflow: hidden }` stops the scroll of the page (finding F8 of the review #1613; #1635 closed only the boxes of the stage). The workbench CSS also applies to the content of a view, so a view that uses a class name of the workbench gets the style of the workbench.

## What Changes

- The picture element of the stage frame gets the attribute `data-stage-picture`.
- Each style rule of the workbench CSS is in `@scope (:root, [data-stage-workbench]) to ([data-stage-picture] > *)`. The workbench CSS does not apply to the content of a view. The picture element keeps its own classes. An element in the picture with `data-stage-workbench` (the error state of a view) keeps the workbench CSS.
- Each style rule of a `style` element in the picture is in `@scope ([data-stage-picture] > *)`. One `MutationObserver` on the picture does this through the CSSOM, before the next paint.
- Each style rule of a CSS file in the product views folder gets the same scope when the workbench process serves the file.
- `@font-face`, `@keyframes`, `@property`, `@import`, and the other top-level at-rules stay outside the scope, so that the fonts and the images of a view still load.
- The specification `wishem/workbench/stage` names what is scoped and what is not scoped.
- The style guide specimens of the run controls use inline styles for the picture content, because the workbench classes do not apply in the picture.
- The test guide of the milestone gets the steps. A screenshot test compares the workbench with a view that has the rules of the issue and with a view that has no rule.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/stage`: three new requirements. "The styles of a view apply only to the picture" gives the scope in both directions. "The global at-rules of a view stay global" and "The stage names the styles that are not scoped" give the limits. They cover the CSS of a view, which "The stage is a closed area" leaves out.

## Impact

- `@thrashplay/wishem-workbench-app` (private): `src/components/StageFrame.tsx`, a new module `src/components/stage-scope.ts`, a new file `vite.config.d/55-stage-scope.js`, `scripts/start.ts`, the style guide section of the run controls, the Playwright tests of the project `stage-fit`, and screenshot baselines that show a product view.
- `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`: a new section and a change of the limits.
- No new dependency. No change of a public API.
- Out of scope: a script of a view that changes the workbench document on purpose (`[WSH] Script security`), and an iframe for a product (#764).
