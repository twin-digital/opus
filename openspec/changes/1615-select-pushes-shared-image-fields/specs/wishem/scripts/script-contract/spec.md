# Spec Delta

## ADDED Requirements

### Requirement: The context gives a component of an asset

The context of a handler and of a task SHALL give the lookup `assetComponent(asset, componentType)`. It SHALL give the first enabled component of that type in the enabled asset with that ID, from the assets of the model of the store of the script, with the writes of the earlier handlers of the same input. The result SHALL be frozen and SHALL hold `id`, `asset`, `componentType`, and `fields`: the value of each field by its label, with the first field of each label.

#### Scenario: The image of a candidate

- **WHEN** the workbench has the asset `A` with an `Image` component `C` whose field `bytes` holds `H1` and whose field `prompt` holds `a small red fox`, and a task of the workbench calls `assetComponent(A, <Image>)`
- **THEN** the result is `{ id: C, asset: A, componentType: <Image>, fields: { bytes: H1, prompt: 'a small red fox' } }`, and the result and its `fields` are frozen

#### Scenario: A pure handler reads a component of an asset

- **WHEN** a `changed` handler calls `assetComponent` with the ID of an asset of its model that has an enabled component of the type
- **THEN** the handler gets the frozen result

#### Scenario: A field with no value

- **WHEN** the `Image` type has the field `prompt`, and the component of the asset has no value for it
- **THEN** `fields` has no key `prompt`

#### Scenario: No value

- **WHEN** a handler calls `assetComponent` with the ID of no asset, of a disabled asset, or of an asset with no enabled component of the type
- **THEN** the result is `undefined`, and the lookup throws no error

#### Scenario: Two fields with one label

- **WHEN** the type has two fields with the label `prompt`
- **THEN** `fields.prompt` is the value of the first of them

#### Scenario: An asset of a different model

- **WHEN** a task of the workbench calls `assetComponent` with the ID of an asset of the product
- **THEN** the result is `undefined`

#### Scenario: A candidate of an earlier task result

- **WHEN** a task result adds the asset `A`, and a later task of the workbench calls `assetComponent(A, <Image>)`
- **THEN** the result gives the component of `A`
