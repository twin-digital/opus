---
issue: https://github.com/twin-digital/opus/issues/878
milestone: https://github.com/twin-digital/opus/milestone/25
---

# Proposal

## Why

The designer can make a wish in the wish box (#877), but cannot see a component type, its script, or the wish that the script comes from. The brief #870 (Result 3 to 5) needs a panel for one component type, with a stored wish that the agent makes the script from, and a status that shows when a person edited the code by hand.

## What Changes

- **The stored wish.** A script sidecar can hold `wish` (`{ text, by }`, where `by` is `designer` or `agent`) and `wishCode` (the code mark of the code that a wish wrote last). A sidecar with no such keys stays correct.
- **The code mark.** Each `writeScript` of a wish writes `wishCode`, the mark of the stored wish and the code. The status of a script comes from the sidecar and the code, so a restart keeps it. `From wish` shows only when the code was written for the current stored wish. The sample product holds a stored wish for `Color`.
- **The wish of a component type.** A wish with the place `component-type` carries the text of the stored wish. The agent subsystem refuses a type that the model of the target does not have. It writes the text into the sidecar of the script of that type as the wish of the designer, as an input of the wish, so one undo restores the earlier wish. For a type with no script, the first `writeScript` for that type in the wish writes it.
- **The wish of the agent.** `writeScript` takes an optional `wish`. The tool accepts it only in a wish from the wish box, only for a component type that a live input of the same wish added, and never over a wish of the designer. The guide and the system prompt tell the agent when to give it.
- **The component type panel.** The label of each component type in the inspector is a button that opens the panel. The panel shows the label, the fields (read-only), the script with its file path and its status (none, from wish, hand-written, error), the views, and the number of entities that use the type. It has the tabs **Wish** and **Code**. **Wish** shows the stored wish in a prompt box with the button `Make a wish`. A change of the text does not start the agent; the button sends the wish. **Code** shows the read-only code with its file path. Each text shows as plain text.
- **The send label** is `Make a wish`, the label of the prompt box of W1, not `Make it` of the sketch in #870 (see `design.md`, D1).
- **The tabs component** is new, and the style guide shows it and the panel in each state, with screenshot and axe tests.

## Capabilities

### New Capabilities

- `wishem/workbench/component-type-panel`: The component type panel of the workbench page: how it opens and closes, what it shows, the status of the script, the tabs **Wish** and **Code**, the send of a stored wish, and plain text.

### Modified Capabilities

- `wishem/scripts/script-contract`: The stored wish and the code mark in a script sidecar.
- `wishem/agent/code-write`: `writeScript` writes the code mark, takes the argument `wish` with its rules, and writes the wish of the designer in a wish of a component type.
- `wishem/agent/agent-subsystem`: A wish of a component type checks the type and stores the wish of the designer at its start.
- `wishem/agent/guide`: The system prompt and the guide give the two places of a wish and the stored wish.
- `wishem/agent/tool-server`: `readScript` finds a hand edit of the code with a sidecar-only input of a wish, and after a restart.
- `wishem/workbench/product-panel`: The label of a component type in the inspector opens the component type panel.
- `wishem/design-system/component-catalog`: The inspector with a type button, the tabs component, and the components of the component type panel in the style guide.

## Impact

- `@thrashplay/wishem-scripts` (private): `StoredWish`, `parseStoredWish`, `codeMark`, `wishCodeMark`, `STORED_WISH_LIMIT` in the root entry.
- `@thrashplay/wishem-sample-product` (private): the stored wish of `Color`.
- `@thrashplay/wishem-agent` (private): `writeScript`, `readScript`, `WishSession.storeWish`, the agent subsystem, the system prompt, and the guide topics `sidecars` and `workbench-and-product`.
- `@thrashplay/wishem-workbench-app` (private): `Tabs`, `ComponentTypePanel`, `ComponentTypeTool`, the type button of the inspector with its style guide specimens, `Page.tsx`, the style guide, the e2e mode `--type-panel`, and the tests.
- `@thrashplay/wishem` (private): dependent.
- No new package, no new process, no new dependency between packages, and no change of the container level.
- Not in this change: an editor for code or for fields in the panel (#872), the history of the versions of a behavior (#481).
