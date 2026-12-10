---
issue: https://github.com/twin-digital/opus/issues/1842
milestone: https://github.com/twin-digital/opus/milestone/29
---

# Proposal

## Why

In the proof of #957, the agent wrote the workbench view of a PixelLab generator. The view had a bold text in place of a title, its own labels and number inputs, its own checkbox, and inline styles for the layout. It used no `Panel`, no `Field`, and no `Checkbox` of the toolkit `@thrashplay/wishem-ui`. On the page, the view had no frame and no spacing, and it did not look like the other panels of the workbench.

The cause is in the guide. The topic `view-api` says that a workbench view can import the toolkit, but it does not list the components and it gives no rule to use them. The examples of the guide use only `Badge`, `Button`, `TaskStatus`, `TextInput`, and `Thumbnail`. When a wish needs a control that the examples do not show, the agent writes its own element.

## What Changes

- The topic `view-api` gets the section "The toolkit of a workbench view". It lists each component of the toolkit with its use and its main props. It gives the rules of a workbench view: one `Panel` with a title as the root, one `Field` for each control with a label, a component of the toolkit for each control, utility classes with the token names for the layout, no `style` prop, and no raw colour.
- The workbench examples of `view-api` follow these rules.
- The system prompt tells the agent to follow the section for each workbench view.
- The view example of the topic `generators` uses `Panel`, `Field`, and a number input for the batch size.
- A test checks each workbench view example of the guide against the rules. A test draws the view example of `generators` and checks its roles and its inputs.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/guide`: the guide gives the toolkit and the rules of a workbench view, the system prompt points to them, and each workbench view example follows them.

## Impact

- `@thrashplay/wishem-agent` (private): `guide/view-api.md`, `guide/generators.md`, `prompt/system.md`, and their tests.
- `@thrashplay/wishem-workbench-app` (private): one new unit test that draws the view example of `generators`.
- No change to the code check, the page, or the toolkit. A view that a person or the agent wrote before stays valid.
