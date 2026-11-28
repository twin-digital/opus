## MODIFIED Requirements

### Requirement: The sample product has a model folder

The package `@thrashplay/wishem-sample-product` SHALL hold a model folder `model/`. The model SHALL hold the component type `Color` with one string field `color`, the component type `Counter` with one number field `count`, and one enabled entity with an enabled `Counter` component and then an enabled `Color` component. The first values SHALL be the text `#1d4ed8` and the number `0`. The model SHALL be correct and SHALL have no warning.

#### Scenario: Validate the model

- **WHEN** a test validates the two definition files and `state.json` of `model/`
- **THEN** the model is correct, has no warning, has the labels `Color` and `Counter`, and has one entity with the color `#1d4ed8` and the count `0` as a number

#### Scenario: Start the sample product alone

- **WHEN** a person runs `wishem start nodejs/wishem/sample-product/model`
- **THEN** the command prints `wishem: 2 component types, 1 entity`

#### Scenario: A count that is text

- **WHEN** a person changes the count in `state.json` of a copy of the model folder to the text `"8"`
- **THEN** the model is not correct, and the problem names the field `count` of `Counter` and the type `number`

#### Scenario: The order and the flags in the file

- **WHEN** a person reads `state.json` of `model/`
- **THEN** the entity has `"enabled": true` and a `components` list of two items: the `Counter` component first and the `Color` component second, each with an `id` that starts with `c_`, its `type`, `"enabled": true`, and its `fields`

### Requirement: The IDs of the sample product do not change

The root entry of the package SHALL export the IDs of the two component types, of their fields, of the entity, and of its two components. The IDs SHALL be the IDs in the model folder.

#### Scenario: An ID in code and in the folder

- **WHEN** a test compares the exported ID of the component type `Counter` with the ID in its definition file
- **THEN** the two IDs are equal

#### Scenario: The ID of a component in code and in the folder

- **WHEN** a test compares the exported IDs of the `Counter` component and of the `Color` component with the IDs in `state.json`
- **THEN** the IDs are equal
