---
issue: https://github.com/twin-digital/opus/issues/1572
milestone: https://github.com/twin-digital/opus/milestone/38
---

# Proposal

## Why

The keys of the player are not values that a script reads. After #1446, an event carries values, but each view must read the keys, keep the held keys, filter the key repeat of the system, and send the values. The agent writes this logic again in each view, and the view gets the keys only while one of its elements has the focus. No file lists the keys of a game, so the designer cannot read or change them in one place. The milestone Player input is complete only with this item (owner, 2026-12-08).

## What Changes

- A new kind of sidecar, the **input map**: the file `views/<Name>.input.json` in the product views folder. It names a component type, the name of one custom event, and the keys of each action. An action is a button (a boolean), an axis (`-1`, `0`, or `1`), or a direction (the two values `<action>X` and `<action>Y`, with the length 1 on a diagonal).
- A new **player input subsystem** of the page in `renderer-react`. It reads the keys while its element has the focus, and sends one `update/send` with the values of each action to each enabled component of the component type, only when a value changes. A key repeat sends nothing. When the focus leaves, it sends the released values one time. A key of the input map does not scroll the page. Each other key keeps its behavior.
- The **stage** of the workbench reads the input maps from the part `product-code` and takes the keys while it has the focus. It shows the focus look of a text control while it takes the keys.
- The **page of a product build** holds the input maps of the product in its bundle, and takes the keys after `Start`. The builder refuses an input map that is not correct.
- The **agent** gets the tools `readInputMap`, `checkInputMap`, and `writeInputMap`. A write checks first and writes nothing when the check finds a problem. The check names each problem: a component type that does not exist, a key name that is not valid, an action name that is not a valid name of a value, more than 16 values, and an event name with no handler in the script.
- The guide topics `sidecars` and `view-api`, and the rule for a player input in the system prompt, tell the agent to put keys into an input map, not into a view. The guide gives the form of the values for a `send` step of `playTest`.
- The sample product gets the fixture `input-map`: a component type `Runner` with the fields `moveX`, `moveY`, `sword`, `swings`, and `x`, its script, a view, and an input map.
- The test guide of the milestone (`docs/milestones/player-input.md`), `concepts.md`, and the glossary give the input map.
- Full screen from an action is not built (owner, 2026-12-08). The gamepad is the next issue (#1573).

## Capabilities

### New Capabilities

- `wishem/renderer-html/input-map`: the file of an input map, its rules, the values of the actions, and the player input subsystem of a page.
- `wishem/agent/input-map-tools`: the tools `readInputMap`, `checkInputMap`, and `writeInputMap`, and the problems of the check.

### Modified Capabilities

- `wishem/workbench/stage`: the stage takes the keys of the input maps while it has the focus.
- `wishem/distribution/product-page`: the page of a build takes the keys of the input maps after `Start`.
- `wishem/distribution/product-build`: a build holds the input maps, and the builder refuses one that is not correct.
- `wishem/agent/tool-server`: the list of the tools has the three input map tools.
- `wishem/agent/guide`: the topics `sidecars` and `view-api`, and the system prompt, give the input map; the guide gives the values of a `send` step.
- `wishem/design-system/component-catalog`: the stage frame has the look "taking keys", and the style guide shows it.
- `wishem/sample-product/model`: the sample product holds the fixture `input-map`.

## Impact

- `renderer-react`: new modules `input-map.ts`, `player-input.ts`, and `use-player-input.ts`, and their exports.
- `workbench-app`: `RunTool`, `StageFrame`, the style guide, the e2e server mode `--input-map`, and a Playwright test.
- `product-build`: `page-config.ts` (a virtual module of the input maps), `build-product.ts` (the check of the input maps), `ProductPage`, and a Playwright test.
- `agent`: the code checker gives the handler names of a script, three new tools, the guide, the system prompt.
- `sample-product`: the fixture `fixtures/input-map/` and a replay test.
- No new package and no new dependency between packages. The part `code` of `core` already accepts `views/<Name>.input.json`.
