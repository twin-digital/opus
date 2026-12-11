---
issue: https://github.com/twin-digital/opus/issues/1977
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The final review of #1904 (PR 1960) found five Minor gaps in the input `set-asset-name` of `@thrashplay/wishem-core`. Two are gaps of the tests, one is a cost that the design does not permit, one is a noisy refusal, and one is a missing issue.

## What Changes

- A test pins the clear of a `Name` field that holds only spaces. A value of spaces is a value, so an empty name removes it. A spec scenario records this.
- The rename and the clear of `set-asset-name` do not check the whole model. Only the path that adds a component checks it.
- A hub test replays one record that holds two `set-asset-name` inputs and one `remove-asset` with `clear: true` (spec scenario "A replay").
- `set-asset-name` refuses an `ids.componentType` that a component type of the model has, with one problem `A component type has the ID "<ID>"` at the path `payload`, `ids`, `componentType`.
- The agent tool `removeAsset` with `clear` is not in this change. Its own issue is #2049.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/store`: the requirement "An empty name clears the name of an asset" gets a scenario for a value of spaces. A new requirement "The store refuses a type ID that exists in a name input" gives the refusal of a type ID that exists.

## Impact

- `@thrashplay/wishem-core`: `src/store.ts` (the handler `setAssetName`), `src/store.test.ts`, `src/store.write-check.test.ts`, `src/store.hub.test.ts`.
- No change of an API, a type, or a payload key. No new package and no new dependency.
