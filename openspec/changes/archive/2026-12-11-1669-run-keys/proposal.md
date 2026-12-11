---
issue: https://github.com/twin-digital/opus/issues/1669
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The review #1613 (finding F15) found that no key starts, pauses, or steps the product. A person must click a button of the run bar. To pause a game that has the keys, the person must move the pointer away from the stage. The marker issue is #1634.

## What Changes

- Ctrl+P presses Run when the product does not run. Else it presses Pause or Resume. Ctrl+Shift+P presses Stop.
- F10 presses Step. Ctrl+F10 presses Step back. Shift+F10 is the menu key of the browser, so it is not a run key.
- The page prevents the default action of Ctrl+P, so no print dialog opens while the page shows the run controls.
- The keys act at each place of the page, also while the stage has the focus. They do not move the focus, so the keys of the game go to the game after Resume.
- In a text box, only Ctrl+P acts. The workbench has no other code editor: the code of a script is in a text box.
- A key for a control that is disabled does nothing.
- Space is not a run key: a game uses Space, and Space presses the button that has the focus.
- Each button of the run bar names its key in its tooltip (the `title` attribute), and has `aria-keyshortcuts`.
- A browser test does the acceptance criteria. The test guide of the milestone gives the keys.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/run-controls`: keys press the run controls; the keys act at each place of the page, with the text box rule; each control names its key.

## Impact

- `workbench-app`: a new module `src/tools/run-keys.ts`, `src/tools/RunTool.tsx`, `src/components/RunBar.tsx`, and their tests; the e2e server mode `--run-keys`, the Playwright test `tests/run-keys.guide.spec.ts`, the README section "Run controls and stage".
- `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`: a section of the test guide.
- No new package, no new dependency, and no change of a public interface.
- Out of scope (see the issue): keys that the person can change.
