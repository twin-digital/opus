---
issue: https://github.com/twin-digital/opus/issues/917
milestone: https://github.com/twin-digital/opus/milestone/25
---

# Proposal

## Why

A change of a definition sets each live value of a running product construct back to its authored value. A real run of #874 (PR #891) showed this for the tools `addComponentType`, `addField`, `addComponent`, and `removeComponent`. A probe on `main` (a2242899) also showed it for `removeField`, `removeComponentType`, an undo of a wish, and a hand edit of a definition file. The designer loses the state of the game that the agent changes, and the agent must warn the designer first.

The cause is in the construct manager. It sends one `store/replace-model` when the definitions differ, or when an entity or an asset that the two models both hold gets or loses a component. `setField` and `addEntity` give inputs for parts of the model, so they keep the live values.

## What Changes

- The store gets the input `replace-definitions`. It replaces the definitions and keeps each value whose field did not change. It removes each value whose field the input removes or changes.
- The construct manager sends a change of the definitions as `store/replace-definitions`, and an added or removed component of a kept entity or asset as `store/add-component` or `store/remove-component`. Each other value keeps its live value. This applies to a change from the agent, from a client, from a hand edit of a file, from an undo, and to the changes that a step back sends again.
- `store/replace-model` stays for the changes that no tool makes: a new order of the entities, of the assets, or of the components, a component that keeps its ID and gets a different type, and an added component whose ID the earlier model holds.
- The guide topic `script-api` ("Live values") and the system prompt no longer tell the agent to warn the designer. They say that each change keeps the live values, and what a removed or a new field or component gets.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/store`: the input `replace-definitions`.
- `wishem/workbench/construct-manager`: a change of the definitions, and an added or removed component, keep the live values. Fewer changes send `store/replace-model`.
- `wishem/agent/guide`: the guide and the system prompt say that a change keeps the live values.

## Impact

- Code: `core/src/store.ts`, `construct-manager/src/product-changes.ts`, `agent/guide/script-api.md`, `agent/prompt/system.md`, and their tests and READMEs. New tests with real processes in `command` and `workbench-app`.
- No new package, process, relationship, or import. The architecture document does not change.
- Each Wishem package is private.
