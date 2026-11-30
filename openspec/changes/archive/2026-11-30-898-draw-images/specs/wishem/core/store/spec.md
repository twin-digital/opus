# Spec Delta

## MODIFIED Requirements

### Requirement: An input adds a component type

The input `add-component-type` SHALL hold `componentType`, a definition with an ID, a label, and fields, and an optional `index`, an integer from 0 to the number of definitions. The store SHALL put the definition at that position, or at the end when there is no `index`. The store SHALL refuse the input when the model after it is not correct, for example when a component type of the model has the ID.

#### Scenario: A component type with two fields

- **WHEN** the store holds the sample product and gets `add-component-type` with the label `Flicker` and the fields `rate` of type `number` and `on` of type `boolean`
- **THEN** the part holds five definitions, the last one is `Flicker` with its two fields in that order, and the list of the entities and the list of the assets are the same objects as before

#### Scenario: An ID that exists

- **WHEN** the store gets `add-component-type` with the ID of the component type `Color`
- **THEN** the store refuses the input with a problem that names the ID, and the part is the same object as before

#### Scenario: A position that is not correct

- **WHEN** the store holds two definitions and gets `add-component-type` with `index: 3`
- **THEN** the store refuses the input with a problem at the path `payload`, `index`
