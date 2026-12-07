## MODIFIED Requirements

### Requirement: The sidecar of a write always has a prop map

With the argument `sidecar`, the tool SHALL write a sidecar with its `componentType` and its `props`, and SHALL keep each other key of the sidecar of the state, except `secrets` when the argument has `secrets`. With no `props`, the map SHALL be the prop map of the check. With no argument `sidecar`, the tool SHALL use the sidecar of the state, and SHALL add the prop map of the check when it has none. A view sidecar SHALL have the kind `react`. A script sidecar SHALL also get `wishCode`.

#### Scenario: A sidecar with no props

- **WHEN** a client calls `writeScript` with the name `Hold` and `sidecar: { "componentType": <Sprite> }`
- **THEN** the written `Hold.script.json` holds the component type and `props` that maps `image` to the field `image`, and the result holds the same `props`

#### Scenario: No sidecar argument for a script that has one

- **WHEN** a client calls `writeScript` with the name `Count`, new code, and no `sidecar`
- **THEN** the input holds `Count.script.json` with the `componentType` and the `props` of the state and the new `wishCode`

#### Scenario: No sidecar anywhere

- **WHEN** a client calls `writeScript` with the name `Flicker`, which the state does not have, and no `sidecar`
- **THEN** the result is an error result with the text `The script Flicker has no sidecar. Give the argument sidecar with the ID of its component type.`, and no check runs

#### Scenario: A key that the tool does not set

- **WHEN** the sidecar of the state has a key `wish`, and a client calls `writeScript` with a `sidecar` for the same name and no argument `wish`
- **THEN** the written sidecar keeps the key `wish` with its value

### Requirement: The check gets the sidecar of the write, and a sidecar that does not change keeps its text

With the argument `sidecar`, the check SHALL get the sidecar of the state with its other keys, the `componentType` of the argument, the `props` of the argument only when the argument has them, and the `secrets` of the argument only when the argument has them. With no argument, the check SHALL get the sidecar text of the state. When the sidecar to write is equal in value to the sidecar of the state, the input SHALL hold no sidecar, and the text of the state stays.

#### Scenario: A sidecar argument that is equal to the state

- **WHEN** a client calls `writeScript` for `Count` with the code of the state and a `sidecar` with the `componentType` and the `props` of `Count.script.json` of the state, and that sidecar holds `wishCode` with the code mark of its stored wish and that code
- **THEN** the input is not sent, the result holds `unchanged: true`, and `Count.script.json` keeps its text

#### Scenario: New code with a sidecar argument that is equal to the state

- **WHEN** a client calls `writeScript` for `Count` with new code and a `sidecar` with the `componentType` and the `props` of `Count.script.json` of the state
- **THEN** the input holds `scripts/Count.ts` and `scripts/Count.script.json`, and the sidecar differs from the state only in `wishCode`

#### Scenario: The same secrets as the state

- **WHEN** a client calls `writeScript` for `Fetcher` with the code of the state and a `sidecar` with the `componentType`, the `props`, and the `secrets` of `Fetcher.script.json` of the state
- **THEN** the result holds `unchanged: true`

## ADDED Requirements

### Requirement: writeScript writes the declared secrets of the argument

With `sidecar.secrets`, `writeScript` SHALL write a sidecar whose key `secrets` holds exactly those names in their order, after `props`. With `sidecar.secrets` set to `[]`, the written sidecar SHALL have no key `secrets`. With no `sidecar.secrets`, the written sidecar SHALL keep the `secrets` of the sidecar of the state. A list that the check refuses SHALL write nothing.

#### Scenario: A new script with a secret

- **WHEN** a client calls `writeScript` with the name `Fetcher`, a task script, and `sidecar: { "componentType": <Fetcher>, "secrets": ["fake-image"] }`
- **THEN** the written `Fetcher.script.json` holds `"secrets": ["fake-image"]`, and the panel of the type shows `Needs a key` when the secret store does not hold `fake-image`

#### Scenario: Remove the secrets

- **WHEN** `Fetcher.script.json` holds `"secrets": ["fake-image", "retro-diffusion"]`, and a client calls `writeScript` with `sidecar.secrets` set to `[]`
- **THEN** the written sidecar has no key `secrets`

#### Scenario: A hand edit stays

- **WHEN** a person adds `retro-diffusion` to the `secrets` of `Fetcher.script.json` by hand, and a client then calls `writeScript` for `Fetcher` with new code and a `sidecar` with no `secrets`
- **THEN** the written sidecar holds `"secrets": ["fake-image", "retro-diffusion"]`

#### Scenario: A refused list

- **WHEN** a client calls `writeScript` with `sidecar.secrets` set to `["fake-image", "fake-image"]`
- **THEN** the result holds the problem `Fetcher.script.json: the secret "fake-image" is in the list two times`, and the state does not change
