---
issue: https://github.com/twin-digital/opus/issues/1643
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The review #1613 (finding F10) pressed Run and then the arrow keys, and nothing moved. The keys worked only after a click on the button of the player view. After #1572, the stage takes the keys at a click only when the product has an input map. A game that a person builds by hand has no input map at first, so the fault stays for that game. The owner asked for this change on 2026-12-08 (change 7 of #1613, marker issue #1634).

## What Changes

- With no input map, a click on a place of the stage that is not a control of a view moves the focus to an element of the picture that takes the focus: the element that had the focus last in the stage, or else the first one. The listener of the view then gets the keys.
- With no input map and no element that takes the focus, a click gives the focus to the stage frame. A note below the picture says that no part of the game takes the keys, and names the input map as the way to read the keys.
- The stage shows the focus look of #1572 while the focus is in the stage frame or in an element of the picture, in each mode.
- A click on a control of a view (a button, a text box) keeps its behavior. Tab reaches the stage and leaves it as before. Run does not move the focus. The stage adds no key rule of its own in this mode.
- A product with an input map keeps the behavior of #1572.
- The style guide gets the stage with the focus in the picture, and the stage with the note, in light and dark.
- A browser test runs two products with no input map: product A, whose view has a button that reads the arrow keys, and product B, whose view has no element that takes the focus.
- The test guide of the milestone (`docs/milestones/manual-game-creation-r1.md`) gives the steps.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/stage`: a click on the stage gives the keys to the game with no input map; the stage shows the focus look while the focus is in it; the requirement "A product with no input map works as before" gets the new focus rules.
- `wishem/design-system/component-catalog`: the stage frame shows the focus look in each mode; the style guide shows two new specimens.

## Impact

- `workbench-app`: `src/components/StageFrame.tsx` and its tests, the tests of `src/tools/RunTool.tsx`, the style guide section `RunControls.tsx` and its baselines, the e2e server mode `--stage-keys`, the fixture `tests/fixtures/stage-keys/`, the Playwright test `tests/stage-keys.guide.spec.ts`, the README.
- No new package, no new dependency, and no change of a public interface. `RunTool` needs no new prop.
- Out of scope (see the issue): the input map and the gamepad, the page of a build, the key code that each view repeats, and a click that selects an entity (F15).
