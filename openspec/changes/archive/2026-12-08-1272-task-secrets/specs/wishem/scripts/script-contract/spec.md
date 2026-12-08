## MODIFIED Requirements

### Requirement: The generator writes the type of the declared secrets

For a sidecar that declares secrets, the generated file SHALL also export the type `Secrets`: the union of the declared names as string literal types, in the order of the sidecar, and `Handlers` SHALL pass `Secrets` to `Script`. For a sidecar with no secrets, the generated file SHALL be the same text as before this change, so a check of a current file stays current.

#### Scenario: Two secrets

- **WHEN** the generator runs for a sidecar with `"secrets": ["fake-image", "retro-diffusion"]`
- **THEN** the generated file exports `export type Secrets = 'fake-image' | 'retro-diffusion'`

#### Scenario: A new sidecar with secrets and no props

- **WHEN** `Generator.script.json` holds a component type and `"secrets": ["fake-image"]` and no `props`, and the generator runs
- **THEN** the generated file exports `Secrets` with `fake-image`, and the sidecar of a bad name gives the error of the load

#### Scenario: No secret

- **WHEN** the generator runs with `check: true` for `Count.script.json` of the sample product
- **THEN** the result gives no file with the status `not-current`, and `Count.script.gen.ts` exports no `Secrets`

#### Scenario: Handlers gives the secrets to a task

- **WHEN** the sidecar declares `"secrets": ["fake-image"]`, and a script `satisfies Handlers<'generate'>` with `generate: task(async (props, context) => ...)`
- **THEN** the generated file holds `export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs, Secrets>`, `context.secrets['fake-image']` has the type `string`, and `context.secrets['other']` is a type error

## ADDED Requirements

### Requirement: The types of a task give its secrets

`Script`, `Task`, `TaskHandler`, `TaskContext`, and `task` SHALL take the declared names as a type parameter `S` with the default `never`. `TaskContext.secrets` SHALL have the type `Readonly<Record<S, string>>`, so a script with no declared secret has no key in `secrets`.

#### Scenario: A script with no secret

- **WHEN** a script `satisfies Script<Props, 'generate', Refs>` reads `context.secrets['fake-image']` in a task
- **THEN** the type check fails

#### Scenario: A pure handler

- **WHEN** a pure handler of a script with declared secrets reads `context.secrets`
- **THEN** the type check fails, because `ScriptContext` has no `secrets`
