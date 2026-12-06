# Spec Delta

## MODIFIED Requirements

### Requirement: The sidecar of a script holds its component type and its prop map

A script sidecar SHALL be a JSON object with the text `componentType` and the prop map `props`, in the form of the prop map of a view sidecar: each name matches `^[A-Za-z][A-Za-z0-9]*$`, and each value is the text of a field ID. A sidecar with no `props` SHALL be an error that tells the person to run the generator. Other keys, except `secrets`, SHALL be ignored. The name `through` SHALL be reserved: a prop map that holds it SHALL be an error.

#### Scenario: A correct sidecar

- **WHEN** a sidecar holds `{ "componentType": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512", "props": { "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" } }`
- **THEN** the script has that component type and that prop map

#### Scenario: No prop map

- **WHEN** a sidecar `Color.script.json` holds a component type and no `props`
- **THEN** the load fails with the error `Color.script.json: the sidecar has no prop map. Run the generator to write it.`

#### Scenario: A name that is not correct

- **WHEN** the prop map of `Color.script.json` holds the name `max-health`
- **THEN** the load fails with the error `Color.script.json: the entry "props" is not a map from names to field IDs`

#### Scenario: The reserved name

- **WHEN** the prop map of `Color.script.json` holds the name `through`
- **THEN** the load fails with the error `Color.script.json: the prop map has the reserved name "through"`

## ADDED Requirements

### Requirement: A script sidecar can declare its secrets

A script sidecar SHALL be able to hold the key `secrets`: a list of 1 to 16 secret names, each name one time. A sidecar with no `secrets` SHALL declare no secret. The loaded script SHALL give the declared names in the order of the sidecar. A sidecar whose `secrets` breaks a rule SHALL fail the load with an error that names the sidecar file.

#### Scenario: A declared secret

- **WHEN** `Generator.script.json` holds `"secrets": ["retro-diffusion"]`
- **THEN** the load succeeds, and the script `Generator` declares the secret `retro-diffusion`

#### Scenario: No key secrets

- **WHEN** `Color.script.json` of the sample product has no key `secrets`
- **THEN** the script `Color` declares no secret

#### Scenario: Not a list

- **WHEN** `Generator.script.json` holds `"secrets": "retro-diffusion"`
- **THEN** the load fails with the error `Generator.script.json: the entry "secrets" is not a list of 1 to 16 secret names`

#### Scenario: A name two times

- **WHEN** `Generator.script.json` holds `"secrets": ["retro-diffusion", "retro-diffusion"]`
- **THEN** the load fails with the error `Generator.script.json: the secret "retro-diffusion" is in the list two times`

### Requirement: A secret name has a fixed form

A secret name SHALL match `^[a-z0-9][a-z0-9-]{0,63}$`: 1 to 64 characters, each a lowercase letter, a digit, or `-`, with no `-` first. The root entry of `@thrashplay/wishem-core` SHALL give the check of a name with no Node.js API. The script sidecar, the secret store, and the routes of the workbench SHALL use the same rule and the same problem text.

#### Scenario: A name that is not correct

- **WHEN** `Generator.script.json` holds `"secrets": ["Retro_Diffusion"]`
- **THEN** the load fails with the error `Generator.script.json: the secret name "Retro_Diffusion" is not correct. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.`

#### Scenario: A name that is not text

- **WHEN** `Generator.script.json` holds `"secrets": [7]`
- **THEN** the load fails with the error `Generator.script.json: a secret name is text. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.`

#### Scenario: A correct name

- **WHEN** the check gets `fake-image`
- **THEN** it gives no problem

### Requirement: A problem text of a secret name

The text for a name that is not a string SHALL be `A secret name is text. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.` and SHALL NOT hold the entry. The error of a sidecar SHALL have the prefix `<file>: ` and a lowercase first letter.

#### Scenario: The text of the core

- **WHEN** the check of a name gets the number `7`
- **THEN** it gives `A secret name is text. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.`

### Requirement: The generator writes the type of the declared secrets

For a sidecar that declares secrets, the generated file SHALL also export the type `Secrets`: the union of the declared names as string literal types, in the order of the sidecar. For a sidecar with no secrets, the generated file SHALL be the same text as before this change, so a check of a current file stays current.

#### Scenario: Two secrets

- **WHEN** the generator runs for a sidecar with `"secrets": ["fake-image", "retro-diffusion"]`
- **THEN** the generated file exports `export type Secrets = 'fake-image' | 'retro-diffusion'`

#### Scenario: A new sidecar with secrets and no props

- **WHEN** `Generator.script.json` holds a component type and `"secrets": ["fake-image"]` and no `props`, and the generator runs
- **THEN** the generated file exports `Secrets` with `fake-image`, and the sidecar of a bad name gives the error of the load

#### Scenario: No secret

- **WHEN** the generator runs with `check: true` for `Count.script.json` of the sample product
- **THEN** the result gives no file with the status `not-current`, and `Count.script.gen.ts` exports no `Secrets`

### Requirement: A write of a sidecar keeps its secrets

The generator and the tool `writeScript` of the agent SHALL keep the key `secrets` of a sidecar that they write again, with its names in their order.

#### Scenario: The agent writes a script

- **WHEN** `Generator.script.json` holds `"secrets": ["fake-image"]`, and the agent writes new code for `Generator` with `writeScript`
- **THEN** the written sidecar still holds `"secrets": ["fake-image"]`
