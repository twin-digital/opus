---
issue: https://github.com/twin-digital/opus/issues/1573
milestone: https://github.com/twin-digital/opus/milestone/48
---

# Proposal

## Why

The milestone Player input names "the controller of the player", but no code of Wishem reads a gamepad. In the hands-on test #1382, the agent wrote the poll, the dead zone, and the D-pad in a view, and each game must repeat that logic. A stick changes at each frame, so with no rule the record gets one input for each frame. The milestone is complete only with this item (owner, 2026-12-08).

## What Changes

- An action of the input map (#1572) gets the optional member `gamepad` next to its keys: buttons of the standard mapping (the D-pad is four of them), and for an axis or a direction a stick with a dead zone.
- Button names are positions (`FaceDown`, `FaceRight`, `DpadUp`, ...), as key names are positions. The guide gives the Xbox and the PlayStation label of each.
- A stick value goes through the dead zone, is scaled again from the edge of the dead zone to 1, and is cut to steps of 1/8. A small rule of hysteresis keeps a stick that shakes at the edge of a step from sending events.
- The order of the sources of an axis and a direction is: keys, then gamepad buttons (the D-pad), then the stick. The first source that gives a value that is not zero wins. A button action is `true` when one of its sources is pressed.
- A map with a gamepad source gives the boolean value `gamepad` in each event: `true` while the subsystem reads a gamepad.
- The player input subsystem of the page reads `navigator.getGamepads()` at each animation frame while its element holds the focus and the page is visible. It reads the connected gamepad with the standard mapping that has the lowest index. It does not read a gamepad with another mapping, and writes one warning line for it. It sends an event only when a value changes. When the gamepad goes away, the next event holds the released values of the gamepad and `gamepad` `false`.
- The rules of an input map (and so the check of the agent and the builder) refuse a button name that is not known, a stick that is not valid, a dead zone that is not from 0 to less than 1, a button or a stick in two places, empty gamepad sources, a dead zone with no stick, and the action name `gamepad` in a map with a gamepad source.
- A fake gamepad for the browser (`renderer-react/test-support/fake-gamepad.js`) drives the Playwright tests and the test guide.
- The fixture `input-map` of the sample product gets gamepad sources, the field `pad`, and the text `Controller ready` in its view.
- The guide topic `sidecars` gives the gamepad sources, the stick rule, and the value `gamepad`. The test guide of the milestone gets a step with a real controller, on the stage and in a build.
- Full screen from an action is not built (owner, 2026-12-08).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/renderer-html/input-map` (added by #1572): the gamepad sources of an action, their rules, the stick values, the order of the sources, the value `gamepad`, and the gamepad poll of the player input subsystem.
- `wishem/agent/input-map-tools` (added by #1572): the check names each problem of the gamepad sources.
- `wishem/agent/guide`: the topic `sidecars` gives the gamepad sources.
- `wishem/workbench/stage`: the stage reads the gamepad while it has the focus.
- `wishem/distribution/product-page`: the page of a build reads the gamepad after `Start`, and gives the same fields as the stage.
- `wishem/sample-product/model`: the fixture `input-map` has gamepad sources and the field `pad`.

## Impact

- `renderer-react`: `src/input-map.ts`, `src/player-input.ts`, the new file `test-support/fake-gamepad.js`, the README.
- `sample-product`: the fixture `input-map` (model, script, view, input map, `expected-fields.json`), the IDs, the tests.
- `agent`: tests of the check, the guide topic `sidecars`. No new code of the tools.
- `workbench-app`: a second scripted wish of the e2e mode `--input-map`, a Playwright test.
- `product-build`: a Playwright test of the page.
- `docs/milestones/player-input.md`, `docs/concepts.md`, `docs/glossary.md`.
- No new package, no new dependency between packages. This change needs #1572 on `main`.
