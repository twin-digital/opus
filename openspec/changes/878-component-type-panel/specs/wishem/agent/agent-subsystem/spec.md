# Spec Delta

## ADDED Requirements

### Requirement: A wish of a component type needs the type

Before it starts the adapter for a wish with the place `component-type`, the agent subsystem SHALL find the component type of the place in the model of the target of the place. When the model does not have it, the wish SHALL fail with the problem code `failed` and the text `The component type <ID> is not in the <target>.`, and the adapter SHALL NOT start.

#### Scenario: A type that was removed

- **WHEN** a page sends `agent/wish` with the place `{ "kind": "component-type", "target": "product", "componentType": "ct_00000000-0000-4000-8000-000000000000" }`, which the product does not have
- **THEN** the entry of the wish has the status `failed` and the text `The component type ct_00000000-0000-4000-8000-000000000000 is not in the product.`, and the adapter got no request

### Requirement: A wish of a component type stores the wish of the designer at its start

Before it starts the adapter for a wish with the place `component-type`, the agent subsystem SHALL write `wish: { text: <the text of the wish>, by: "designer" }` into the script sidecar of that type in the code part of the target, as one `set-files` input with the source of the wish, when the sidecar exists and its stored wish differs. A refusal SHALL fail the wish with the code `failed` and the text of the refusal.

#### Scenario: A changed stored wish

- **WHEN** `Color.script.json` of the product holds the stored wish `Flicker between warm colors, two times a second.`, and the designer sends `Flicker between cold colors, one time a second.` from the panel of `Color`
- **THEN** before the first tool call, the record holds one `product-code/set-files` input with the source of the wish that holds only `scripts/Color.script.json` with the new stored wish and `by: "designer"`, and `Color.ts` does not change

#### Scenario: One undo restores the earlier stored wish

- **WHEN** that wish ends, and the designer selects `Undo last wish`
- **THEN** `Color.script.json` holds the earlier stored wish and the earlier `wishCode`, and `Color.ts` holds its earlier text

#### Scenario: The same text

- **WHEN** the sidecar holds the same text with `by: "designer"`, and the designer sends it again
- **THEN** the record holds no `set-files` input before the first tool call

#### Scenario: A type with no script

- **WHEN** the designer sends `Hold still.` from the panel of `Sprite`, which has no script
- **THEN** the record holds no `set-files` input before the first tool call, and the adapter gets the request

### Requirement: The stored wish of the start keeps the code mark and counts as a change

The input of the start SHALL keep `wishCode`. For the check of the reply, the input SHALL be a change of the target of the place.

#### Scenario: The reply tags the stored wish

- **WHEN** the start wrote the new stored wish of `Color`, the agent calls `writeScript` for `Color` with the same code (the sidecar changes only in `wishCode`) or not at all, and then calls `reply`
- **THEN** a `reply` with the change `game` is accepted, and a `reply` with no change is refused with the text `The wish changed the target product, but the reply tags no change "game".`

#### Scenario: A stop after the start

- **WHEN** the start wrote the new stored wish of `Color`, and the designer stops the wish before any `writeScript`
- **THEN** `Color.script.json` holds the new stored wish and the earlier `wishCode`, and `Color.ts` does not change
