---
issue: https://github.com/twin-digital/opus/issues/1689
milestone: https://github.com/twin-digital/opus/milestone/34
---

# Proposal

## Why

In the product panel, the closed select of an `asset` field shows the text of the asset: its label, `·`, and its short ID. A long label pushes the short ID out of the select, and the ellipsis of #1746 cuts it. Two assets with the same label then look the same. The names of #1434 make long labels more frequent. This change does #1689 and its follow-up #1749 (one select, one change).

## What Changes

- The closed select of an `asset` field shows the label and the short ID as two parts. The label is cut with an ellipsis when it does not fit. The short ID is a mono label in `fg-muted` and is never cut, in a select of 128 pixels or more. In a narrower select, the layer clips the short ID at its own edge, off the native arrow.
- The open list, the value of the select, its accessible name, and its accessible value do not change. Each option keeps the full text `<label> · <short ID>`.
- A value that is not an option, or a value that is not valid, keeps the text of the native select.
- The style guide specimen "Field row, asset, long name" shows the short ID, in a box of 384 pixels (a select of about 278 pixels).
- The same display applies to a value that a wish set (an agent tool writes the field) and to a value that a person selected or edited by hand. The agent tools and their texts do not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: a new requirement for the short ID in the closed select of an `asset` field.
- `wishem/design-system/component-catalog`: the requirement "The field row of an asset field" gets the look of the two parts and the specimen of a long label.

## Impact

- `@thrashplay/wishem-workbench-app`: `src/components/FieldRow.tsx` and its test, the specimen in `ProductPanelSpecimens.tsx`, `tests/style-guide.spec.ts`, `tests/import.guide.spec.ts`, and the baselines of the group `product` of the style guide.
- No change of an API, a stored format, a process, or a package dependency. No change of the architecture.
