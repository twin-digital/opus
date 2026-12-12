---
issue: https://github.com/twin-digital/opus/issues/1436
milestone: https://github.com/twin-digital/opus/milestone/34
---

# Proposal

## Why

A `component` field cannot require a field of its target when the label of that field has a space, for example `Tile size`. The `name` of a requirement item must be a prop name (a letter, then letters and digits). A component meets an item only when the label of a field is equal to the `name`, character for character. So no `name` can match the label `Tile size`, and a script cannot read that field through `ref`. In the hands-on test of #1382, the agent wrote an empty script `Room.ts` only to give names to the fields. That script does not help: a requirement does not use the prop map of the target.

## What Changes

- A requirement item also matches a field whose prop name is equal to the `name`. The prop name of a label is the name that a sidecar gets for it: `Tile size` gives `tileSize`. A field whose label is equal to the `name` still comes first.
- This rule applies in each place that checks a requirement: the validation of a model (its warnings), `ref` and `through` of a script, the `query` tool, and the component picker of the workbench.
- A label in a different case can now match. The `name` `image` matches the label `Image`, because the prop name of `Image` is `image`.
- The guide topics `model-contract` and `script-api` and the descriptions of the tools `addField` and `addComponentType` give the rule with the example `Tile size` and `tileSize`. `script-api` says that the target of a reference needs no script and no sidecar.
- This applies to work with wishes (the agent) and to work by hand (a person who writes a script, or selects a target in the workbench).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/model`: a component meets a requirement item through the label or through the prop name of the label.
- `wishem/agent/guide`: the guide gives the name of a requirement for a label with a space, and says that a target needs no script.

## Impact

- `@thrashplay/wishem-core`: `meetsRequirement` in `src/references.ts`.
- `nodejs/wishem/docs/concepts.md` (the text with the label **Agreed**, "Component references"), `nodejs/wishem/core/README.md`, `nodejs/wishem/docs/glossary.md`: the text of the exact match changes. The change of the Agreed text is recorded in design.md D3.
- `@thrashplay/wishem-agent`: `guide/model-contract.md`, `guide/script-api.md`, tool descriptions in `src/mcp.ts`.
- `@thrashplay/wishem-update`, `@thrashplay/wishem-workbench-app`: new tests only; their behavior changes through core.
- Each dependent of core gets a patch changeset. All packages are private.
