# Spec Delta

## ADDED Requirements

### Requirement: The guide gives the two places of a wish and the stored wish

The topic `workbench-and-product` and the system prompt SHALL tell the agent: a wish from the panel of a component type is its stored wish; read the script first and keep each hand edit that the wish does not change; call `writeScript` for that script also when the code does not change; write a new script for a type with no script; give the argument `wish` only for a type that a wish from the wish box adds. The topic `sidecars` SHALL give `wish` and `wishCode`.

#### Scenario: The agent reads the place

- **WHEN** an agent reads `workbench-and-product`
- **THEN** the topic says what the place `the panel of the component type <ID> of the <target>` means, and that `writeScript` writes the stored wish of the designer in that place

#### Scenario: The sidecar keys

- **WHEN** an agent reads `sidecars`
- **THEN** the topic shows a script sidecar with `wish` and `wishCode`, says that a write sets `wishCode`, and says that a stored wish with `by: "designer"` is never changed by the agent
