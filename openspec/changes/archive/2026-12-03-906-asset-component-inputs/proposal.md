---
issue: https://github.com/twin-digital/opus/issues/906
milestone: https://github.com/twin-digital/opus/milestone/26
---

# Proposal

## Why

An asset has the same form as an entity (#894, **Agreed**): an ID and an ordered list of components. The inputs of the store for the definitions and the components of #874 act only on the entities. Thus no input can add a component to an asset or remove one, and no input can remove a field that a component of an asset holds. The milestone `[WSH] Assets` needs these inputs for the asset tools of the agent (#901) and for an undo of a change of an asset.

## What Changes

- `add-component` can hold `asset`, the ID of an asset, in place of `entity`. The store adds the component to that asset, with the rules for an entity. A payload with both keys is refused.
- `remove-component` removes a component of an entity or of an asset. A component ID that no entity and no asset has gives the problem `No component has the ID "<ID>"`.
- `remove-field` also removes the value of the field from each component of that type of an asset, in the same step.
- `remove-component-type` gives one problem for each component of that type of an asset, in the form of the problem for a component of an entity.
- The README of `core` describes the four inputs for an asset.
- The agent: the tool `removeComponent` removes a component of an asset too. Its description and the guide topic `model-contract` say which tools find a component of an asset.
- An automated test of the test guide runs the four inputs through the link of the `wishem` command, with the asset files on the disk and a rewind.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/store`: the requirements "An input adds a component to an entity", "An input removes a component", "An input removes a field from a component type", and "An input removes a component type" also apply to the assets.

## Impact

- `@thrashplay/wishem-core`: `core/src/store.ts` (the four inputs, `AddComponentPayload`), its tests, `README.md`.
- `@thrashplay/wishem-agent`: the description of `removeComponent` (`src/mcp.ts`), `guide/model-contract.md`, a test.
- `@thrashplay/wishem-command`: one new test file of the test guide. No code change.
- No new package, process, dependency, or persisted entity. The architecture document does not change.
