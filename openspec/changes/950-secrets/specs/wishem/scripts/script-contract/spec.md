# Spec Delta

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

#### Scenario: A correct name

- **WHEN** the check gets `fake-image`
- **THEN** it gives no problem

### Requirement: The generator writes the type of the declared secrets

For a sidecar that declares secrets, the generated file SHALL also export the type `Secrets`: the union of the declared names as string literal types, in the order of the sidecar. For a sidecar with no secrets, the generated file SHALL be the same text as before this change, so a check of a current file stays current.

#### Scenario: Two secrets

- **WHEN** the generator runs for a sidecar with `"secrets": ["fake-image", "retro-diffusion"]`
- **THEN** the generated file exports `export type Secrets = 'fake-image' | 'retro-diffusion'`

#### Scenario: No secret

- **WHEN** the generator runs with `check: true` for `Count.script.json` of the sample product
- **THEN** the result gives no file with the status `not-current`, and `Count.script.gen.ts` exports no `Secrets`

### Requirement: A write of a sidecar keeps its secrets

The generator and the tool `writeScript` of the agent SHALL keep the key `secrets` of a sidecar that they write again, with its names in their order.

#### Scenario: The agent writes a script

- **WHEN** `Generator.script.json` holds `"secrets": ["fake-image"]`, and the agent writes new code for `Generator` with `writeScript`
- **THEN** the written sidecar still holds `"secrets": ["fake-image"]`
