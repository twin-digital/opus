---
issue: https://github.com/twin-digital/opus/issues/1653
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A row of the product panel keeps a text that is not saved after the focus leaves the field. The designer then sees a value that the model does not have.

## What Changes

- A text field with no focus shows the value of the model.
- The alert of the row then names the text: `"<text>" is not saved.` and the reason.
- The next edit of the field, or Escape, removes the alert.

## Capabilities

### Modified Capabilities

- `wishem/workbench/product-panel`: the state of a row after a text is not saved.

## Impact

The component `FieldRow` of `@thrashplay/wishem-workbench-app`, and its style guide specimens.
