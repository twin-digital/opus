---
issue: https://github.com/twin-digital/opus/issues/1615
milestone: https://github.com/twin-digital/opus/milestone/23
---

# Proposal

## Why

The **Agreed** push rule of #954 says: "The push writes the bytes and each other field of the image component of the result that the target component also has, with the same name and type." In the plan of #974, the select step `Latest` pushes only `bytes`, because an item of a list holds only the hash, and a script cannot read the components of an asset. Thus a product image that the select step fills loses each other field of its candidate.

## What Changes

- The context of a handler and of a task gets the lookup `assetComponent(asset, componentType)`. It gives the first enabled component of a type in an enabled asset of the model of the script, with the values of its fields by the label of each field.
- In the topic `generators`, the image type of the product and the image type of the workbench each get the field `prompt` (`string`). The generator writes it into the image of each candidate.
- The requirement of `target` of the select step `Latest` names `bytes` and `prompt`. `Latest` reads the image component of the candidate of the selected item with `assetComponent`, and pushes `bytes` and each other name of its requirement.
- The topic gives the rule of the push of a select step: the requirement of `target` names `bytes` and each other field that the image type of the candidate and the image type of the product both have, with the same name and type. An item with no candidate, or a candidate with no image component or with other bytes, pushes only `bytes`. The target keeps its other fields.
- The topic `script-api` names the new lookup.
- The test with real processes of the example checks the prompt of the product image after a `generate`, after a hand edit that drops an item, and after a hand edit that adds an item with no candidate.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/scripts/script-contract`: a new requirement for the lookup of a component of an asset.
- `wishem/agent/guide`: the topic `generators` gives the push of each shared field by the select step, and its example pushes the prompt of the image.

## Impact

- Packages: `@thrashplay/wishem-scripts` (the lookup), `@thrashplay/wishem-update` (the lookup in the task context), `@thrashplay/wishem-agent` (the topics `generators`, `script-api`, and `tasks`, their tests), `@thrashplay/wishem-workbench-app` (the test with real processes, its README), and each dependent of `scripts`. All are private.
- No new package, process, or relationship. No change of the model, of a field type, or of a tool.
- Depends on #974 (and so on #1258): this change edits the topic, the example, and the test that #974 changes.
