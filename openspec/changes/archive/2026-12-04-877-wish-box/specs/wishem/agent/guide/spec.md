# Spec Delta

## ADDED Requirements

### Requirement: The system prompt and the guide give the tool reply

The system prompt and the topic `workbench-and-product` SHALL tell the agent to call `reply` after its last change, with each change and its target and each assumption, and to call `reply` again after a later change. The topic SHALL show one call of `reply` as a JSON example.

#### Scenario: The rule of the reply

- **WHEN** an agent reads the system prompt and `workbench-and-product`
- **THEN** each one names `reply`, says to call it after the last change, and says that a change after the call needs a new call

### Requirement: The topic workbench-and-product gives the context of a wish

The topic `workbench-and-product` SHALL give the lines of the context of a wish: `The place of the wish:`, `The selection:` with items of the form `<target>:<entity ID>`, and `The last turns:`. It SHALL tell the agent to use the target of a selected item for a change of that entity.

#### Scenario: The form of the selection

- **WHEN** an agent reads `workbench-and-product`
- **THEN** the topic says that `product:e_7b1c2d3e-4f50-4a61-8b72-9c83d4e5f607` is the entity of that ID in the product
