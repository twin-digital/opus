## ADDED Requirements

### Requirement: The generator writes the type Settings of a stage script

For a script whose sidecar has the key `stage`, the generator SHALL write into `<Name>.script.gen.ts` the exported type `Settings`: one readonly member for each prop of the prop map that is not a standard field of a stage, with the type of its field or `undefined`. For a script with no key `stage`, the file SHALL be as before.

#### Scenario: A stage type with one setting

- **WHEN** the stage type `Scale` has the setting `factor` of the type `number`
- **THEN** `Scale.script.gen.ts` exports `Settings` with `readonly factor: number | undefined` and no member `input`

#### Scenario: A stage type with no setting

- **WHEN** the stage type `Flip` has only the standard fields
- **THEN** `Flip.script.gen.ts` exports `Settings` as a type with no member
